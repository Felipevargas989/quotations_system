import { useEffect, useState } from "react";
import { useQueries } from "@tanstack/react-query";
import { getContactoDeReserva } from "../../services/aloha.service";
import type { Solicitud } from "../../services/solicitudes.service";
import { matchesSearch } from "../../utils/searchMatch";
import { humanizeApiError } from "../../utils/apiErrors";
import { useCabanasPorBoletear } from "./cabanas";
import CajaDePendientes from "./CajaDePendientes";
import ChipDeCabana from "./ChipDeCabana";
import {
  AvisosDeLaCabana,
  BotonesDeEmitir,
  NoEmitirLaCabana,
  NoEmitirLasCabanas,
  VentanaDeEmision,
} from "./EmisionDeCabanas";
import {
  enSuMoneda,
  loVendido,
  medioEnPalabras,
  nombreDelPendiente,
  pedida,
  seEmite,
  type PendienteDeCabana,
} from "./pendientesDeCabana";
import { clp, horaDe } from "./solicitudes";
import { FilaDeCabana, TablaDeCabanas } from "./TablaDeCabanas";

// «PENDIENTES DE BOLETA O FACTURA» (doc 26 §4, §5 y §7.4; Felipe,
// 30-11-2026 y 17-12-2026). Cada reserva con algo pagado sin documento,
// cuando el huésped hace check-in en Aloha (§5.6), por cualquier canal; la
// pagada sin check-in, al día siguiente de su llegada. El monto no se
// escribe, salvo en dólares (§4.3). Recepción la solicita y los demás la
// emiten, también la ya solicitada, desde la misma fila. Al día siguiente
// de la llegada va en ámbar; la boleteada de más, en rojo.

const SIN_CHECK_IN =
  "Pasó el día de llegada y Aloha no marca el check-in: no llegó, o falta marcarlo en Aloha.";

const diaDe = (iso: string) => {
  const d = new Date(iso);
  const dos = (n: number) => String(n).padStart(2, "0");
  return `${dos(d.getDate())}-${dos(d.getMonth() + 1)}`;
};

/** El monto y su línea chica: lo que pidió recepción o lo que falta. */
const montoDe = ({ r, s }: PendienteDeCabana) => {
  if (s)
    return {
      monto: clp(s.total),
      detalle: `${medioEnPalabras(s.medio_de_pago)} · ${s.solicitada_por_nombre}`,
    };
  if (!r) return { monto: "", detalle: null };
  if (r.pide_monto)
    return {
      monto: enSuMoneda(r) ?? clp(r.por_boletear),
      detalle: "pide los pesos",
    };
  // Ya pedida y sin nada más por pedir: se muestra lo que se pidió.
  if (r.en_camino && r.por_boletear === 0)
    return { monto: clp(r.boleteado), detalle: "pedido" };
  return {
    monto: clp(r.por_boletear),
    detalle: r.boleteado > 0 ? `ya documentado ${clp(r.boleteado)}` : "pagado",
  };
};

const fondoDe = ({ r }: PendienteDeCabana, marcada: boolean) =>
  marcada
    ? "bg-blue-50"
    : r?.revisar
      ? "bg-red-50"
      : r?.atrasada
        ? "bg-amber-50"
        : "bg-white";

