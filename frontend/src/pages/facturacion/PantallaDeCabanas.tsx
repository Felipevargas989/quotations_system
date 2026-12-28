import { useMemo, useState, type ReactNode } from "react";
import { CalendarDays, KeyRound, ReceiptText } from "lucide-react";
import { nombreDelMedio } from "../../constants/facturacion";
import type { CobroDeCabana } from "../../services/cobros.service";
import type { Solicitud } from "../../services/solicitudes.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { useCabanasPorBoletear } from "./cabanas";
import CabanasPorBoletear from "./CabanasPorBoletear";
import ChipDeCabana from "./ChipDeCabana";
import { useCobros } from "./cobros";
import { estadoDelDocumento } from "./documentoDelPago";
import {
  AvisosDeLaCabana,
  BOTON_DE_FILA,
  BotonesDeEmitir,
  NoEmitirLaCabana,
  VentanaDeEmision,
} from "./EmisionDeCabanas";
import {
  delCobro,
  juntar,
  pedida,
  seEmite,
  type PendienteDeCabana,
} from "./pendientesDeCabana";
import PagosSinLeer from "./PagosSinLeer";
import QuienCobraCadaCanal from "./QuienCobraCadaCanal";
import { clp, horaDe } from "./solicitudes";
import { FilaDeCabana, TablaDeCabanas } from "./TablaDeCabanas";
import VentanaDelPago from "./VentanaDelPago";

// «CABAÑAS», LA MISMA PANTALLA PARA TODOS (doc 26 §7.1 y §7.4). Tres
// bloques (Felipe, 16-12-2026: *"check-in hoy, próximo check-in… y dejar
// una parte como los pendientes"*) y, desde el 17-12, los mismos para
// recepción y para quien emite (*"debería ver exactamente la misma ventana
// en cabañas"*): las mismas reservas con el mismo estado. Solo cambia el
// botón: recepción solicita y los demás emiten, también lo solicitado.

const TONOS = {
  verde: "bg-emerald-100 text-emerald-900",
  ambar: "bg-amber-100 text-amber-900",
  azul: "bg-blue-100 text-blue-900",
} as const;

function Bloque({
  tono,
  icono,
  titulo,
  cuenta,
  accion = null,
  children,
}: {
  readonly tono: keyof typeof TONOS;
  readonly icono: ReactNode;
  readonly titulo: string;
  readonly cuenta: string;
  readonly accion?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <section
      aria-label={titulo}
      className="overflow-hidden rounded-xl border border-gray-200 bg-white"
    >
      <header
        className={`flex items-center gap-2 px-4 py-2.5 text-sm ${TONOS[tono]}`}
      >
        {icono}
        <h2 className="truncate font-semibold">{titulo}</h2>
        <span className="ml-auto whitespace-nowrap">{cuenta}</span>
        {accion}
      </header>
      {children}
    </section>
  );
}

const SIN_SOLICITUDES: readonly Solicitud[] = [];

const Vacio = ({ children }: { readonly children: ReactNode }) => (
  <p className="px-4 py-4 text-sm text-gray-500">{children}</p>
);

const cabanas = (n: number) => `${n} ${n === 1 ? "cabaña" : "cabañas"}`;

/** «miércoles 16», del día de Chile que manda el motor. */
const diaLargo = (dia: string) =>
  new Date(`${dia}T12:00:00Z`)
    .toLocaleDateString("es-CL", {
      weekday: "long",
      day: "numeric",
      timeZone: "UTC",
    })
    .replace(",", "");

/** Un monto de la reserva: en otra moneda, en la suya. */
const enLaSuya = (c: CobroDeCabana, n: number) =>
  c.moneda === "CLP" ? clp(n) : `${c.moneda} ${n.toLocaleString("es-CL")}`;

const faltaPagar = (c: CobroDeCabana) =>
  c.estado === "pendiente" || c.estado === "parcial";

const montoDe = (c: CobroDeCabana) =>
  faltaPagar(c) && c.falta != null ? clp(c.falta) : enLaSuya(c, c.total);

const detalleDe = (c: CobroDeCabana) => {
  // Con un solo pago, con qué y a qué hora entró.
  if (c.estado === "pagada")
    return c.pagos.length === 1
      ? `${clp(c.registrado)} ${nombreDelMedio(c.pagos[0].medio)?.toLowerCase() ?? ""} · ${horaDe(c.pagos[0].registrado_en)}`
      : `en la caja ${clp(c.registrado)}`;
  if (!faltaPagar(c)) return c.aparte ? `compró aquí ${clp(c.aparte)}` : null;
  // En otra moneda lo registrado son pesos: no se suman.
  const pagado =
    c.pagado_antes + (c.falta == null ? 0 : c.registrado - (c.aparte ?? 0));
  return pagado > 0 ? `ya pagó ${enLaSuya(c, pagado)}` : null;
};

