import { useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { RefreshCw } from "lucide-react";
import { useAuth } from "../../../contexts/AuthContext";
import TituloDeSeccion from "../../../components/grilla/TituloDeSeccion";
import { toast } from "../../../components/toast/Toast";
import { humanizeApiError } from "../../../utils/apiErrors";
import {
  desmarcarCoordinado,
  getPanelOperativo,
  marcarCoordinado,
  type EventoOperativo,
  type PanelOperativo,
} from "../../../services/operativo.service";
import {
  PERIODOS,
  diasCargados,
  eventosDelRango,
  fechaCorta,
  rangoDe,
  rotuloDelRango,
  type Periodo,
} from "./rangoOperativo";

// EL DASHBOARD OPERATIVO (30-11-2026; maqueta aprobada por Felipe: «Sí,
// prográmala»). Mapa 13 §9.
//
// Reglas de la casa que lo dibujan (memorias de Felipe):
//  - Color con significado y tarjetas blancas: rojo = falta, ámbar = por
//    hacer, verde = listo. Cada sección con su pestaña de color
//    (TituloDeSeccion): proveedores naranja, gente violeta (el color del
//    personal en la sábana), otros pendientes ámbar.
//  - Chips de una palabra; el detalle va en la línea chica de abajo.
//  - Cada fila igual: fecha | qué y de quién | chip | acción, siempre en el
//    mismo lugar.

type Tono = "rojo" | "ambar" | "verde";

const CHIP: Record<Tono, string> = {
  rojo: "bg-red-100 text-red-800",
  ambar: "bg-amber-100 text-amber-800",
  verde: "bg-emerald-100 text-emerald-800",
};

function Chip({ tono, children }: { tono: Tono; children: ReactNode }) {
  return (
    <span
      className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-center text-xs font-semibold ${CHIP[tono]}`}
    >
      {children}
    </span>
  );
}

function Fila({
  fecha,
  titulo,
  detalle,
  chip,
  accion,
}: {
  fecha: string;
  titulo: ReactNode;
  detalle: ReactNode;
  chip: ReactNode;
  accion?: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[6.5rem_minmax(0,1fr)_7rem_7rem] items-center gap-3 border-b border-gray-100 py-2 text-sm last:border-b-0">
      <span className="font-medium text-gray-900">{fecha}</span>
      <div className="min-w-0">
        <div className="truncate text-gray-900">{titulo}</div>
        <div className="truncate text-xs text-gray-500">{detalle}</div>
      </div>
      <div className="text-center">{chip}</div>
      <div className="text-right">{accion}</div>
    </div>
  );
}

const nEvento = (e: { id: string; numero: number | null }) => (
  <Link
    to={`/negocio/${e.id}`}
    className="font-medium text-blue-700 hover:underline"
    target="_blank"
    rel="noreferrer"
  >
    #{e.numero ?? "—"}
  </Link>
);

const quien = (e: { numero: number | null; cliente: string | null }) =>
  e.cliente ? ` ${e.cliente.trim()}` : "";

function Tarjeta({
  titulo,
  cifra,
  detalle,
  borde,
}: {
  titulo: string;
  cifra: number;
  detalle: string;
  borde: string;
}) {
  return (
    <div className={`rounded-lg border-t-4 bg-white p-4 shadow ${borde}`}>
      <p className="text-sm font-medium text-gray-600">{titulo}</p>
      <p className="text-3xl font-bold text-gray-900">{cifra}</p>
      <p className="truncate text-xs text-gray-500" title={detalle}>
        {detalle}
      </p>
    </div>
  );
}

const vacio = (texto: string) => (
  <p className="py-3 text-sm text-gray-500">{texto}</p>
);

export default function DashboardOperativo() {
  const { company } = useAuth();
  const queryClient = useQueryClient();
  const [periodo, setPeriodo] = useState<Periodo>("15");
  const clave = ["dashboard-operativo", company?.id];

  const panelQuery = useQuery({
    queryKey: clave,
    queryFn: getPanelOperativo,
    enabled: !!company?.id,
    refetchInterval: 5 * 60_000,
  });

  const coordinar = useMutation({
    mutationFn: ({
      evento,
      supplierId,
      marcar,
    }: {
      evento: string;
      supplierId: number;
      marcar: boolean;
    }) =>
      marcar
        ? marcarCoordinado(evento, supplierId)
        : desmarcarCoordinado(evento, supplierId),
    onSuccess: (_r, v) => {
      // Al instante en la pantalla; el motor confirma al volver a leer.
      queryClient.setQueryData<PanelOperativo>(clave, (viejo) =>
        viejo
          ? {
              ...viejo,
              eventos: viejo.eventos.map((e) =>
                e.id !== v.evento
                  ? e
                  : {
                      ...e,
                      proveedores: e.proveedores.map((p) =>
                        p.supplierId !== v.supplierId
                          ? p
                          : {
                              ...p,
                              coordinado: v.marcar
                                ? { por: "Tú", en: new Date().toISOString() }
                                : null,
                            },
                      ),
                    },
              ),
            }
          : viejo,
      );
      queryClient.invalidateQueries({ queryKey: clave });
    },
    onError: (err) => toast.error(humanizeApiError(err)),
  });

  const panel = panelQuery.data;
  const rango = useMemo(
    () => (panel ? rangoDe(periodo, panel.hoy) : null),
    [panel, periodo],
  );
  const eventos = useMemo(
    () => (panel && rango ? eventosDelRango(panel.eventos, rango) : []),
    [panel, rango],
  );

  if (panelQuery.isLoading) {
    return (
      <div className="animate-pulse space-y-4">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-lg bg-gray-200" />
          ))}
        </div>
        <div className="h-64 rounded-xl bg-gray-200" />
      </div>
    );
  }
  if (panelQuery.isError || !panel || !rango) {
    return (
      <div className="rounded-lg bg-white p-6 shadow">
        <p className="text-sm text-red-700">
          No se pudo cargar el Dashboard operativo.
        </p>
        <button
          onClick={() => panelQuery.refetch()}
          className="mt-3 rounded-lg border border-gray-300 px-3 py-1.5 text-sm hover:bg-gray-50"
        >
          Reintentar
        </button>
      </div>
    );
  }

  // ---- Proveedores: una fila por evento y proveedor ----
  const filasProveedor = eventos.flatMap((e) => [
    ...e.proveedores.map((p) => ({ e, p })),
  ]);
  const sinProveedor = eventos.filter((e) => e.sinProveedor.length > 0);
  const porCoordinar = filasProveedor.filter((f) => !f.p.coordinado).length;

  // ---- Gente ----
  const faltaGente = eventos.filter(
    (e) => e.gente.estado === "sin_gente" || e.gente.estado === "faltan",
  );
  const vacias = eventos.reduce((s, e) => s + e.gente.vacias, 0);
  const porConfirmar = eventos.reduce((s, e) => s + e.gente.porConfirmar, 0);

  // ---- Otros pendientes ----
  const conVencidas = eventos.filter((e) => e.cuotasVencidas > 0);
  const sinAbono = eventos.filter((e) => e.sinAbono);
  const cargados = diasCargados(eventos, rango);
  const porCerrar = panel.porCerrar.filter(
    (q) => q.fecha >= rango.desde && q.fecha <= rango.hasta,
  );
  const numeros = (lista: { id: string; numero: number | null }[]) => (
    <>
      {lista.map((e, i) => (
        <span key={e.id}>
          {i > 0 && ", "}
          {nEvento(e)}
        </span>
      ))}
    </>
  );
  const otros: {
    tono: Tono;
    chip: string;
    texto: string;
    detalle: ReactNode;
  }[] = [];
  if (panel.sinCerrar.length > 0)
    otros.push({
      tono: "rojo",
      chip: "Sin cerrar",
      texto: `${panel.sinCerrar.length} ${panel.sinCerrar.length === 1 ? "evento ya pasó y sigue aceptado" : "eventos ya pasaron y siguen aceptados"}: márcalos realizados en Post-Venta`,
      detalle: numeros(panel.sinCerrar),
    });
  if (conVencidas.length > 0)
    otros.push({
      tono: "rojo",
      chip: "Cuota vencida",
      texto: `${conVencidas.length} ${conVencidas.length === 1 ? "evento" : "eventos"} con cuotas vencidas`,
      detalle: numeros(conVencidas),
    });
  if (sinAbono.length > 0)
    otros.push({
      tono: "ambar",
      chip: "Sin abono",
      texto: `${sinAbono.length} ${sinAbono.length === 1 ? "evento" : "eventos"} sin ningún pago`,
      detalle: numeros(sinAbono),
    });
  for (const d of cargados)
    otros.push({
      tono: "ambar",
      chip: "Día cargado",
      texto: `${fechaCorta(d.dia)}: ${d.eventos.length} eventos, ${d.eventos.reduce((s, e) => s + (e.personas || 0), 0)} personas`,
      detalle: numeros(d.eventos),
    });
  for (const q of porCerrar)
    otros.push({
      tono: "ambar",
      chip: "Por cerrar",
      texto: `#${q.numero}${quien(q)}, ${q.personas} personas, ${fechaCorta(q.fecha)}`,
      detalle: (
        <>
          {nEvento(q)}{" "}
          {q.estado === "en_negociacion" ? "en negociación" : "enviada"}
          {q.nota ? ` · «${q.nota}»` : ""}
        </>
      ),
    });

  const detalleGente = (e: EventoOperativo) => {
    const g = e.gente;
    const pers = e.personas ? `${e.personas} personas · ` : "";
    if (g.estado === "sin_gente") return `${pers}nadie puesto en Gestión`;
    if (g.estado === "faltan")
      return `${pers}${g.vacias} ${g.vacias === 1 ? "silla vacía" : "sillas vacías"} de ${g.puestos}`;
    if (g.estado === "por_confirmar")
      return `${pers}${g.porConfirmar} freelance por confirmar`;
    return `${pers}${g.puestos} ${g.puestos === 1 ? "puesto" : "puestos"}`;
  };
  const CHIP_GENTE: Record<EventoOperativo["gente"]["estado"], [Tono, string]> =
    {
      sin_gente: ["rojo", "Sin gente"],
      faltan: ["rojo", "Faltan"],
      por_confirmar: ["ambar", "Por confirmar"],
      con_gente: ["verde", "Con gente"],
    };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        {PERIODOS.map((p) => (
          <button
            key={p.clave}
            onClick={() => setPeriodo(p.clave)}
            className={`rounded-full border px-3 py-1 text-sm ${
              periodo === p.clave
                ? "border-blue-300 bg-blue-50 font-medium text-blue-700"
                : "border-gray-300 text-gray-600 hover:bg-gray-50"
            }`}
          >
            {p.nombre}
          </button>
        ))}
        <span className="ml-1 text-sm text-gray-500">
          {rotuloDelRango(rango)}
        </span>
        <button
          onClick={() => panelQuery.refetch()}
          className="ml-auto rounded-lg p-2 text-gray-400 hover:bg-blue-50 hover:text-blue-600"
          title="Actualizar datos ahora"
        >
          <RefreshCw
            size={18}
            className={panelQuery.isFetching ? "animate-spin" : ""}
          />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Tarjeta
          titulo="Eventos"
          cifra={eventos.length}
          detalle={`${eventos.reduce((s, e) => s + (e.personas || 0), 0)} personas`}
          borde="border-emerald-600"
        />
        <Tarjeta
          titulo="Gente por conseguir"
          cifra={faltaGente.length}
          detalle={`eventos sin gente completa · ${vacias} sillas vacías · ${porConfirmar} por confirmar`}
          borde="border-violet-600"
        />
        <Tarjeta
          titulo="Proveedores"
          cifra={porCoordinar}
          detalle={`por coordinar · ${filasProveedor.length - porCoordinar} coordinados · ${sinProveedor.length} sin proveedor`}
          borde="border-orange-700"
        />
        <Tarjeta
          titulo="Avisos"
          cifra={otros.length}
          detalle="para revisar"
          borde="border-amber-700"
        />
      </div>

      <section className="rounded-lg bg-white p-4 shadow">
        <TituloDeSeccion titulo="Proveedores por coordinar" color="naranja" />
        <div className="mt-2">
          {filasProveedor.length === 0 && sinProveedor.length === 0
            ? vacio("Nada que coordinar en este rango.")
            : null}
          {/* En orden de fecha (la de los eventos): de cada evento, sus
              proveedores y, al final, lo que no tiene proveedor. */}
          {eventos.flatMap((e) => [
            ...e.proveedores.map((p) => (
              <Fila
                key={`${e.id}-${p.supplierId}`}
                fecha={fechaCorta(e.desde)}
                titulo={p.proveedor}
                detalle={
                  <>
                    {nEvento(e)}
                    {quien(e)} · {p.servicios.join(" · ")}
                    {p.coordinado &&
                      ` · coordinado${p.coordinado.por ? ` por ${p.coordinado.por}` : ""}`}
                  </>
                }
                chip={
                  p.coordinado ? (
                    <Chip tono="verde">Coordinado</Chip>
                  ) : (
                    <Chip tono="ambar">Coordinar</Chip>
                  )
                }
                accion={
                  <button
                    disabled={coordinar.isPending}
                    onClick={() =>
                      coordinar.mutate({
                        evento: e.id,
                        supplierId: p.supplierId,
                        marcar: !p.coordinado,
                      })
                    }
                    className={`rounded-md px-2 py-1 text-xs ${
                      p.coordinado
                        ? "text-gray-400 hover:bg-gray-50 hover:text-gray-600"
                        : "border border-emerald-600 text-emerald-700 hover:bg-emerald-50"
                    }`}
                  >
                    {p.coordinado ? "Deshacer" : "Listo"}
                  </button>
                }
              />
            )),
            ...(e.sinProveedor.length === 0
              ? []
              : [
                  <Fila
                    key={`${e.id}-sin`}
                    fecha={fechaCorta(e.desde)}
                    titulo={e.sinProveedor.join(" · ")}
                    detalle={
                      <>
                        {nEvento(e)}
                        {quien(e)} · el servicio no tiene proveedor en su receta
                        del Catálogo
                      </>
                    }
                    chip={<Chip tono="rojo">Sin proveedor</Chip>}
                  />,
                ]),
          ])}
        </div>
      </section>

      <section className="rounded-lg bg-white p-4 shadow">
        <TituloDeSeccion titulo="Gente por conseguir" color="violeta" />
        <div className="mt-2">
          {eventos.length === 0 && vacio("No hay eventos en este rango.")}
          {eventos.map((e) => {
            const [tono, texto] = CHIP_GENTE[e.gente.estado];
            return (
              <Fila
                key={e.id}
                fecha={fechaCorta(e.desde)}
                titulo={
                  <>
                    {nEvento(e)}
                    {quien(e)}
                  </>
                }
                detalle={detalleGente(e)}
                chip={<Chip tono={tono}>{texto}</Chip>}
              />
            );
          })}
        </div>
      </section>

      <section className="rounded-lg bg-white p-4 shadow">
        <TituloDeSeccion titulo="Otros pendientes" color="ambar" />
        <div className="mt-2">
          {otros.length === 0 && vacio("Nada pendiente en este rango.")}
          {otros.map((o, i) => (
            <div
              key={i}
              className="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-3 border-b border-gray-100 py-2 text-sm last:border-b-0"
            >
              <div>
                <Chip tono={o.tono}>{o.chip}</Chip>
              </div>
              <div className="min-w-0">
                <div className="truncate text-gray-900">{o.texto}</div>
                <div className="truncate text-xs text-gray-500">
                  {o.detalle}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
