import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronLeft, FileText } from "lucide-react";
import { toast } from "../../components/toast/Toast";
import ConfirmInline from "../../components/ConfirmInline";
import ConfirmarReabrir from "./ConfirmarReabrir";
import { eventosQueryOptions } from "./FichasTab";
import Modal from "../../components/Modal";
import CuerpoDeRevision from "./RevisionDeNomina";
import DesgloseDePago from "./DesgloseDePago";
import GenerarNomina from "./GenerarNomina";
import PagoUnoAUno from "./PagoUnoAUno";
import { BotonReabrirNomina, FilaReabierta } from "./ReabrirNomina";
import { estadoDelPago } from "./estadoDelPago";
import {
  reabrirLiquidacion,
  createPayroll,
  getLiquidacionesPendientes,
  previaPayroll,
  getPayroll,
  getPayrolls,
  marcarPago,
  seleccionarEnElBanco,
} from "../../services/people.service";
import type { LiquidacionPendiente } from "../../types/people.types";
import { humanizeApiError } from "../../utils/apiErrors";
import { formatISOUTCDateToString, formatMomento } from "../../utils/dates";

// LA NÓMINA, EL PAGO Y EL DETALLE (etapa 6)
//
// La nómina NO es una semana: es un SELECTOR de qué se liquida — todo
// lo pendiente hasta una fecha, un rango, o eventos sueltos. Cada fila
// queda marcada con la nómina que la pagó; pendiente = lo que no entró
// en ninguna. No hay que acordarse de nada.
//
// El pago es a mano en el portal del banco (Santander cobra el
// archivo): una persona a la vez, grande, con botón de copiar en cada
// dato y barra de progreso. La marca de pagado se pone cuando el banco
// APRUEBA, no al seleccionar (doc 10 §22, 05-12-2026: el banco se cayó
// y 7 personas quedaron pagadas sin recibir nada).
// Jornada y propina por separado: los eventos cruzan de semana.

const clp = (n: number) => "$" + Math.round(n || 0).toLocaleString("es-CL");
const iso = (v: string | null | undefined) => (v ? String(v).slice(0, 10) : "");
/** El nombre con que nace la nómina, y el que muestra la pregunta. */
const nombreDeHoy = () => `Nómina ${new Date().toLocaleDateString("es-CL")}`;
/** Lo que identifica una liquidación ante el motor: su día o su evento. */
const origenDe = (l: LiquidacionPendiente) =>
  l.tipo === "dia" ? { day: l.day! } : { quotation_id: l.quotation_id! };

import { porPersonaDe, type PorPersona } from "./porPersona";