/** El estado de la que llega hoy (§7.4). */
const estadoDe = (c: CobroDeCabana) => {
  if (faltaPagar(c)) return <ChipDeCabana estado="falta_pago" />;
  const doc = estadoDelDocumento(c);
  if (doc === "por_pedir") return <ChipDeCabana estado="falta_boleta" />;
  if (doc) return <ChipDeCabana estado={doc} />;
  return c.estado === "canal" ? (
    <ChipDeCabana estado="canal" texto={`Cobra ${c.canal_nombre}`} />
  ) : (
    <ChipDeCabana estado="pagada" />
  );
};

/** El de la que viene: solo si ya está pagada. */
const estadoDelPago = (c: CobroDeCabana) =>
  faltaPagar(c) ? (
    <ChipDeCabana estado="falta_pago" />
  ) : c.estado === "canal" ? (
    <ChipDeCabana estado="canal" texto={`Cobra ${c.canal_nombre}`} />
  ) : (
    <ChipDeCabana estado="pagada" />
  );

/** Bajo la OTA: de otro día, si llegó, y lo que frena la boleta. */
function Llegada({
  c,
  hoy,
}: {
  readonly c: CobroDeCabana;
  readonly hoy: string;
}) {
  if (faltaPagar(c) && (c.llegada ?? hoy) < hoy)
    return <span className="font-semibold text-orange-700">Atrasada</span>;
  if (c.llego) return <span className="text-emerald-700">Check-in</span>;
  return faltaPagar(c) ? (
    <>Por llegar</>
  ) : (
    <span
      title="La boleta se pide cuando Aloha marca el check-in."
      className="text-amber-700"
    >
      Falta check-in
    </span>
  );
}

