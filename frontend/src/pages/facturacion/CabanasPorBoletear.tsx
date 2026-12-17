import { useEffect, useState } from "react";
import NumberInput from "../../components/inputs/NumberInput";
import { useQueries, useQueryClient } from "@tanstack/react-query";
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
import { masAntiguosPrimero } from "./antiguedad";
import { diaMes } from "./rotuloDeCabana";
import { LLAVE_CABANAS, useCabanasPorBoletear } from "./cabanas";
import { LLAVE_COBROS } from "./cobros";
import { LLAVE_NOTAS_DE_VENTA } from "./llaveDeLasNotasDeVenta";
import { LLAVE_DEL_TURNO, LLAVE_SOLICITUDES, clp } from "./solicitudes";
import CajaDePendientes from "./CajaDePendientes";
import {
  BotonNoEmitir,
  CELDA,
  CLASE_TABLA_DE_PENDIENTES,
  CabeceraDePendientes,
  CeldaDeTotal,
  DosLineas,
  FilaDeLaPregunta,
  PreguntaDeNoEmitir,
} from "./TablaDePendientes";
import { FilaDeRecepcion, TablaDeRecepcion } from "./TablaDeRecepcion";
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
// La reserva en dólares (doc 26 §4.3; Felipe, 14-12-2026) muestra lo pagado
// en su moneda y pide los pesos del voucher al emitir o al sacarla.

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

/**
 * §9.82: el estado de la reserva en la columna «Estado», en una palabra:
 * «Revisar» y «En camino» mandan sobre el check-in.
 */
