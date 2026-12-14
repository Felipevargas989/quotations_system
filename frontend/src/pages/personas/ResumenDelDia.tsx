import { useMemo, useRef } from "react";
import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Printer, Users, X } from "lucide-react";
import { toast } from "../../components/toast/Toast";
import { HoraInput, formatoHoras } from "../../components/inputs";
import {
  getEventServiceTimes,
  setEventServiceTime,
} from "../../services/logistics.service";
import { getMenuOrder } from "../../services/sections.service";
import { categoriasSinHorario } from "../../utils/categoriasSinHorario";
import { getQuotationById } from "../../services/quotations.service";
import type { Asignacion } from "../../types/people.types";
import { humanizeApiError } from "../../utils/apiErrors";
import { formatPhone } from "../../utils/phone";
import { imprimirHoja } from "../../utils/imprimirHoja";
import { useAuth } from "../../contexts/AuthContext";
import { usePlanEnVivo } from "./planEnVivo";
import {
  PlanDelDiaProvider,
  PresentesEnVivo,
  TareasGeneralesDelDia,
} from "./TareasDelPlan";
import { diasDelEvento, numeroDeDia, serviciosDelDia } from "./serviciosDelDia";
import { costoDeLaGente, pesos } from "./eventosDeLaSabana";
import {
  agruparPorCargo,
  costoPorEvento,
  horasDe,
  type Cobertura,
} from "./planPorCargo";
import TablaPorCargo from "./TablaPorCargo";
import EncabezadoDeLaHoja from "./EncabezadoDeLaHoja";

// EL RESUMEN DEL DÍA — LA HOJA DE RUTA DE UNA JORNADA
//
// Se abre DEBAJO de la grilla al pinchar la fecha. (El modal es otra
// cosa: es la edición de una casilla puntual.)
//
// Dos partes (Felipe, 15-08; por cargo desde el 10-12-2026, doc 10 §25):
//   1. LOS EVENTOS, en corto: número, cliente, tipo, cuánta gente, el
//      contacto — y las CATEGORÍAS de servicio con su hora, editable
//      acá mismo. El detalle largo del menú NO va: es excesivo, y para
//      eso está la Ficha de Cocina.
//   2. LA GENTE DEL DÍA, POR CARGO — toda junta (la de los eventos, la
//      planta y el freelance sin evento), agrupada por cargo: primero
//      cocina y garzón, al final aseo y mantención (TablaPorCargo,
//      planPorCargo). El evento es una etiqueta chica en cada fila.
//      Reemplaza a los bloques «Personal de eventos», «de planta» y
//      «staff». Un cargo que un evento pide y no tiene a nadie igual
//      aparece, con su «nadie puesto todavía».
// Aparte, en ámbar, la gente de un evento que ya no está en la lista.
//
// LO QUE CUESTA EL DÍA (Felipe, 09-11-2026: "agregar la columna de costos
// (pago por día) — sé que planta no dirá nada adicional, pero así puedo
// comprobar cuánto me está costando el día completo"). Cada cargo lleva
// su subtotal, el pie el costo de cada evento y abajo va el total del
// día. La planta va en blanco salvo que se le haya puesto un adicional, y
// lo que falta por conseguir suma a su valor estimado. El recuadro de
// recados («Qué hay que hacer») salió ese mismo día; lo ya escrito sigue
// guardado en la base (`day_notes`).

const iso = (v: string | null | undefined) => (v ? String(v).slice(0, 10) : "");

const rotulo = (isoDia: string) => {
  const d = new Date(`${isoDia}T12:00:00Z`);
  return {
    dia: d
      .toLocaleDateString("es-CL", { weekday: "long", timeZone: "UTC" })
      .replace(".", ""),
    num: d.getUTCDate(),
    mes: d
      .toLocaleDateString("es-CL", { month: "long", timeZone: "UTC" })
      .replace(".", ""),
  };
};

