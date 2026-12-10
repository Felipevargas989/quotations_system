import { useState } from "react";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import ConfirmInline from "../../components/ConfirmInline";
import { toast } from "../../components/toast/Toast";
import type { MedioDePago } from "../../constants/facturacion";
import {
  boletearReserva,
  getContactoDeReserva,
  marcarYaBoleteada,
  type ReservaPorBoletear,
} from "../../services/aloha.service";
import { RECEPTOR_VACIO } from "../postventa/facturacion/datosDeLaFactura";
import { humanizeApiError } from "../../utils/apiErrors";
import { diasDesde, masAntiguosPrimero } from "./antiguedad";
import ChipDeDias from "./ChipDeDias";
import { LLAVE_CABANAS, useCabanasPorBoletear } from "./cabanas";
import { LLAVE_DEL_TURNO, LLAVE_SOLICITUDES, clp } from "./solicitudes";
import CajaDePendientes, { CLASE_TABLA } from "./CajaDePendientes";
import EmisionDeSeleccionadas from "./EmisionDeSeleccionadas";
import type { DatosDeLaFila, FilaParaEmitir, ResultadoDeLaFila } from "./tanda";
import { matchesSearch } from "../../utils/searchMatch";

// «CABAÑAS»: POR BOLETEAR DESDE ALOHA (doc 26 §4 y §5; Felipe, 30-11-2026).
// Cada reserva con algo pagado en Aloha sin boletear, cuando el huésped hace
// check-in en Aloha (doc 26 §5.6; Felipe, 02-12-2026), por cualquier canal.
// La pagada sin check-in (no llegó, o no se marcó en Aloha) aparece sola al
// día siguiente de su llegada, con «Sin check-in». El monto es lo pagado en
// Aloha menos lo boleteado: no se escribe. Recepción elige el medio de pago
// y el correo y manda la solicitud (doc 19 §9.45); los demás cargos emiten
// directo. Al día siguiente de la llegada, sin boletear, la fila va en
// ámbar; un pago
// revertido después de boletear, en rojo, para revisarlo con nota de
// crédito.
// «Emitir DTE» (doc 26 §4.1; Felipe, 01-12-2026): boleta o factura. La
// factura pide el RUT y los datos del receptor (Aloha no los tiene); el RUT
// llena el resto, como en «Nuevo DTE». «Ya está boleteada» (§4.2, nunca
// recepción) la saca de la lista sin emitir: se boleteó fuera de Eventia.

/** «18-12» desde «2026-12-18»: la fecha de Aloha ya es del día, sin hora. */
const diaMes = (f: string | null) =>
  f ? `${f.slice(8, 10)}-${f.slice(5, 7)}` : "";

/** El chip de por qué está en la lista (doc 26 §5.6): una palabra, con su
 *  color; el detalle va en el `title`. */
const CHIP_DEL_MOTIVO = {
  check_in: {
    texto: "Check-in",
    clase: "bg-emerald-100 text-emerald-800",
    detalle: "El huésped hizo check-in en Aloha.",
  },
  sin_check_in: {
    texto: "Sin check-in",
    clase: "bg-orange-100 text-orange-800",
    detalle:
      "Pasó el día de llegada y Aloha no marca el check-in: no llegó, o falta marcarlo en Aloha.",
  },
} as const;

/** §9.77: lo que entra a la tanda. */
const esMarcable = (r: ReservaPorBoletear) =>
  !r.revisar && !r.en_camino && r.por_boletear > 0;

const cabanaDe = (r: ReservaPorBoletear) =>
  r.numero ? `Cabaña ${r.numero}` : (r.cabana ?? "Cabaña");

/** §9.80: la reserva como fila de «Emitir seleccionadas»; de fábrica,
 *  boleta (el 98 % de las cabañas). */