function ChipDeLaReserva({ r }: { readonly r: ReservaPorBoletear }) {
  const chip = r.revisar
    ? {
        texto: "Revisar",
        clase: "bg-red-100 text-red-800",
        detalle: "Se boleteó más de lo que hoy figura pagado.",
      }
    : r.en_camino
      ? {
          texto: "En camino",
          clase: "bg-blue-100 text-blue-800",
          detalle: "Tiene una solicitud de recepción esperando.",
        }
      : r.motivo
        ? CHIP_DEL_MOTIVO[r.motivo]
        : null;
  if (!chip) return null;
  return (
    <span
      title={chip.detalle}
      className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${chip.clase}`}
    >
      {chip.texto}
    </span>
  );
}

/** §9.77: lo que entra a la tanda. */
const esMarcable = (r: ReservaPorBoletear) =>
  !r.revisar && !r.en_camino && (r.por_boletear > 0 || !!r.pide_monto);

/** «US$126,36», lo pagado en la moneda de la reserva; nulo en pesos. */
const enSuMoneda = (r: ReservaPorBoletear) =>
  r.moneda && r.moneda !== "CLP"
    ? `${r.moneda === "USD" ? "US$" : `${r.moneda} `}${(r.pagado_en_moneda ?? 0).toLocaleString("es-CL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : null;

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
  pideMonto: r.pide_monto ? enSuMoneda(r) : null,
  inicial: {
    tipo: "boleta",
    // Doc 26 §7: el que anotó recepción al registrar el pago.
    medio: r.medio_cobrado ?? "",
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
    ...(d.monto ? { monto: d.monto } : {}),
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
  telefono = null,
}: {
  readonly r: ReservaPorBoletear;
  /** §9.82: sin correo, el teléfono de Aloha en la línea chica. */
  readonly telefono?: string | null;
  readonly solicita: boolean;
  /** §9.77: la casilla de la tanda (sin ella, la fila no se marca). */
  readonly marcada?: boolean;
  readonly onMarcar?: (si: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [enviando, setEnviando] = useState(false);
  const [marcando, setMarcando] = useState(false);
  const [pesos, setPesos] = useState<number | undefined>();
  const suMoneda = enSuMoneda(r);

  const alDia = () => {
    void queryClient.invalidateQueries({ queryKey: LLAVE_CABANAS });
    void queryClient.invalidateQueries({ queryKey: LLAVE_DEL_TURNO });
    void queryClient.invalidateQueries({ queryKey: LLAVE_SOLICITUDES });
    void queryClient.invalidateQueries({
      queryKey: ["facturacion", "lista"],
    });
    void queryClient.invalidateQueries({ queryKey: LLAVE_NOTAS_DE_VENTA });
  };

  const yaBoleteada = async () => {
    if (r.pide_monto && !pesos) {
      toast.error("Falta el monto del documento, en pesos.");
      return;
    }
    setEnviando(true);
    try {
      await (r.pide_monto
        ? marcarYaBoleteada(r.reserva_id, pesos)
        : marcarYaBoleteada(r.reserva_id));
      toast.success(
        `${cabanaDe(r)} quedó como nota de venta: se ve abajo, en «Emitidos»`,
      );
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
        <td className={`${CELDA} pl-3`}>
          {onMarcar && (
            <input
              type="checkbox"
              aria-label={`Marcar ${cabanaDe(r)}`}
              checked={marcada}
              onChange={(ev) => onMarcar(ev.target.checked)}
            />
          )}
        </td>
        <td className={`${CELDA} whitespace-nowrap`}>
          <DosLineas
            arriba={`${diaMes(r.llegada)} al ${diaMes(r.salida)}`}
            abajo={
              r.noches != null
                ? `${r.noches} ${r.noches === 1 ? "noche" : "noches"}`
                : null
            }
          />
        </td>
        <td className={CELDA}>
          <DosLineas
            arriba={r.codigo ?? "—"}
            claseArriba="font-medium text-gray-900"
            abajo={[cabanaDe(r), r.numero ? r.cabana : null]
              .filter(Boolean)
              .join(" · ")}
            tituloAbajo={r.cabana ?? undefined}
          />
        </td>
        <td className={CELDA}>
          <DosLineas
            arriba={r.huesped ?? "—"}
            tituloArriba={r.huesped ?? undefined}
            abajo={r.correo ?? (telefono ? `Tel. ${telefono}` : "Sin correo")}
            tituloAbajo={r.correo ?? undefined}
          />
        </td>
        <td className={CELDA}>
          <ChipDeLaReserva r={r} />
        </td>
        <CeldaDeTotal
          monto={suMoneda ?? clp(r.por_boletear)}
          detalle={
            suMoneda
              ? r.boleteado > 0
                ? `boleteado ${clp(r.boleteado)}`
                : "pide los pesos al emitir"
              : `pagado ${clp(r.pagado)} · boleteado ${clp(r.boleteado)}`
          }
        />
        <td className={`${CELDA} pr-3 text-right`}>
          {!solicita && !r.revisar && !r.en_camino && (
            // §9.82: el mismo botón de las tres pestañas.
            <BotonNoEmitir
              disabled={marcando}
              onClick={() => setMarcando(true)}
            />
          )}
        </td>
      </tr>
      {marcando && (
        <FilaDeLaPregunta>
          {/* En Cabañas solo «Ya está facturado» tiene dónde guardarse
              (boleteado_fuera de la reserva); los otros dos esperan. */}
          {r.pide_monto && (
            <label className="mb-2 flex items-center justify-end gap-2 text-xs text-gray-700">
              Monto del documento, en pesos
              <span className="w-32">
                <NumberInput
                  value={pesos}
                  min={1}
                  currency
                  placeholder="$"
                  onChange={(v) => setPesos(v ? Math.round(v) : undefined)}
                  className="!py-1 text-right text-sm"
                />
              </span>
            </label>
          )}
          <PreguntaDeNoEmitir
            motivos={["Ya está facturado"]}
            ocupado={enviando}
            onSi={() => void yaBoleteada()}
            onNo={() => setMarcando(false)}
          />
        </FilaDeLaPregunta>
      )}
      <AvisoDeRevisar r={r} columnas={7} />
    </>
  );
}

/** Boleteada de más: por qué está en rojo y cómo se arregla. */
function AvisoDeRevisar({
  r,
  columnas,
}: {
  readonly r: ReservaPorBoletear;
  readonly columnas: number;
}) {
  if (!r.revisar) return null;
  return (
    <tr className="bg-red-50">
      <td colSpan={columnas} className="px-4 pb-2 text-xs text-red-700">
        Se boleteó {clp(r.boleteado)} y hoy figura pagado{" "}
        {enSuMoneda(r) ?? clp(r.pagado)}: un pago se revirtió, se reembolsó o se
        quitó después de boletear. Se arregla con una nota de crédito.
      </td>
    </tr>
  );
}

/**
 * La fila de recepción (doc 26 §7.1): las mismas columnas de «Check-in hoy» y
 * «Próximos check-in», con un botón, «Solicitar»; pedida, dice «Solicitada».
 */
function FilaPorSolicitar({
  r,
  marcada,
  onMarcar,
  onSolicitar,
  telefono,
}: {
  readonly r: ReservaPorBoletear;
  readonly marcada: boolean;
  readonly onMarcar?: (si: boolean) => void;
  readonly onSolicitar: () => void;
  readonly telefono: string | null;
}) {
  const suMoneda = enSuMoneda(r);
  // Ya pedida y sin nada más por pedir: se muestra lo que se pidió.
  const pedida = r.en_camino && r.por_boletear === 0 && !r.pide_monto;
  const detalle = r.pide_monto
    ? "pide los pesos"
    : pedida
      ? "pedido"
      : r.boleteado > 0
        ? `ya pedido ${clp(r.boleteado)}`
        : "pagado";
  return (
    <>
      <FilaDeRecepcion
        fondo={
          marcada
            ? "bg-blue-50"
            : r.revisar
              ? "bg-red-50"
              : r.atrasada
                ? "bg-amber-50"
                : "bg-white"
        }
        casilla={
          onMarcar && (
            <input
              type="checkbox"
              aria-label={`Marcar ${cabanaDe(r)}`}
              checked={marcada}
              onChange={(ev) => onMarcar(ev.target.checked)}
            />
          )
        }
        reserva={r}
        correo={r.correo ?? (telefono ? `Tel. ${telefono}` : "Sin correo")}
        bajoElCanal={
          r.motivo === "sin_check_in" ? (
            <span
              title={CHIP_DEL_MOTIVO.sin_check_in.detalle}
              className="text-orange-700"
            >
              Sin check-in
            </span>
          ) : r.motivo ? (
            <span className="text-emerald-700">Check-in</span>
          ) : null
        }
        monto={
          pedida
            ? clp(r.boleteado)
            : r.pide_monto && suMoneda
              ? suMoneda
              : clp(r.por_boletear)
        }
        detalle={detalle}
        accion={
          r.revisar ? (
            <ChipDeLaReserva r={r} />
          ) : r.en_camino ? (
            <span className="inline-block whitespace-nowrap rounded-full bg-blue-100 px-2.5 py-1 text-xs font-semibold text-blue-800">
              Solicitada
            </span>
          ) : (
            <button
              type="button"
              onClick={onSolicitar}
              className="whitespace-nowrap rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Solicitar
            </button>
          )
        }
      />
      <AvisoDeRevisar r={r} columnas={6} />
    </>
  );
}

export default function CabanasPorBoletear({
  solicita,
  limite,
  fuera,
  marcar: devuelta = null,
}: {
  readonly solicita: boolean;
  /** §9.84: la reserva que volvió de una nota de venta con «✓ Emitir»:
   *  llega marcada, lista para «Emitir seleccionadas». */
  readonly marcar?: string | null;
  /** §9.74: dentro de la franja, la llegada más antigua primero; con
   *  número, solo esas. */
  readonly limite?: number | null;
  /** Doc 26 §7.2: las que recepción ya ve en «Check-in hoy». */
  readonly fuera?: ReadonlySet<string>;
}) {
  const q = useCabanasPorBoletear(true);
  const [buscar, setBuscar] = useState("");
  const queryClient = useQueryClient();
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (devuelta) setMarcadas((m) => new Set(m).add(devuelta));
  }, [devuelta]);
  const [enTanda, setEnTanda] = useState<ReservaPorBoletear[] | null>(null);
  // §9.81: sin correo, el teléfono del huésped desde Aloha. §9.82: también
  // en la lista, en la línea chica del huésped (solo de las que no traen
  // correo; se lee en el momento y no se guarda).
  const deLaLista = (q.data?.reservas ?? []).filter(
    (r) => r.revisar || !fuera?.has(r.reserva_id),
  );
  const sinCorreo = deLaLista.filter((r) => !r.correo);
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
  const todas = deLaLista.filter((r) =>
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
  const elegidas = deLaLista.filter(
    (r) => esMarcable(r) && marcadas.has(r.reserva_id),
  );
  const alDia = () => {
    void queryClient.invalidateQueries({ queryKey: LLAVE_CABANAS });
    void queryClient.invalidateQueries({ queryKey: LLAVE_DEL_TURNO });
    void queryClient.invalidateQueries({ queryKey: LLAVE_SOLICITUDES });
    void queryClient.invalidateQueries({ queryKey: ["facturacion", "lista"] });
    void queryClient.invalidateQueries({ queryKey: LLAVE_COBROS });
    void queryClient.invalidateQueries({ queryKey: ["caja"] });
  };
  const marcarTodas = (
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
  );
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
        aviso={
          solicita && marcables.length > 1 ? (
            <label className="flex items-center gap-1.5 whitespace-nowrap text-sm text-gray-700">
              {marcarTodas} Todas
            </label>
          ) : null
        }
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
          deLaLista.length === 0
            ? "No hay cabañas por boletear. Aparecen solas cuando el huésped hace check-in en Aloha (o al día siguiente de su llegada, si no lo hizo)."
            : reservas.length === 0
              ? `Ninguna cabaña por boletear coincide con «${buscar.trim()}».`
              : null
        }
      >
        {solicita ? (
          <TablaDeRecepcion titulo="Pendientes de boleta o factura">
            {reservas.map((r) => (
              <FilaPorSolicitar
                key={r.reserva_id}
                r={r}
                telefono={telefonoDe(r.reserva_id)}
                marcada={marcadas.has(r.reserva_id)}
                onMarcar={
                  esMarcable(r) ? (si) => marcar(r.reserva_id, si) : undefined
                }
                onSolicitar={() => setEnTanda([r])}
              />
            ))}
          </TablaDeRecepcion>
        ) : (
          <table className={CLASE_TABLA_DE_PENDIENTES}>
            <CabeceraDePendientes casilla={marcarTodas} />
            <tbody>
              {reservas.map((r) => (
                <Fila
                  key={r.reserva_id}
                  r={r}
                  telefono={telefonoDe(r.reserva_id)}
                  solicita={solicita}
                  marcada={marcadas.has(r.reserva_id)}
                  onMarcar={
                    esMarcable(r) ? (si) => marcar(r.reserva_id, si) : undefined
                  }
                />
              ))}
            </tbody>
          </table>
        )}
      </CajaDePendientes>
    </div>
  );
}