export interface EventoDelResumen {
  readonly id: string;
  readonly numero: number;
  readonly cliente: string;
  readonly inicio: string | null;
  readonly termino: string | null;
  readonly personas: number;
  readonly ninos: number;
  readonly tipo: string | null;
  readonly observaciones: string | null;
  readonly contacto: string | null;
  readonly telefono: string | null;
}

export default function ResumenDelDia({
  dia,
  eventos,
  staff,
  companyId,
  cobertura,
  onCerrar,
}: {
  readonly dia: string;
  readonly eventos: readonly EventoDelResumen[];
  readonly staff: readonly Asignacion[];
  readonly companyId: number;
  /** clave `${quotationId}|${cargoId}` → el cupo de ese día. */
  readonly cobertura: Cobertura;
  readonly onCerrar: () => void;
}) {
  const r = rotulo(dia);
  // EL PLAN DEL DÍA (Felipe, 05-12-2026: «plan del día, luego la fecha;
  // que salga este título en la impresión igual, para ponerle nombre a
  // esta hoja»). Y las tareas se asignan acá (doc 10 §21): las edita
  // quien tiene el permiso de Personal; el resto las ve.
  const titulo = `Plan del día · ${r.dia} ${String(r.num)} de ${r.mes}`;
  const { permisos, company } = useAuth();
  // En vivo (06-12-2026, doc 10 §23): quien más tiene abierto el día y lo
  // que va escribiendo, al instante.
  const vivo = usePlanEnVivo(dia);
  const plan = useMemo(
    () => ({ dia, puedeEditar: permisos.includes("personal"), vivo }),
    [dia, permisos, vivo],
  );
  // La hoja impresa sale de lo mismo que se ve (Felipe, 23-11-2026: "que
  // el detalle de abajo sea imprimible"), SIN DINERO: lo marcado con
  // `data-dinero` no va ("puede ser sin dinero, me preocupa que alguien
  // más lo vea").
  const hoja = useRef<HTMLDivElement>(null);
  const delDia = staff.filter((a) => iso(a.day) === dia);
  const sinEvento = delDia.filter((a) => a.quotation_id === null);

  // Los eventos que TOCAN este día: por fecha, o porque hay gente puesta
  // (los días de preparativo y de desarme caen fuera del rango de la
  // cotización, y esa gente antes no aparecía en ninguna lista).
  const conGente = new Set(
    delDia.map((a) => a.quotation_id).filter((q): q is string => q !== null),
  );
  const eventosDelDia = eventos.filter(
    (e) =>
      conGente.has(e.id) ||
      (e.inicio && e.inicio <= dia && (e.termino || e.inicio) >= dia),
  );

  // Gente puesta en un evento que ya no está en la lista (se anuló o
  // volvió a pre-venta): son los que hay que desconvocar.
  const huerfanos = delDia.filter(
    (a) =>
      a.quotation_id !== null &&
      !eventosDelDia.some((e) => e.id === String(a.quotation_id)),
  );

  // Personas ≠ jornadas: alguien puede hacer dos turnos el mismo día. Las
  // sillas vacías no son nadie todavía: van como «Falta por conseguir» en
  // su tabla, no en la cuenta de personas.
  const conNombre = delDia.filter((a) => a.person_id != null);
  const personasDistintas = new Set(conNombre.map((a) => a.person_id)).size;
  const porConfirmar = conNombre.filter(
    (a) => a.status !== "confirmado",
  ).length;
  const horasTotales = conNombre.reduce((t, a) => t + horasDe(a), 0);

  // LA GENTE DEL DÍA POR CARGO (doc 10 §25): todo lo que no es huérfano
  // —los eventos vigentes, la planta y el freelance sin evento— en una
  // sola lista. La gente de un evento anulado (huérfanos) no suma: hay
  // que desconvocarla.
  const idsDelDia = eventosDelDia.map((e) => e.id);
  const vigentes = delDia.filter((a) => !huerfanos.includes(a));
  const grupos = agruparPorCargo(vigentes, cobertura, idsDelDia);
  const porEvento = costoPorEvento(vigentes, idsDelDia);
  const costoTotal = costoDeLaGente(vigentes);
  const etiquetas = new Map(
    eventosDelDia.map((e) => [e.id, { numero: e.numero, cliente: e.cliente }]),
  );

  return (
    <PlanDelDiaProvider value={plan}>
      <div
        ref={hoja}
        className="border border-gray-200 rounded-xl p-4 bg-white"
      >
        {/* En la hoja, el encabezado de la Ficha de Cocina (doc 10 §28). */}
        <EncabezadoDeLaHoja
          fecha={`${r.dia.charAt(0).toUpperCase()}${r.dia.slice(1)} ${String(r.num)}`}
          mes={`de ${r.mes} de ${dia.slice(0, 4)}`}
          datos={[
            { rotulo: "Personas", valor: String(personasDistintas) },
            ...(conNombre.length === personasDistintas
              ? []
              : [{ rotulo: "Jornadas", valor: String(conNombre.length) }]),
            { rotulo: "Eventos", valor: String(eventosDelDia.length) },
            { rotulo: "Horas", valor: formatoHoras(horasTotales) },
            ...(porConfirmar > 0
              ? [
                  {
                    rotulo: "Por confirmar",
                    valor: String(porConfirmar),
                    falta: true,
                  },
                ]
              : []),
          ]}
        />
        <div
          data-no-imprimir
          className="flex items-start justify-between gap-3 mb-3"
        >
          <div>
            <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2 flex-wrap">
              {titulo}
              <PresentesEnVivo />
            </h2>
            <div className="text-sm text-gray-500 mt-0.5">
              {conNombre.length === 0 ? (
                "Nadie asignado todavía"
              ) : (
                <span className="flex items-center gap-2 flex-wrap">
                  <span>
                    {personasDistintas}{" "}
                    {personasDistintas === 1 ? "persona" : "personas"}
                  </span>
                  <span className="text-gray-300">·</span>
                  <span>
                    {conNombre.length}{" "}
                    {conNombre.length === 1 ? "jornada" : "jornadas"}
                  </span>
                  <span className="text-gray-300">·</span>
                  <span>{formatoHoras(horasTotales)}</span>
                  {porConfirmar > 0 && (
                    <>
                      <span className="text-gray-300">·</span>
                      <span className="text-amber-700 font-medium">
                        {porConfirmar} por confirmar
                      </span>
                    </>
                  )}
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1" data-no-imprimir>
            {/* Como el PDF de la cotización: abre directo el diálogo. */}
            <button
              type="button"
              onClick={() => {
                if (hoja.current)
                  imprimirHoja(
                    hoja.current,
                    `Plan del día - ${r.dia} ${String(r.num)} de ${r.mes}`,
                    company?.colors,
                  );
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
            >
              <Printer size={15} /> Imprimir
            </button>
            <button
              type="button"
              onClick={onCerrar}
              aria-label="Cerrar el resumen"
              className="p-1 text-gray-400 hover:text-gray-700 rounded"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="space-y-5">
          {/* 1. LOS EVENTOS, en corto, con sus horarios de servicio. Las
            tarjetas no van en la hoja impresa; todo lo demás sí (Felipe,
            25-11-2026: "eso quiero sacar no más"). */}
          {eventosDelDia.length === 0 ? (
            <p className="text-sm text-gray-500 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">
              <strong className="text-gray-700">Sin eventos este día.</strong>
            </p>
          ) : (
            <div className="space-y-2" data-no-imprimir>
              {eventosDelDia.map((e) => (
                <CabeceraEvento
                  key={e.id}
                  evento={e}
                  dia={dia}
                  companyId={companyId}
                />
              ))}
            </div>
          )}

          {/* En la hoja, los eventos del día en una línea cada uno: las
            tarjetas no se imprimen y la hoja perdía a qué corresponde cada
            número (doc 10 §25). */}
          {eventosDelDia.length > 0 && (
            <div data-solo-hoja className="hidden">
              <h3 className="hj-seccion">Eventos del día</h3>
              <div className="hj-eventos">
                {eventosDelDia.map((e) => (
                  <div key={e.id} className="hj-evento">
                    <b>#{e.numero}</b>
                    <span className="cliente">{e.cliente}</span>
                    <span className="cuantos">{e.personas} pers.</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 2. LA GENTE DEL DÍA, POR CARGO (doc 10 §25). */}
          {(eventosDelDia.length > 0 || vigentes.length > 0) && (
            <div>
              <h3 data-solo-hoja data-titulo-hoja className="hidden hj-seccion">
                Equipo del día
              </h3>
              <TablaPorCargo grupos={grupos} eventos={etiquetas} />
            </div>
          )}

          {huerfanos.length > 0 && (
            <section
              data-bloque-hoja
              className="border border-amber-200 bg-amber-50/50 rounded-lg p-3"
            >
              <h3 className="text-sm font-semibold text-amber-900 mb-1.5">
                Puestos en un evento que ya no está en la lista
              </h3>
              <p className="text-xs text-amber-800 mb-1.5">
                El evento se anuló o volvió a pre-venta. Si ya no van, hay que
                avisarles.
              </p>
              <TablaPorCargo
                grupos={agruparPorCargo(huerfanos)}
                eventos={etiquetas}
                conSubtotal={false}
              />
            </section>
          )}

          {/* Lo que cuesta cada evento, antes del total (doc 10 §25). */}
          {porEvento.length > 0 && (
            <div
              data-dinero
              className="flex items-center justify-end gap-x-4 gap-y-1 flex-wrap px-3 text-xs text-gray-600"
            >
              {porEvento.map((c) => {
                const e = c.id === null ? undefined : etiquetas.get(c.id);
                return (
                  <span
                    key={c.id ?? "sin-evento"}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    {e ? (
                      <span
                        title={e.cliente}
                        className="rounded-full bg-emerald-50 px-1.5 font-medium text-emerald-700"
                      >
                        #{e.numero}
                      </span>
                    ) : (
                      <span>Sin evento</span>
                    )}
                    <span className="tabular-nums text-gray-900">
                      {pesos(c.monto)}
                    </span>
                  </span>
                );
              })}
            </div>
          )}

          {eventosDelDia.length === 0 && sinEvento.length === 0 ? (
            <p className="text-sm text-gray-500">
              Día libre: sin eventos ni gente asignada.
            </p>
          ) : (
            <div
              data-dinero
              className="flex items-center justify-between border-t-2 border-gray-300 pt-2 px-3"
            >
              <span className="text-sm font-semibold text-gray-900">
                Total del día
              </span>
              <span className="text-base font-semibold tabular-nums text-gray-900">
                {pesos(costoTotal)}
              </span>
            </div>
          )}

          {/* Bajo el Total del día, el recuadro de tareas generales (doc 10
            §21). En la hoja, lo escrito o en blanco para el lápiz. */}
          <TareasGeneralesDelDia />
        </div>
      </div>
    </PlanDelDiaProvider>
  );
}

/** El evento en corto, con las categorías de servicio y su hora. */
function CabeceraEvento({
  evento,
  dia,
  companyId,
}: {
  readonly evento: EventoDelResumen;
  readonly dia: string;
  readonly companyId: number;
}) {
  const qc = useQueryClient();
  const inicio = evento.inicio ?? dia;
  const totalDias = diasDelEvento(inicio, evento.termino);
  const diaN = numeroDeDia(inicio, dia);
  // Fuera del rango de la cotización = día de preparativos o de desarme.
  const fueraDeRango = diaN < 1 || diaN > totalDias;

  // Las categorías sin horario (migración 218): sus servicios (tickets,
  // entrada) no se listan acá ni en la Ficha de Cocina.
  const { data: orden } = useQuery({
    queryKey: ["catalogo", "orden-de-la-carta"],
    queryFn: () => getMenuOrder(companyId),
    staleTime: 5 * 60_000,
  });
  const sinHorario = useMemo(
    () => categoriasSinHorario(orden?.categories ?? []),
    [orden],
  );
  const [detalle, horas] = useQueries({
    queries: [
      {
        queryKey: ["people", "evento-items", evento.id],
        queryFn: () => getQuotationById(evento.id),
        staleTime: 5 * 60_000,
      },
      {
        // Sin caché: una hora recién puesta en la Ficha de Cocina tiene
        // que verse acá al tiro, y viceversa.
        queryKey: ["people", "horarios-servicios", evento.id],
        queryFn: () => getEventServiceTimes(companyId, evento.id),
      },
    ],
  });

  const servicios = useMemo(
    () =>
      fueraDeRango
        ? []
        : serviciosDelDia(
            (detalle.data?.data as { items?: unknown } | undefined)?.items,
            horas.data ?? {},
            diaN,
            totalDias,
            evento.personas,
            evento.ninos > 0,
            sinHorario,
          ),
    [
      detalle.data,
      horas.data,
      diaN,
      totalDias,
      evento,
      fueraDeRango,
      sinHorario,
    ],
  );

  // LA HORA SE GUARDA DONDE MISMO QUE LA FICHA DE COCINA (Felipe,
  // 15-08): "en la ficha de cocina selecciono la hora, se actualiza acá,
  // y si la actualizo acá, se actualiza allá". Es la misma tabla y la
  // misma clave; lo único que hay que hacer es refrescar los dos lados.
  const guardarHora = useMutation({
    mutationFn: async (v: { clave: string; hora: string }) => {
      const r = await setEventServiceTime(
        companyId,
        evento.id,
        v.clave,
        v.hora,
      );
      if (r.error) throw r.error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: ["people", "horarios-servicios", evento.id],
      });
      void qc.invalidateQueries({ queryKey: ["postventa", "cocina"] });
    },
    onError: (e: unknown) => toast.error(humanizeApiError(e)),
  });

  return (
    <div className="border border-gray-200 rounded-lg px-3 py-2">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="font-semibold text-gray-900">
          #{evento.numero} · {evento.cliente}
        </span>
        {fueraDeRango ? (
          <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-violet-50 text-violet-700">
            {diaN < 1 ? "PREPARATIVOS" : "DESARME"}
          </span>
        ) : (
          totalDias > 1 && (
            <span className="text-xs text-gray-500">
              día {diaN} de {totalDias}
            </span>
          )
        )}
      </div>
      <div className="text-xs text-gray-600 mt-0.5 flex items-center gap-2 flex-wrap">
        {evento.tipo && <span>{evento.tipo}</span>}
        <span className="inline-flex items-center gap-1">
          <Users className="w-3.5 h-3.5 text-gray-400" />
          {evento.personas} personas
          {evento.ninos > 0 && ` (${evento.ninos} niños)`}
        </span>
        {evento.contacto && (
          <span>
            {evento.contacto}
            {evento.telefono && ` · ${formatPhone(evento.telefono)}`}
          </span>
        )}
      </div>

      {(detalle.isError || detalle.data?.error) && (
        <p className="text-xs text-amber-800 mt-1.5">
          No se pudieron cargar los servicios de este evento.
        </p>
      )}

      {servicios.length > 0 && (
        <div className="flex items-center gap-x-4 gap-y-1.5 flex-wrap mt-2">
          {servicios.map((s) => (
            <span key={s.clave} className="inline-flex items-center gap-1.5">
              <span className="text-sm text-gray-700">{s.nombre}</span>
              <HoraInput
                value={s.hora}
                onChange={(v) => {
                  if (v) guardarHora.mutate({ clave: s.clave, hora: v });
                }}
                compacta
                aria-label={`Hora de ${s.nombre}`}
              />
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
