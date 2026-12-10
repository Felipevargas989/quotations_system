import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import ConfirmInline from "../../components/ConfirmInline";
import SelectWithSearch from "../../components/selects/SelectWithSearch";
import { toast } from "../../components/toast/Toast";
import { MEDIOS_DE_PAGO, type MedioDePago } from "../../constants/facturacion";
import {
  boletearReserva,
  marcarYaBoleteada,
  type ReservaPorBoletear,
} from "../../services/aloha.service";
import type { Receptor } from "../../services/facturas.service";
import CamposDelReceptor from "../postventa/facturacion/CamposDelReceptor";
import { RECEPTOR_VACIO } from "../postventa/facturacion/datosDeLaFactura";
import { humanizeApiError } from "../../utils/apiErrors";
import { diasDesde, masAntiguosPrimero } from "./antiguedad";
import ChipDeDias from "./ChipDeDias";
import { LLAVE_CABANAS, useCabanasPorBoletear } from "./cabanas";
import { LLAVE_DEL_TURNO, LLAVE_SOLICITUDES, clp } from "./solicitudes";
import CajaDePendientes, { CLASE_TABLA } from "./CajaDePendientes";
import EmisionEnTanda from "./EmisionEnTanda";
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

function Fila({
  r,
  solicita,
  marcada = false,
  onMarcar,
  abierta = false,
  onAbrir,
}: {
  readonly r: ReservaPorBoletear;
  readonly solicita: boolean;
  /** §9.77: la casilla de la tanda (sin ella, la fila no se marca). */
  readonly marcada?: boolean;
  readonly onMarcar?: (si: boolean) => void;
  /** §9.78: el panel de la factura lo abre el botón de arriba. */
  readonly abierta?: boolean;
  readonly onAbrir?: (si: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const setAbierta = (si: boolean) => onAbrir?.(si);
  const [medio, setMedio] = useState<MedioDePago | "">("");
  const [correo, setCorreo] = useState(r.correo ?? "");
  const [enviando, setEnviando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  // §9.78: el panel de la fila se abre desde «Emitir factura» de arriba.
  const [tipo, setTipo] = useState<"boleta" | "factura">("factura");
  const [marcando, setMarcando] = useState(false);
  const [receptor, setReceptor] = useState<Receptor>(RECEPTOR_VACIO);
  const accion = `${solicita ? "Solicitar" : "Emitir"} ${tipo}`;
  const faltaReceptor =
    tipo === "factura" &&
    (!receptor.rut.trim() || !receptor.razon_social.trim());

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
      setAbierta(false);
      alDia();
    } catch (e) {
      toast.error(humanizeApiError(e, "No se pudo marcar la reserva."));
    } finally {
      setEnviando(false);
    }
  };

  const boletear = async () => {
    if (!medio) return;
    setEnviando(true);
    try {
      const res = await boletearReserva(r.reserva_id, {
        correo,
        medio_de_pago: medio,
        tipo,
        ...(tipo === "factura" ? { receptor } : {}),
      });
      if (res.aviso) toast.warn(res.aviso, { sticky: true });
      toast.success(
        solicita
          ? `Solicitud enviada: ${cabanaDe(r)} por ${clp(r.por_boletear)}`
          : `${tipo === "factura" ? "Factura emitida" : "Boleta emitida"}: ${cabanaDe(r)} por ${clp(r.por_boletear)}`,
      );
      setAbierta(false);
      setConfirmando(false);
      alDia();
    } catch (e) {
      toast.error(humanizeApiError(e, `No se pudo emitir la ${tipo}.`));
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
              question={`¿${cabanaDe(r)} ya se facturó fuera de Eventia? Sale de la lista sin emitir nada.`}
              yesLabel="Ya está facturado"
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
      {abierta && !r.revisar && !r.en_camino && (
        <tr className={fondo}>
          <td colSpan={9} className="px-3 pb-3">
            <div className="flex flex-wrap items-end gap-3 rounded-lg border border-gray-200 bg-white p-3">
              <div role="group" aria-label="Documento">
                <span className="text-xs text-gray-500">Documento</span>
                <div className="mt-1 flex overflow-hidden rounded-lg border border-gray-300">
                  {(["boleta", "factura"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={tipo === t}
                      onClick={() => {
                        setTipo(t);
                        setConfirmando(false);
                      }}
                      className={`px-3 py-1.5 text-sm ${
                        tipo === t
                          ? "bg-blue-600 font-semibold text-white"
                          : "bg-white text-gray-700 hover:bg-gray-50"
                      }`}
                    >
                      {t === "boleta" ? "Boleta" : "Factura"}
                    </button>
                  ))}
                </div>
              </div>
              <div role="group" aria-label="Medio de pago" className="w-56">
                <span className="text-xs text-gray-500">Medio de pago</span>
                <SelectWithSearch
                  options={MEDIOS_DE_PAGO.map((m) => ({
                    value: m.value,
                    label: m.label,
                  }))}
                  value={medio}
                  onChange={(v) => setMedio((v ?? "") as MedioDePago | "")}
                  placeholder="Elegir el medio de pago"
                  tamano="sm"
                  sinLimpiar
                  mostrarConteo={false}
                />
              </div>
              <label className="block w-72">
                <span className="text-xs text-gray-500">
                  Correo para enviarle la {tipo}
                </span>
                <input
                  type="email"
                  value={correo}
                  placeholder="huesped@correo.cl"
                  onChange={(e) => setCorreo(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
                />
              </label>
              {confirmando ? (
                <ConfirmInline
                  question={`¿${accion} de ${cabanaDe(r)} por ${clp(r.por_boletear)}?`}
                  yesLabel={accion}
                  tono="normal"
                  busy={enviando}
                  onYes={() => void boletear()}
                  onNo={() => setConfirmando(false)}
                />
              ) : (
                <button
                  type="button"
                  disabled={!medio || !correo.trim() || faltaReceptor}
                  onClick={() => setConfirmando(true)}
                  className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {accion} por {clp(r.por_boletear)}
                </button>
              )}
              {tipo === "factura" && (
                <div className="w-full border-t border-gray-100 pt-3">
                  <p className="mb-2 text-xs text-gray-500">
                    Aloha no tiene los datos de facturación: escribe el RUT y se
                    llena el resto.
                  </p>
                  <CamposDelReceptor
                    receptor={receptor}
                    onChange={(campo, valor) =>
                      setReceptor((x) => ({ ...x, [campo]: valor }))
                    }
                    onLlenar={(datos) =>
                      setReceptor((x) => ({ ...x, ...datos }))
                    }
                  />
                </div>
              )}
            </div>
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
  const [conPanel, setConPanel] = useState<string | null>(null);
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
        <EmisionEnTanda
          reservas={enTanda}
          solicita={solicita}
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
              onClick={() => setConPanel(elegidas[0]?.reserva_id ?? null)}
              disabled={elegidas.length !== 1}
              title={
                elegidas.length !== 1
                  ? "La factura va de a una: marca una sola cabaña"
                  : undefined
              }
              className="whitespace-nowrap rounded-lg border border-blue-600 bg-white px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-50"
            >
              {solicita ? "Solicitar factura" : "Emitir factura"}
            </button>
            <button
              type="button"
              onClick={() => setEnTanda(elegidas)}
              disabled={elegidas.length === 0}
              title={
                elegidas.length === 0
                  ? "Marca las cabañas para boletearlas juntas"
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
                abierta={conPanel === r.reserva_id}
                onAbrir={(si) => setConPanel(si ? r.reserva_id : null)}
              />
            ))}
          </tbody>
        </table>
      </CajaDePendientes>
    </div>
  );
}