export default function CabanasPorBoletear({
  solicita,
  filas,
  solicitudes = [],
  marcar: devuelta = null,
  marcarSolicitud = null,
}: {
  readonly solicita: boolean;
  /** Las de este bloque (§7.2: sin las que ya están en «Check-in hoy»). */
  readonly filas: readonly PendienteDeCabana[];
  /** Todas, para decir cuál es la repetida. */
  readonly solicitudes?: readonly Solicitud[];
  /** Doc 19 §9.84: la reserva o la solicitud que volvió de una nota de
   *  venta con «✓ Emitir»: llega marcada. */
  readonly marcar?: string | null;
  readonly marcarSolicitud?: number | null;
}) {
  const q = useCabanasPorBoletear(true);
  const [buscar, setBuscar] = useState("");
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  const [enVentana, setEnVentana] = useState<PendienteDeCabana[] | null>(null);
  const [preguntando, setPreguntando] = useState<string | null>(null);
  const llega =
    devuelta ??
    (marcarSolicitud == null
      ? null
      : (filas.find((p) => p.s?.id === marcarSolicitud)?.id ?? null));
  useEffect(() => {
    if (llega) setMarcadas((m) => new Set(m).add(llega));
  }, [llega]);
  // Doc 19 §9.81 y §9.82: sin correo, el teléfono del huésped, leído de
  // Aloha en el momento.
  const sinCorreo = filas.filter((p) => p.r && !p.s && !p.r.correo);
  const contactos = useQueries({
    queries: sinCorreo.map((p) => ({
      queryKey: ["facturacion", "aloha", "contacto", p.id],
      queryFn: () => getContactoDeReserva(p.id),
      staleTime: 5 * 60_000,
      retry: false,
    })),
  });
  const telefonoDe = (id: string) =>
    contactos[sinCorreo.findIndex((p) => p.id === id)]?.data?.telefono ?? null;

  if (q.isLoading)
    return (
      <p className="text-sm text-gray-500">Cargando las reservas de Aloha…</p>
    );
  const visibles = filas.filter(({ r, s }) =>
    matchesSearch(
      buscar,
      r?.codigo,
      nombreDelPendiente({ id: "", r, s }),
      r?.cabana,
      r?.huesped,
      s?.correo ?? r?.correo,
      s?.rut,
      s?.receptor?.razon_social,
      s?.solicitada_por_nombre,
      s ? loVendido(s) : null,
    ),
  );
  // Recepción no mezcla: lo que pide y lo ya pedido van por separado.
  const seMarca = (p: PendienteDeCabana) => seEmite(p) && !(solicita && p.s);
  const marcables = visibles.filter(seMarca);
  const elegidas = filas.filter((p) => seMarca(p) && marcadas.has(p.id));
  const marcar = (cuales: readonly string[], si: boolean) =>
    setMarcadas((m) => {
      const n = new Set(m);
      for (const id of cuales)
        if (si) n.add(id);
        else n.delete(id);
      return n;
    });

  return (
    <div className="space-y-3">
      {enVentana && (
        <VentanaDeEmision
          elegidas={enVentana}
          solicita={solicita}
          telefonoDe={telefonoDe}
          onCerrar={() => {
            setEnVentana(null);
            setMarcadas(new Set());
          }}
        />
      )}
      {q.isError && (
        <p className="text-sm text-red-700">
          {humanizeApiError(
            q.error,
            "No se pudieron leer las reservas de Aloha.",
          )}
        </p>
      )}
      {q.data && !q.data.conectado && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Eventia todavía no tiene la llave de la API de Aloha: los montos
          pueden no estar al día.
        </p>
      )}
      <CajaDePendientes
        buscar={buscar}
        onBuscar={setBuscar}
        placeholder="Buscar por reserva, cabaña, huésped o correo"
        aviso={
          marcables.length > 1 ? (
            <label className="flex items-center gap-1.5 whitespace-nowrap text-sm text-gray-700">
              <input
                type="checkbox"
                aria-label="Marcar todas"
                checked={marcables.every((p) => marcadas.has(p.id))}
                onChange={(ev) =>
                  marcar(
                    marcables.map((p) => p.id),
                    ev.target.checked,
                  )
                }
              />{" "}
              Todas
            </label>
          ) : null
        }
        accion={
          <>
            {!solicita && (
              <NoEmitirLasCabanas
                elegidas={elegidas}
                onListas={(ids) => marcar(ids, false)}
              />
            )}
            <button
              type="button"
              onClick={() => setEnVentana(elegidas)}
              disabled={elegidas.length === 0}
              title={
                elegidas.length === 0 ? "Marca primero las cabañas" : undefined
              }
              className="whitespace-nowrap rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {solicita ? "Solicitar" : "Emitir"} seleccionadas
              {elegidas.length > 0 ? ` (${elegidas.length})` : ""}
            </button>
          </>
        }
        vacio={
          filas.length === 0
            ? "No hay cabañas pendientes de boleta o factura."
            : visibles.length === 0
              ? `Ninguna cabaña pendiente coincide con «${buscar.trim()}».`
              : null
        }
      >
        <TablaDeCabanas titulo="Pendientes de boleta o factura">
          {visibles.map((p) => {
            const { r, s } = p;
            const { monto, detalle } = montoDe(p);
            const telefono = telefonoDe(p.id);
            return [
              <FilaDeCabana
                key={p.id}
                reserva={
                  r ?? {
                    codigo: null,
                    cabana: s?.para ?? null,
                    numero: null,
                    huesped: s ? loVendido(s) : null,
                    llegada: null,
                    salida: null,
                    canal_nombre: "Recepción",
                  }
                }
                fechas={
                  !r && s
                    ? `pedida ${diaDe(s.created_at)} ${horaDe(s.created_at)}`
                    : undefined
                }
                correo={
                  s?.correo ??
                  r?.correo ??
                  (telefono ? `Tel. ${telefono}` : "Sin correo")
                }
                bajoElCanal={
                  r?.motivo === "sin_check_in" ? (
                    <span title={SIN_CHECK_IN} className="text-orange-700">
                      Sin check-in
                    </span>
                  ) : r?.motivo ? (
                    <span className="text-emerald-700">Check-in</span>
                  ) : null
                }
                fondo={fondoDe(p, marcadas.has(p.id))}
                onClick={
                  seMarca(p)
                    ? () => marcar([p.id], !marcadas.has(p.id))
                    : undefined
                }
                casilla={
                  seMarca(p) && (
                    <input
                      type="checkbox"
                      aria-label={`Marcar ${nombreDelPendiente(p)}`}
                      checked={marcadas.has(p.id)}
                      onChange={(ev) => marcar([p.id], ev.target.checked)}
                    />
                  )
                }
                monto={monto}
                detalle={detalle}
                estado={
                  <ChipDeCabana
                    estado={
                      s?.estado === "emitiendo"
                        ? "emitiendo"
                        : r?.revisar
                          ? "revisar"
                          : pedida(p)
                            ? "solicitada"
                            : "falta_boleta"
                    }
                  />
                }
                accion={
                  <BotonesDeEmitir
                    p={p}
                    solicita={solicita}
                    preguntando={preguntando === p.id}
                    onEmitir={() => setEnVentana([p])}
                    onNoEmitir={() => setPreguntando(p.id)}
                  />
                }
              />,
              preguntando === p.id && (
                <NoEmitirLaCabana
                  key={`${p.id}-no-emitir`}
                  p={p}
                  onListo={() => setPreguntando(null)}
                />
              ),
              <AvisosDeLaCabana
                key={`${p.id}-avisos`}
                p={p}
                solicitudes={solicitudes}
              />,
            ];
          })}
        </TablaDeCabanas>
      </CajaDePendientes>
    </div>
  );
}