export default function NominaTab() {
  const [abierta, setAbierta] = useState<number | null>(null);
  const qc = useQueryClient();

  const { data: nominas = [] } = useQuery({
    queryKey: ["people", "payrolls"],
    queryFn: getPayrolls,
  });

  if (abierta !== null) {
    return <NominaAbierta id={abierta} onVolver={() => setAbierta(null)} />;
  }

  return (
    <div className="space-y-4">
      <LiquidacionesPorPagar
        onCreada={(id) => {
          qc.invalidateQueries({ queryKey: ["people", "payrolls"] });
          setAbierta(id);
        }}
      />

      <div className="bg-white rounded-xl border border-gray-200">
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
          <div>
            <h2 className="font-semibold text-gray-900">Nóminas de pago</h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Nacen arriba, en Liquidaciones por pagar. Lo que no entra queda
              pendiente para la próxima — no hay que acordarse de nada.
            </p>
          </div>
          {/* Sin "Armar nómina": las nóminas nacen de las liquidaciones
              seleccionadas arriba, con la revisión antes del banco. El
              armado por rango de fechas era el camino viejo (Felipe,
              17-08). */}
        </div>
        {nominas.length === 0 ? (
          <p className="text-sm text-gray-500 p-6 text-center">
            Todavía no se arma ninguna nómina.
          </p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {nominas.map((n) => (
              <li key={n.id}>
                {n.estado === "reabierta" ? (
                  <FilaReabierta n={n} />
                ) : (
                  <button
                    type="button"
                    onClick={() => setAbierta(n.id)}
                    className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-gray-50"
                  >
                    <FileText className="w-4 h-4 text-gray-400" />
                    <span className="flex-1 min-w-0">
                      <span className="flex items-center gap-2 font-medium text-gray-900 min-w-0">
                        {/* El anticipo de una persona (doc 10 §18). */}
                        {n.tipo === "anticipo" && (
                          <span className="shrink-0 rounded bg-violet-100 px-1.5 py-0.5 text-[11px] font-normal text-violet-800">
                            Anticipo
                          </span>
                        )}
                        <span className="truncate">
                          {n.tipo === "anticipo"
                            ? n.label.replace(/^Anticipo · /, "")
                            : n.label}
                        </span>
                      </span>
                      <span className="block text-xs text-gray-500">
                        {formatISOUTCDateToString(iso(n.created_at))}
                        {n.personas !== undefined &&
                          ` · ${n.pagadas ?? 0} de ${n.personas} pagadas`}
                        {/* Seleccionadas en el banco, sin aprobar (doc 10
                          §22): la nómina sigue «En el banco». */}
                        {(n.seleccionadas ?? 0) > 0 &&
                          ` · ${String(n.seleccionadas)} seleccionadas`}
                      </span>
                    </span>
                    {/* COLUMNAS DE ANCHO FIJO (Felipe, 17-08): la plata a la
                      derecha en su columna, y el chip con un ancho único
                      para los dos estados. Sin esto cada fila calculaba
                      lo suyo y la lista bailaba. */}
                    <span className="w-28 text-right tabular-nums text-gray-900 shrink-0">
                      {n.total !== undefined && n.total > 0 ? clp(n.total) : ""}
                    </span>
                    {/* EL ESTADO SE DEDUCE, no se guarda: una nómina está
                      pagada cuando no le queda nadie por pagar. Así no
                      hay una marca que se pueda quedar mintiendo. */}
                    <span
                      className={`w-24 text-center text-xs px-2 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${
                        n.estado === "pagada"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-blue-50 text-blue-700 border-blue-200"
                      }`}
                    >
                      {n.estado === "pagada" ? "Pagada" : "En el banco"}
                    </span>
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/**
 * LIQUIDACIONES POR PAGAR (Felipe, 16-08).
 *
 * Cada evento cerrado y cada día de restaurante repartido que todavía
 * no entró a una nómina. Se marcan los que se van a pagar ahora y se
 * transforman en UNA nómina, que consolida por persona.
 *
 * El porqué, en sus palabras: si esa semana hay cinco eventos y diez
 * días de restaurante con la misma gente, no se puede subir diez veces
 * al banco. Se junta lo de cada persona y se sube una vez.
 */
function LiquidacionesPorPagar({
  onCreada,
}: {
  readonly onCreada: (id: number) => void;
}) {
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  const { data: pendientes = [], isLoading } = useQuery({
    queryKey: ["people", "liquidaciones-pendientes"],
    queryFn: getLiquidacionesPendientes,
    staleTime: 0,
  });
  const { data: eventos = [] } = useQuery(eventosQueryOptions);
  const qc = useQueryClient();

  const nombre = useMemo(() => {
    // CON NÚMERO Y FECHA (Felipe, 24-08): dos eventos del mismo cliente
    // el mismo día (los #400 y #486 de Quillón) eran indistinguibles y
    // hubo que ir a la base a saber cuál era.
    const m = new Map(
      eventos.map((q) => [
        q.id,
        `N° ${String(q.numero)} · ${q.cliente} · ${formatISOUTCDateToString(q.inicio)}`,
      ]),
    );
    return (l: LiquidacionPendiente) =>
      l.tipo === "dia"
        ? `Staff · ${formatISOUTCDateToString(l.day ?? "")}`
        : (m.get(l.quotation_id ?? "") ?? "Evento");
  }, [eventos]);

  const clave = (l: LiquidacionPendiente) =>
    l.tipo === "dia" ? `dia:${l.day}` : `ev:${l.quotation_id}`;

  const elegidas = pendientes.filter(
    (l) => marcadas.has(clave(l)) && !l.descalce,
  );
  const totalElegido = elegidas.reduce((t, l) => t + l.total, 0);
  // «SELECCIONAR TODAS LAS PENDIENTES» (Felipe, 05-12-2026): marca de un
  // clic todo lo que se puede pagar; lo descalzado no se marca nunca.
  const pagables = pendientes.filter((l) => !l.descalce);
  const todasMarcadas =
    pagables.length > 0 && pagables.every((l) => marcadas.has(clave(l)));
  // EL RUT ES REGLA DE AVANCE (Felipe, 16-08): sin RUT no se puede
  // cargar al banco, así que no se genera la nómina y se dice a quién
  // le falta — por nombre, para poder ir a arreglarlo.
  const faltanRut = [...new Set(elegidas.flatMap((l) => l.sin_rut))];

  const [revisando, setRevisando] = useState(false);

  // REABRIR (Felipe, 18-08): "que elimine la liquidación por pagar y la
  // regrese a liquidaciones para liquidarlo otra vez". Sale de esta
  // lista y vuelve a Liquidación, donde se reparte de nuevo o se ajusta
  // la jornada. El backend solo lo permite si nada está pagado.
  const [reabriendo, setReabriendo] = useState<string | null>(null);
  const reabrir = useMutation({
    mutationFn: (l: LiquidacionPendiente) =>
      reabrirLiquidacion({ ...origenDe(l), confirmado: true }),
    onSuccess: (_r, l) => {
      toast.success(`${nombre(l)} volvió a Liquidación para corregirse.`);
      setReabriendo(null);
      setRevisando(false);
      setMarcadas((m) => {
        const s2 = new Set(m);
        s2.delete(clave(l));
        return s2;
      });
      qc.invalidateQueries({
        queryKey: ["people", "liquidaciones-pendientes"],
      });
      qc.invalidateQueries({ queryKey: ["people", "sheets"] });
      qc.invalidateQueries({ queryKey: ["people", "pools"] });
      qc.invalidateQueries({ queryKey: ["people", "liquidacion-ventana"] });
    },
    onError: (e: unknown) => {
      setReabriendo(null);
      toast.error(humanizeApiError(e));
    },
  });

  const generar = useMutation({
    mutationFn: () =>
      createPayroll({
        label: nombreDeHoy(),
        quotation_ids: elegidas
          .filter((l) => l.tipo === "evento")
          .map((l) => l.quotation_id!)
          .filter(Boolean),
        dias: elegidas
          .filter((l) => l.tipo === "dia")
          .map((l) => l.day!)
          .filter(Boolean),
      }),
    onSuccess: (nomina) => {
      toast.success(
        `Nómina generada: ${nomina.personas ?? 0} ${
          nomina.personas === 1 ? "persona" : "personas"
        } por pagar.`,
      );
      setMarcadas(new Set());
      setRevisando(false);
      qc.invalidateQueries({
        queryKey: ["people", "liquidaciones-pendientes"],
      });
      onCreada(nomina.id);
    },
    onError: (e: unknown) => toast.error(humanizeApiError(e)),
  });

  return (
    <div className="bg-white rounded-xl border border-gray-200">
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
        <div>
          <h2 className="font-semibold text-gray-900">
            Liquidaciones por pagar
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Lo que ya liquidaste y todavía no se paga. Marca lo que va en esta
            nómina: el sistema junta por persona para subir un solo pago al
            banco.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {pagables.length > 1 && (
            <button
              type="button"
              onClick={() =>
                setMarcadas(
                  todasMarcadas ? new Set() : new Set(pagables.map(clave)),
                )
              }
              className="px-3 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 whitespace-nowrap"
            >
              {todasMarcadas
                ? "Quitar todas"
                : "Seleccionar todas las pendientes"}
            </button>
          )}
          {marcadas.size > 0 && (
            <button
              type="button"
              onClick={() => setRevisando(true)}
              disabled={generar.isPending || faltanRut.length > 0}
              title={
                faltanRut.length > 0
                  ? `Falta el RUT de ${faltanRut.join(", ")}`
                  : undefined
              }
              className="px-3 py-2 bg-gray-900 text-white rounded-lg text-sm font-medium hover:bg-black disabled:opacity-50 whitespace-nowrap"
            >
              {generar.isPending
                ? "Generando…"
                : `Revisar y generar · ${clp(totalElegido)}`}
            </button>
          )}
        </div>
      </div>

      {faltanRut.length > 0 && (
        <p className="text-sm text-amber-800 bg-amber-50 border-b border-amber-200 px-4 py-2.5">
          {faltanRut.length === 1
            ? `${faltanRut[0]} no tiene RUT cargado`
            : `Sin RUT: ${faltanRut.join(", ")}`}
          . Sin RUT no se puede subir al banco — complétalo en su ficha y
          vuelve.
        </p>
      )}

      {revisando && (
        <RevisarAntesDeGenerar
          seleccion={{
            quotation_ids: elegidas
              .filter((l) => l.tipo === "evento")
              .map((l) => l.quotation_id!)
              .filter(Boolean),
            dias: elegidas
              .filter((l) => l.tipo === "dia")
              .map((l) => l.day!)
              .filter(Boolean),
          }}
          generando={generar.isPending}
          onGenerar={() => generar.mutate()}
          onCerrar={() => setRevisando(false)}
          reabrir={
            elegidas.length === 1
              ? {
                  nombre: nombre(elegidas[0]),
                  origen: origenDe(elegidas[0]),
                  busy: reabrir.isPending,
                  onReabrir: () => reabrir.mutate(elegidas[0]),
                }
              : undefined
          }
        />
      )}

      {isLoading ? (
        <p className="text-sm text-gray-500 p-6 text-center">Cargando…</p>
      ) : pendientes.length === 0 ? (
        <p className="text-sm text-gray-500 p-6 text-center">
          Nada por pagar: todo lo liquidado ya está en una nómina.
        </p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {pendientes.map((l) => {
            const k = clave(l);
            const marcada = marcadas.has(k);
            // LA FILA MARCADA SE PINTA ENTERA (Felipe, 25-08: el azul
            // cortado a la mitad "se ve raro"): el fondo va en el li
            // —cubre también la línea del Reabrir— y un borde izquierdo
            // azul más fuerte marca la selección. El borde transparente
            // en las demás evita el salto de layout.
            return (
              <li
                key={k}
                // El !border-l: el divide-y del ul pinta de gris TODOS
                // los bordes de la segunda fila en adelante y pisaba el
                // azul — "el borde azul solo quedó en el primero"
                // (Felipe, 25-08). Y el hover va en la fila entera,
                // Reabrir incluido.
                className={`border-l-4 ${
                  marcada
                    ? "!border-l-blue-600 bg-blue-50"
                    : "!border-l-transparent hover:bg-gray-50"
                }`}
              >
                <label className="flex items-center gap-3 px-4 py-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={marcada}
                    disabled={!!l.descalce}
                    onChange={() => {
                      const s2 = new Set(marcadas);
                      if (marcada) s2.delete(k);
                      else s2.add(k);
                      setMarcadas(s2);
                    }}
                    className="rounded border-gray-300"
                  />
                  <span className="flex-1 min-w-0">
                    <span className="block font-medium text-gray-900 truncate">
                      {nombre(l)}
                    </span>
                    <span className="block text-xs text-gray-500">
                      {l.personas} {l.personas === 1 ? "persona" : "personas"}
                      {l.jornadas > 0 && ` · jornadas ${clp(l.jornadas)}`}
                      {l.propinas > 0 && ` · propinas ${clp(l.propinas)}`}
                    </span>
                    {l.sin_rut.length > 0 && (
                      <span className="block text-xs text-amber-700 mt-0.5">
                        sin RUT: {l.sin_rut.join(", ")}
                      </span>
                    )}
                    {/* EL SEGUNDO CANDADO (doc 10 §14): una propina que no
                        calza con su pozo no se paga; se corrige antes. */}
                    {l.descalce && (
                      <span className="block text-xs text-red-700 mt-0.5">
                        No se puede pagar: {l.descalce}. Corrígelo en
                        Liquidación.
                      </span>
                    )}
                  </span>
                  <span className="tabular-nums font-medium text-gray-900">
                    {clp(l.total)}
                  </span>
                </label>
                {/* Siempre a la vista (Felipe, 25-08: se probó al hover
                    y lo devolvió — "de todo no me pareció solamente el
                    arreglo 3"). */}
                <div className="px-4 pb-2 -mt-1 flex justify-end">
                  {reabriendo === k ? (
                    <ConfirmarReabrir
                      origen={origenDe(l)}
                      pregunta={`¿Devolver ${nombre(l)} a Liquidación? Sale de por pagar y podrás repartir de nuevo o ajustar jornadas.`}
                      busy={reabrir.isPending}
                      onYes={() => reabrir.mutate(l)}
                      onNo={() => setReabriendo(null)}
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setReabriendo(k)}
                      className="text-xs text-gray-500 hover:text-red-700 hover:underline"
                      title="Sale de por pagar y vuelve a Liquidación para corregirla"
                    >
                      Reabrir para corregir
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/**
 * LA REVISIÓN ANTES DE SUBIR AL BANCO (Felipe, 16-08).
 *
 * "La mayoría de la gente ya está en el banco creada, entonces es
 * buscarla, pero igual es bueno poder ver el detalle para confirmar sus
 * datos bancarios."
 *
 * Muestra exactamente lo que se va a pagar, ya consolidado por persona,
 * con los datos con que se sube. Lo calcula el backend con la MISMA
 * consulta que después genera la nómina: si fueran dos caminos, un día
 * mostraría una cosa y pagaría otra.
 */
function RevisarAntesDeGenerar({
  seleccion,
  generando,
  onGenerar,
  onCerrar,
  reabrir,
}: {
  readonly seleccion: { quotation_ids: string[]; dias: string[] };
  readonly generando: boolean;
  readonly onGenerar: () => void;
  readonly onCerrar: () => void;
  /** Cuando se revisa UNA sola liquidación, se puede devolver a
   *  Liquidación desde acá mismo (Felipe, 18-08). */
  readonly reabrir?: {
    nombre: string;
    origen: { quotation_id?: string; day?: string };
    busy: boolean;
    onReabrir: () => void;
  };
}) {
  const [confirmandoReabrir, setConfirmandoReabrir] = useState(false);
  // Se relee cada vez que se abre (staleTime 0): si uno completó una
  // cuenta en otra pestaña, al volver a entrar ya está. Por eso ya no
  // hace falta el "Actualizar datos" (Felipe, 18-08: "no tiene mucho
  // sentido, no puedo volver a repartir ni editar nada").
  const {
    data: previa,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["people", "previa-nomina", seleccion],
    queryFn: () => previaPayroll(seleccion),
    staleTime: 0,
    refetchOnMount: "always",
  });

  const resumen = previa
    ? `${previa.personas.length} ${
        previa.personas.length === 1 ? "persona" : "personas"
      } · ${clp(previa.total)}`
    : "";

  return (
    <Modal
      titulo="Revisa antes de subir al banco"
      subtitulo={resumen || undefined}
      ancho="max-w-6xl"
      onCerrar={onCerrar}
      pie={
        <>
          {/* Acá no se edita nada. Si algo no cuadra, el camino es
              REABRIR: sale de por pagar y vuelve a Liquidación para
              repartir de nuevo o ajustar jornadas (Felipe, 18-08). Solo
              cuando se revisa una liquidación; con varias, la acción
              está en cada una de la lista. */}
          <div className="mr-auto">
            {reabrir &&
              (confirmandoReabrir ? (
                <ConfirmarReabrir
                  origen={reabrir.origen}
                  pregunta={`¿Devolver ${reabrir.nombre} a Liquidación?`}
                  busy={reabrir.busy}
                  onYes={reabrir.onReabrir}
                  onNo={() => setConfirmandoReabrir(false)}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmandoReabrir(true)}
                  className="px-3 py-2 text-sm text-red-700 hover:bg-red-50 rounded-lg"
                  title="Sale de por pagar y vuelve a Liquidación para corregirla"
                >
                  Reabrir para corregir
                </button>
              ))}
          </div>
          <GenerarNomina
            resumen={`${nombreDeHoy()} · ${resumen}`}
            generando={generando}
            deshabilitado={generando || !previa || previa.sin_rut.length > 0}
            onGenerar={onGenerar}
          />
        </>
      }
    >
      <CuerpoDeRevision previa={previa} isLoading={isLoading} error={error} />
    </Modal>
  );
}

function NominaAbierta({
  id,
  onVolver,
}: {
  readonly id: number;
  readonly onVolver: () => void;
}) {
  const qc = useQueryClient();
  const [pagando, setPagando] = useState(false);
  const [detalleDe, setDetalleDe] = useState<PorPersona | null>(null);

  const { data: nomina } = useQuery({
    queryKey: ["people", "payroll", id],
    queryFn: () => getPayroll(id),
  });
  const { data: eventos = [] } = useQuery(eventosQueryOptions);
  const nombreEvento = useMemo(() => {
    const m = new Map(
      // El nombre del cliente manda: "Iglesia Adventista" dice más que
      // "N° 394" cuando uno está pagando (Felipe, 16-08). El número
      // queda al lado, chico, para poder buscar la cotización.
      eventos.map((q) => [q.id, `${q.cliente} · N° ${String(q.numero)}`]),
    );
    // El restaurante es "Staff" en toda la nómina, igual que en la
    // pestaña de Planificación (Felipe, 17-08).
    return (qid: string | null) =>
      qid === null ? "Staff" : (m.get(qid) ?? "Evento");
  }, [eventos]);

  // Consolidado por RUT: pieza compartida con el Histórico (08-09).
  const porPersona: PorPersona[] = useMemo(
    () => (nomina ? porPersonaDe(nomina) : []),
    [nomina],
  );

  // Devuelve la promesa: el pago uno a uno espera la nómina nueva antes
  // de soltar el botón (doc 10 §22).
  const refrescar = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["people", "payroll", id] }),
      // También la LISTA de nóminas (Felipe, 03-09): marcaba los 10
      // pagos, volvía, y afuera seguía "0 de 10 · En el banco" — el
      // aviso de refresco solo le llegaba al detalle.
      qc.invalidateQueries({ queryKey: ["people", "payrolls"] }),
    ]);

  const pagadas = porPersona.filter((p) => estadoDelPago(p) === "pagada");
  const seleccionadas = porPersona.filter(
    (p) => estadoDelPago(p) === "seleccionada",
  );
  const pendientes = porPersona.length - pagadas.length - seleccionadas.length;

  if (!nomina) return null;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onVolver}
          aria-label="Volver a las nóminas"
          className="p-2 text-gray-500 hover:text-gray-900 rounded-lg hover:bg-gray-100"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <h2 className="font-semibold text-gray-900">{nomina.label}</h2>
          <p className="text-xs text-gray-500 whitespace-nowrap">
            {pagadas.length} pagadas · {seleccionadas.length} seleccionadas ·{" "}
            {pendientes} pendientes
          </p>
        </div>
        {/* Solo «Pagar una a una» (Felipe, 05-12): seleccionar, «Pagos
            procesados» y «Se cayó el banco» viven en el pie del modal
            (doc 10 §22). Sigue prendido con todas seleccionadas. */}
        <span className="flex-1" />
        {/* Se generó sin cargarla al banco (doc 10 §29). */}
        {pendientes === porPersona.length && nomina.tipo !== "anticipo" && (
          <BotonReabrirNomina
            id={nomina.id}
            personas={porPersona.length}
            total={porPersona.reduce(
              (t, p) => t + p.totalJornada + p.totalPropina,
              0,
            )}
            onReabierta={onVolver}
          />
        )}
        <button
          type="button"
          onClick={() => setPagando(true)}
          disabled={pagadas.length === porPersona.length}
          className="whitespace-nowrap px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-40"
        >
          Pagar una a una
        </button>
      </div>

      {/* EL RESUMEN — una línea por persona: lo que va al banco. */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200 text-left text-gray-500">
              <th className="px-3 py-2 font-medium">Persona</th>
              <th className="px-3 py-2 font-medium text-center">Días</th>
              <th className="px-3 py-2 font-medium text-right">Jornadas</th>
              <th className="px-3 py-2 font-medium text-right">Propinas</th>
              <th className="px-3 py-2 font-medium text-right">Total</th>
              <th className="px-3 py-2 font-medium text-center">Pago</th>
              <th />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {porPersona.map((p) => (
              <tr key={p.personIds.join("-")}>
                <td className="px-3 py-2 text-gray-900">{p.persona?.name}</td>
                <td className="px-3 py-2 text-center tabular-nums">
                  {p.jornadas.length || "—"}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {p.totalJornada > 0 ? clp(p.totalJornada) : "—"}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {p.totalPropina > 0 ? clp(p.totalPropina) : "—"}
                </td>
                <td className="px-3 py-2 text-right tabular-nums font-semibold">
                  {clp(p.totalJornada + p.totalPropina)}
                </td>
                <td className="px-3 py-2 text-center">
                  <EstadoPago p={p} />
                </td>
                <td className="px-3 py-2 text-right whitespace-nowrap">
                  <AccionDelPago
                    nominaId={nomina.id}
                    p={p}
                    onCambio={refrescar}
                  />
                  <button
                    type="button"
                    onClick={() => setDetalleDe(p)}
                    className="ml-3 text-xs text-blue-700 hover:underline"
                  >
                    detalle
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-gray-50 border-t border-gray-200 font-bold">
              <td className="px-3 py-2">Total</td>
              <td />
              <td className="px-3 py-2 text-right tabular-nums">
                {clp(porPersona.reduce((t, p) => t + p.totalJornada, 0))}
              </td>
              <td className="px-3 py-2 text-right tabular-nums">
                {clp(porPersona.reduce((t, p) => t + p.totalPropina, 0))}
              </td>
              <td className="px-3 py-2 text-right tabular-nums">
                {clp(
                  porPersona.reduce(
                    (t, p) => t + p.totalJornada + p.totalPropina,
                    0,
                  ),
                )}
              </td>
              <td colSpan={2} />
            </tr>
          </tfoot>
        </table>
      </div>

      {pagando && (
        <PagoUnoAUno
          nomina={nomina}
          porPersona={porPersona}
          nombreEvento={nombreEvento}
          onCambio={refrescar}
          onCerrar={() => setPagando(false)}
        />
      )}

      {detalleDe && (
        <DetalleTrabajador
          p={detalleDe}
          nombreEvento={nombreEvento}
          onCerrar={() => setDetalleDe(null)}
        />
      )}
    </div>
  );
}

function EstadoPago({ p }: { readonly p: PorPersona }) {
  // Un monto por persona, tres momentos (doc 10 §22): pendiente,
  // seleccionada en el banco y pagada, con la hora de la aprobación.
  const estado = estadoDelPago(p);
  if (estado === "pagada") {
    const paidAt = p.pagos
      .map((g) => g.paid_at)
      .filter((f): f is string => !!f)
      .sort()
      .pop();
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800">
          <Check className="w-3.5 h-3.5" /> pagada
        </span>
        {paidAt && (
          <span className="text-[11px] text-gray-500">
            {formatMomento(paidAt, "diaHora")}
          </span>
        )}
      </span>
    );
  }
  if (estado === "seleccionada")
    return (
      <span className="whitespace-nowrap rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-800">
        seleccionada
      </span>
    );
  return <span className="text-gray-400 text-xs">pendiente</span>;
}

/**
 * DESMARCAR Y QUITAR, de a una persona (doc 10 §22). «Desmarcar» saca
 * una pagada que el banco no pagó (rebote, caída) y la deja pendiente,
 * fuera del panel de caja; antes solo se arreglaba por SQL. «Quitar»
 * suelta una seleccionada por error. Solo aquí, en la nómina: el
 * Histórico no se reabre.
 */
function AccionDelPago({
  nominaId,
  p,
  onCambio,
}: {
  readonly nominaId: number;
  readonly p: PorPersona;
  readonly onCambio: () => Promise<unknown>;
}) {
  const [preguntando, setPreguntando] = useState(false);
  const estado = estadoDelPago(p);

  const desmarcar = useMutation({
    mutationFn: async () => {
      // Dos fichas con el mismo RUT: la transferencia fue una sola.
      for (const personId of p.personIds) {
        await marcarPago(nominaId, {
          person_id: personId,
          jornada_paid: false,
          propina_paid: false,
        });
      }
    },
    onSuccess: async () => {
      setPreguntando(false);
      await onCambio();
      toast.success(`${p.persona?.name ?? "La persona"} volvió a pendiente`);
    },
    onError: (e: unknown) => toast.error(humanizeApiError(e)),
  });

  const quitar = useMutation({
    mutationFn: () => seleccionarEnElBanco(nominaId, p.personIds, false),
    onSuccess: () => onCambio(),
    onError: (e: unknown) => toast.error(humanizeApiError(e)),
  });

  if (estado === "pagada") {
    if (preguntando)
      return (
        <ConfirmInline
          question={`¿Desmarcar a ${p.persona?.name ?? "esta persona"}?`}
          yesLabel="Sí, desmarcar"
          busy={desmarcar.isPending}
          onYes={() => desmarcar.mutate()}
          onNo={() => setPreguntando(false)}
        />
      );
    return (
      <button
        type="button"
        onClick={() => setPreguntando(true)}
        className="text-xs text-red-700 hover:underline"
      >
        Desmarcar
      </button>
    );
  }
  if (estado === "seleccionada")
    return (
      <button
        type="button"
        onClick={() => quitar.mutate()}
        disabled={quitar.isPending}
        className="text-xs text-gray-500 hover:text-gray-800 hover:underline disabled:opacity-50"
      >
        Quitar
      </button>
    );
  return null;
}

/** EL DETALLE PARA EL TRABAJADOR: qué días, qué propina y por qué.
 *  SIN NINGÚN dato bancario — es un papel que se le muestra a alguien.
 *  Si es de planta, la sección de jornadas solo aparece si hizo un
 *  turno extra pagado. */
function DetalleTrabajador({
  p,
  nombreEvento,
  onCerrar,
}: {
  readonly p: PorPersona;
  readonly nombreEvento: (qid: string | null) => string;
  readonly onCerrar: () => void;
}) {
  return (
    // La pieza de la casa (18-08): mismo motivo que los otros dos.
    <Modal
      titulo={p.persona?.name ?? "Detalle"}
      ancho="max-w-md"
      onCerrar={onCerrar}
    >
      {/* El mismo desglose que la pantalla de pago (Felipe, 17-08). */}
      <DesgloseDePago p={p} nombreEvento={nombreEvento} etiquetaTotal="Total" />
    </Modal>
  );
}