export default function PantallaDeCabanas({
  solicita,
  solicitudes = SIN_SOLICITUDES,
  puedeConfigurar = false,
  marcar = null,
  marcarSolicitud = null,
}: {
  /** Recepción solicita; los demás emiten. */
  readonly solicita: boolean;
  /** Las de recepción, si quien mira puede aprobarlas. */
  readonly solicitudes?: readonly Solicitud[];
  /** Quien revisa los cierres dice quién cobra cada canal. */
  readonly puedeConfigurar?: boolean;
  /** Doc 19 §9.84: lo que volvió de una nota de venta llega marcado. */
  readonly marcar?: string | null;
  readonly marcarSolicitud?: number | null;
}) {
  const q = useCobros();
  const pendientes = useCabanasPorBoletear(true);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [emitiendo, setEmitiendo] = useState<PendienteDeCabana | null>(null);
  const [preguntando, setPreguntando] = useState<string | null>(null);
  const [canales, setCanales] = useState(false);
  const hoy = q.data?.hoy ?? "";
  const todas = q.data?.reservas ?? [];
  // Las de hoy primero; después, las de otros días.
  const reservas = [
    ...todas.filter((r) => r.llegada === hoy),
    ...todas.filter((r) => r.llegada !== hoy),
  ];
  const deHoy = todas.filter((r) => r.llegada === hoy).length;
  const atrasadas = todas.filter(
    (r) => faltaPagar(r) && r.llegada !== hoy,
  ).length;
  const proximas = q.data?.proximas ?? [];
  const cobro = todas.find((r) => r.reserva_id === abierta);
  // §7.2: la que ya muestra su documento en «Check-in hoy» no se repite
  // abajo; la boleteada de más («Revisar») sí, porque explica por qué.
  // Tampoco la que aún debe: pedida abajo, saldría sin lo que falta cobrar.
  // Si debe algo y ya se pidió lo anterior, arriba se cobra y abajo se
  // emite: son dos cosas.
  const arriba = useMemo(
    () =>
      new Set(
        (q.data?.reservas ?? [])
          .filter((c) => {
            const doc = estadoDelDocumento(c);
            return doc !== null && !(faltaPagar(c) && doc === "solicitada");
          })
          .map((c) => c.reserva_id),
      ),
    [q.data],
  );
  const deAbajo = juntar(pendientes.data?.reservas ?? [], solicitudes).filter(
    ({ r, s }) =>
      r?.revisar || !arriba.has(r?.reserva_id ?? s?.aloha_reserva_id ?? ""),
  );
  const pedidas = deAbajo.filter(pedida).length;
  const hay = deAbajo.length > 0;

  const conLista = (vacio: string, filas: CobroDeCabana[], tabla: ReactNode) =>
    q.isError ? (
      <p className="px-4 py-4 text-sm text-red-700">
        {humanizeApiError(q.error, "No se pudieron leer las cabañas.")}
      </p>
    ) : !q.data ? (
      <Vacio>Cargando las cabañas…</Vacio>
    ) : filas.length === 0 ? (
      <Vacio>{vacio}</Vacio>
    ) : (
      <div className="overflow-x-auto">{tabla}</div>
    );

  // Sin Aloha no hay llegadas que mostrar: queda lo por solicitar.
  const conAloha = q.data?.usa_aloha !== false;
  // Quien emite y no usa Aloha no tiene nada que mirar acá.
  if (!conAloha && !solicita && !hay) return null;
  const sinLeer = q.data?.sin_leer ?? 0;
  return (
    <div className="space-y-4">
      {sinLeer > 0 && <PagosSinLeer cuantos={sinLeer} />}
      {conAloha && (
        <Bloque
          tono="verde"
          icono={<KeyRound size={16} aria-hidden />}
          titulo={hoy ? `Check-in hoy · ${diaLargo(hoy)}` : "Check-in hoy"}
          cuenta={
            q.data
              ? `${cabanas(deHoy)}${atrasadas > 0 ? ` · ${atrasadas} ${atrasadas === 1 ? "atrasada" : "atrasadas"}` : ""}`
              : ""
          }
          accion={
            puedeConfigurar &&
            q.data && (
              <button
                type="button"
                onClick={() => setCanales(true)}
                className="whitespace-nowrap rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-900 hover:bg-emerald-50"
              >
                Quién cobra cada canal
              </button>
            )
          }
        >
          {conLista(
            "Hoy no llegan cabañas ni quedan cobros pendientes.",
            reservas,
            <TablaDeCabanas titulo="Check-in hoy">
              {reservas.map((c) => {
                const p = delCobro(c, solicitudes);
                const ver = () => setAbierta(c.reserva_id);
                return [
                  <FilaDeCabana
                    key={c.reserva_id}
                    reserva={c}
                    fondo={
                      faltaPagar(c) && c.llegada !== hoy
                        ? "bg-orange-50"
                        : "bg-white"
                    }
                    bajoElCanal={<Llegada c={c} hoy={hoy} />}
                    monto={montoDe(c)}
                    detalle={detalleDe(c)}
                    estado={
                      // Abre la ventana: sus pagos, corregirlos, o lo que
                      // compró después.
                      <button
                        type="button"
                        onClick={ver}
                        className="max-w-full hover:opacity-80"
                      >
                        {estadoDe(c)}
                      </button>
                    }
                    accion={
                      faltaPagar(c) ? (
                        <button
                          type="button"
                          onClick={ver}
                          className={BOTON_DE_FILA}
                        >
                          Registrar pago
                        </button>
                      ) : seEmite(p) ? (
                        <BotonesDeEmitir
                          p={p}
                          solicita={solicita}
                          preguntando={preguntando === p.id}
                          // Recepción la pide en la ventana del pago (§7.2).
                          onEmitir={
                            solicita && !p.s ? ver : () => setEmitiendo(p)
                          }
                          onNoEmitir={() => setPreguntando(p.id)}
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={ver}
                          className="py-1 text-xs font-semibold text-blue-700 hover:underline"
                        >
                          Ver pago
                        </button>
                      )
                    }
                  />,
                  preguntando === p.id && (
                    <NoEmitirLaCabana
                      key={`${p.id}-no-emitir`}
                      p={p}
                      onListo={() => setPreguntando(null)}
                    />
                  ),
                  !faltaPagar(c) && (
                    <AvisosDeLaCabana
                      key={`${p.id}-avisos`}
                      p={p}
                      solicitudes={solicitudes}
                    />
                  ),
                ];
              })}
            </TablaDeCabanas>,
          )}
        </Bloque>
      )}

      <Bloque
        tono="ambar"
        icono={<ReceiptText size={16} aria-hidden />}
        titulo="Pendientes de boleta o factura"
        cuenta={
          !pendientes.data
            ? ""
            : hay
              ? `${deAbajo.length}${pedidas > 0 ? ` · ${pedidas} ${pedidas === 1 ? "solicitada" : "solicitadas"}` : ""}`
              : "Al día"
        }
      >
        {pendientes.data && !hay ? (
          <Vacio>
            Nada pendiente. Las pagadas aparecen solas cuando Aloha marca el
            check-in.
          </Vacio>
        ) : (
          <div className="p-3">
            <CabanasPorBoletear
              solicita={solicita}
              filas={deAbajo}
              solicitudes={solicitudes}
              marcar={marcar}
              marcarSolicitud={marcarSolicitud}
            />
          </div>
        )}
      </Bloque>

      {conAloha && (
        <Bloque
          tono="azul"
          icono={<CalendarDays size={16} aria-hidden />}
          titulo="Próximos check-in"
          cuenta={q.data ? `${cabanas(proximas.length)} en 14 días` : ""}
        >
          {conLista(
            "No llegan cabañas en los próximos 14 días.",
            proximas,
            <TablaDeCabanas titulo="Próximos check-in">
              {proximas.map((c) => (
                <FilaDeCabana
                  key={c.reserva_id}
                  reserva={c}
                  monto={montoDe(c)}
                  detalle={detalleDe(c)}
                  estado={estadoDelPago(c)}
                />
              ))}
            </TablaDeCabanas>,
          )}
        </Bloque>
      )}

      {cobro && q.data && (
        <VentanaDelPago
          key={cobro.reserva_id}
          cobro={cobro}
          canales={q.data.canales}
          cajaAbierta={q.data.caja_abierta}
          solicita={solicita}
          onCerrar={() => setAbierta(null)}
        />
      )}
      {emitiendo && (
        <VentanaDeEmision
          elegidas={[emitiendo]}
          solicita={solicita}
          onCerrar={() => setEmitiendo(null)}
        />
      )}
      {canales && q.data && (
        <QuienCobraCadaCanal
          canales={q.data.canales}
          onCerrar={() => setCanales(false)}
        />
      )}
    </div>
  );
}