const filaDe = (
  r: ReservaPorBoletear,
  telefono?: string | null,
): FilaParaEmitir => ({
  id: r.reserva_id,
  telefono: telefono ?? null,
  titulo: cabanaDe(r),
  detalle: r.codigo,
  quien: r.huesped,
  monto: r.por_boletear,
  inicial: {
    tipo: "boleta",
    medio: "",
    correo: r.correo ?? "",
    receptor: RECEPTOR_VACIO,
  },
});

/** Emite (o solicita) una reserva con el `boletear` de siempre. */
const emitirReserva = async (
  id: string,
  d: DatosDeLaFila,
): Promise<ResultadoDeLaFila> => {
  const r = await boletearReserva(id, {
    correo: d.correo.trim(),
    medio_de_pago: d.medio as MedioDePago,
    tipo: d.tipo,
    ...(d.tipo === "factura" ? { receptor: d.receptor } : {}),
  });
  if (r.boleta?.estado === "por_confirmar") return { como: "por_confirmar" };
  if (r.solicitud) return { como: "solicitada" };
  return {
    como: "emitida",
    folio: (d.tipo === "factura" ? r.factura?.folio : r.boleta?.folio) ?? null,
    aviso: r.aviso,
  };
};

function Fila({
  r,
  solicita,
  marcada = false,
  onMarcar,
}: {
  readonly r: ReservaPorBoletear;
  readonly solicita: boolean;
  /** §9.77: la casilla de la tanda (sin ella, la fila no se marca). */
  readonly marcada?: boolean;
  readonly onMarcar?: (si: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [enviando, setEnviando] = useState(false);
  const [marcando, setMarcando] = useState(false);

  const alDia = () => {
    void queryClient.invalidateQueries({ queryKey: LLAVE_CABANAS });
    void queryClient.invalidateQueries({ queryKey: LLAVE_DEL_TURNO });
    void queryClient.invalidateQueries({ queryKey: LLAVE_SOLICITUDES });
    void queryClient.invalidateQueries({
      queryKey: ["facturacion", "lista"],
    });
  };

  const yaBoleteada = async () => {
    setEnviando(true);
    try {
      await marcarYaBoleteada(r.reserva_id);
      toast.success(`${cabanaDe(r)} sale de la lista: ya estaba facturada`);
      setMarcando(false);
      alDia();
    } catch (e) {
      toast.error(humanizeApiError(e, "No se pudo marcar la reserva."));
    } finally {
      setEnviando(false);
    }
  };

  const fondo = r.revisar
    ? "bg-red-50"
    : r.atrasada
      ? "bg-amber-50"
      : "bg-white";

  return (
    <>
      <tr
        onClick={(ev) => {
          // Como en «Por facturar»: pinchar la fila la marca; los botones,
          // enlaces y la casilla hacen lo suyo.
          if (
            !onMarcar ||
            (ev.target as HTMLElement).closest("a, button, input, label")
          )
            return;
          onMarcar(!marcada);
        }}
        className={`border-t border-gray-100 ${marcada ? "bg-blue-50" : fondo} ${onMarcar ? "cursor-pointer hover:bg-blue-50/60" : ""}`}
      >
        <td className="w-9 px-3 py-2">
          {onMarcar && (
            <input
              type="checkbox"
              aria-label={`Marcar ${cabanaDe(r)}`}
              checked={marcada}
              onChange={(ev) => onMarcar(ev.target.checked)}
            />
          )}
        </td>
        <td className="whitespace-nowrap px-3 py-2 font-medium text-gray-900">
          {r.codigo ?? "—"}
        </td>
        <td className="whitespace-nowrap px-3 py-2">
          <div className="text-gray-900">{cabanaDe(r)}</div>
          {r.numero && r.cabana && (
            <div className="text-xs text-gray-500">{r.cabana}</div>
          )}
        </td>
        <td className="whitespace-nowrap px-3 py-2 text-gray-900">
          {r.huesped ?? "—"}
        </td>
        <td className="whitespace-nowrap px-3 py-2">
          <div className="text-gray-900">
            {diaMes(r.llegada)} al {diaMes(r.salida)}
          </div>
          {r.noches != null && (
            <div className="text-xs text-gray-500">
              {r.noches} {r.noches === 1 ? "noche" : "noches"}
            </div>
          )}
          <span className="mr-1 mt-1 inline-block">
            <ChipDeDias dias={diasDesde(r.llegada)} />
          </span>
          {r.motivo && (
            <span
              title={CHIP_DEL_MOTIVO[r.motivo].detalle}
              className={`mt-1 inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${CHIP_DEL_MOTIVO[r.motivo].clase}`}
            >
              {CHIP_DEL_MOTIVO[r.motivo].texto}
            </span>
          )}
        </td>
        <td className="whitespace-nowrap px-3 py-2 text-right text-gray-700">
          {clp(r.pagado)}
        </td>
        <td className="whitespace-nowrap px-3 py-2 text-right text-gray-700">
          {clp(r.boleteado)}
        </td>
        <td className="whitespace-nowrap px-3 py-2 text-right font-semibold text-gray-900">
          {clp(r.por_boletear)}
        </td>
        <td className="whitespace-nowrap px-3 py-2 text-right">
          {r.revisar ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
              <AlertTriangle size={13} /> Revisar
            </span>
          ) : r.en_camino ? (
            <span className="text-xs font-semibold text-blue-700">
              En camino
            </span>
          ) : solicita ? null : marcando ? (
            <ConfirmInline
              question="¿Sacarlo?"
              yesLabel="Sí"
              tono="normal"
              busy={enviando}
              onYes={() => void yaBoleteada()}
              onNo={() => setMarcando(false)}
            />
          ) : (
            // §9.78: como en Eventos, la fila lleva solo «Ya está
            // facturado»; emitir va arriba, sobre lo marcado.
            <button
              type="button"
              onClick={() => setMarcando(true)}
              className="whitespace-nowrap rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-xs font-semibold text-gray-600 hover:bg-gray-50"
            >
              Ya está facturado
            </button>
          )}
        </td>
      </tr>
      {r.revisar && (
        <tr className="bg-red-50">
          <td colSpan={9} className="px-3 pb-2 text-xs text-red-700">
            Se boleteó {clp(r.boleteado)} y en Aloha hoy figura pagado{" "}
            {clp(r.pagado)}: un pago se revirtió o se reembolsó después de
            boletear. Se arregla con una nota de crédito.
          </td>
        </tr>
      )}
    </>
  );
}

export default function CabanasPorBoletear({
  solicita,
  limite,
}: {
  readonly solicita: boolean;
  /** §9.74: dentro de la franja, la llegada más antigua primero; con
   *  número, solo esas. */
  readonly limite?: number | null;
}) {
  const q = useCabanasPorBoletear(true);
  const [buscar, setBuscar] = useState("");
  const queryClient = useQueryClient();
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  const [enTanda, setEnTanda] = useState<ReservaPorBoletear[] | null>(null);
  // §9.81: sin correo, el teléfono del huésped desde Aloha (solo de las que
  // están en la ventana y no traen correo).
  const sinCorreo = (enTanda ?? []).filter((r) => !r.correo);
  const contactos = useQueries({
    queries: sinCorreo.map((r) => ({
      queryKey: ["facturacion", "aloha", "contacto", r.reserva_id],
      queryFn: () => getContactoDeReserva(r.reserva_id),
      staleTime: 5 * 60_000,
      retry: false,
    })),
  });
  const telefonoDe = (id: string) =>
    contactos[sinCorreo.findIndex((r) => r.reserva_id === id)]?.data
      ?.telefono ?? null;
  if (q.isLoading)
    return (
      <p className="text-sm text-gray-500">Cargando las reservas de Aloha…</p>
    );
  if (q.isError)
    return (
      <p className="text-sm text-red-700">
        {humanizeApiError(
          q.error,
          "No se pudieron leer las reservas de Aloha.",
        )}
      </p>
    );
  const todas = (q.data?.reservas ?? []).filter((r) =>
    matchesSearch(buscar, r.codigo, cabanaDe(r), r.cabana, r.huesped, r.correo),
  );
  const reservas =
    limite === undefined
      ? todas
      : masAntiguosPrimero(todas, (r) => r.llegada).slice(
          0,
          limite ?? undefined,
        );
  if (limite === 0) return null;
  // §9.77: se marca lo que se puede boletear ahora (ni «Revisar» ni «En
  // camino»); la tanda lleva solo boletas.
  const marcables = reservas.filter(esMarcable);
  const marcar = (id: string, si: boolean) =>
    setMarcadas((m) => {
      const n = new Set(m);
      if (si) n.add(id);
      else n.delete(id);
      return n;
    });
  const elegidas = (q.data?.reservas ?? []).filter(
    (r) => esMarcable(r) && marcadas.has(r.reserva_id),
  );
  const alDia = () => {
    void queryClient.invalidateQueries({ queryKey: LLAVE_CABANAS });
    void queryClient.invalidateQueries({ queryKey: LLAVE_DEL_TURNO });
    void queryClient.invalidateQueries({ queryKey: LLAVE_SOLICITUDES });
    void queryClient.invalidateQueries({ queryKey: ["facturacion", "lista"] });
  };
  return (
    <div className="space-y-3">
      {enTanda && (
        <EmisionDeSeleccionadas
          filas={enTanda.map((r) => filaDe(r, telefonoDe(r.reserva_id)))}
          solicita={solicita}
          fuente="Aloha"
          emitirUna={emitirReserva}
          onCambio={alDia}
          onCerrar={() => {
            setEnTanda(null);
            setMarcadas(new Set());
          }}
        />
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
        accion={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEnTanda(elegidas)}
              disabled={elegidas.length === 0}
              title={
                elegidas.length === 0
                  ? "Marca las cabañas que vas a emitir"
                  : undefined
              }
              className="whitespace-nowrap rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {solicita ? "Solicitar" : "Emitir"} seleccionadas
              {elegidas.length > 0 ? ` (${elegidas.length})` : ""}
            </button>
          </div>
        }
        vacio={
          (q.data?.reservas ?? []).length === 0
            ? "No hay cabañas por boletear. Aparecen solas cuando el huésped hace check-in en Aloha (o al día siguiente de su llegada, si no lo hizo)."
            : reservas.length === 0
              ? `Ninguna cabaña por boletear coincide con «${buscar.trim()}».`
              : null
        }
      >
        <table className={`${CLASE_TABLA} min-w-full`}>
          <thead>
            <tr className="text-left">
              <th className="w-9 px-3">
                <input
                  type="checkbox"
                  aria-label="Marcar todas"
                  checked={
                    marcables.length > 0 &&
                    marcables.every((r) => marcadas.has(r.reserva_id))
                  }
                  onChange={(ev) =>
                    setMarcadas((m) => {
                      const n = new Set(m);
                      for (const r of marcables)
                        if (ev.target.checked) n.add(r.reserva_id);
                        else n.delete(r.reserva_id);
                      return n;
                    })
                  }
                />
              </th>
              <th className="px-3">Reserva</th>
              <th className="px-3">Cabaña</th>
              <th className="px-3">Huésped</th>
              <th className="px-3">Estadía</th>
              <th className="px-3 text-right">Pagado</th>
              <th className="px-3 text-right">Boleteado</th>
              <th className="px-3 text-right">Por boletear</th>
              <th className="px-3" />
            </tr>
          </thead>
          <tbody>
            {reservas.map((r) => (
              <Fila
                key={r.reserva_id}
                r={r}
                solicita={solicita}
                marcada={marcadas.has(r.reserva_id)}
                onMarcar={
                  esMarcable(r) ? (si) => marcar(r.reserva_id, si) : undefined
                }
              />
            ))}
          </tbody>
        </table>
      </CajaDePendientes>
    </div>
  );
}
