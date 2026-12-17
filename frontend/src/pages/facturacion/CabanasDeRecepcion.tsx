import { useMemo, useState, type ReactNode } from "react";
import { CalendarDays, KeyRound, ReceiptText } from "lucide-react";
import { nombreDelMedio } from "../../constants/facturacion";
import type { CobroDeCabana } from "../../services/cobros.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { useCabanasPorBoletear } from "./cabanas";
import CabanasPorBoletear from "./CabanasPorBoletear";
import { useCobros } from "./cobros";
import { estadoDelDocumento, nombreDelDte } from "./documentoDelPago";
import { clp, horaDe } from "./solicitudes";
import { FilaDeRecepcion, TablaDeRecepcion } from "./TablaDeRecepcion";
import VentanaDelPago from "./VentanaDelPago";

// «CABAÑAS» PARA RECEPCIÓN, EN TRES BLOQUES (doc 26 §7.1; Felipe,
// 16-12-2026: *"debería tener en cabañas como check-in hoy, próximo
// check-in… y dejar una parte como los pendientes"*): lo que se cobra hoy,
// lo pagado que falta pedir con boleta o factura, y lo que viene. Los demás
// cargos siguen con `CobrosDeCabanas` y la franja «Por boletear».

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
  children,
}: {
  readonly tono: keyof typeof TONOS;
  readonly icono: ReactNode;
  readonly titulo: string;
  readonly cuenta: string;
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
      </header>
      {children}
    </section>
  );
}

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

const chip = (clase: string, texto: string) => (
  <span
    className={`inline-block max-w-full truncate rounded-full px-2.5 py-1 align-top text-xs font-semibold ${clase}`}
  >
    {texto}
  </span>
);
const VERDE = "bg-emerald-100 text-emerald-800";
const VIOLETA = "bg-violet-100 text-violet-800";
const AZUL = "bg-blue-100 text-blue-800";
const BOTON =
  "whitespace-nowrap rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700";

/** Doc 26 §7.2: en qué va la cabaña: el cobro, su documento, o nada más. */
const accionDe = (c: CobroDeCabana) => {
  if (faltaPagar(c)) return { boton: true, ver: "Registrar pago" };
  const doc = estadoDelDocumento(c);
  if (doc === "por_pedir") return { boton: true, ver: "Solicitar boleta" };
  const cual = nombreDelDte(c.documento?.tipo);
  return {
    boton: false,
    ver:
      doc === "solicitada"
        ? chip(AZUL, `${cual} solicitada`)
        : doc === "emitida"
          ? chip(VERDE, `${cual} emitida`)
          : c.estado === "canal"
            ? chip(VIOLETA, `Cobra ${c.canal_nombre}`)
            : chip(VERDE, "Pagada"),
  };
};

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

export default function CabanasDeRecepcion() {
  const q = useCobros();
  const pendientes = useCabanasPorBoletear(true);
  const [abierta, setAbierta] = useState<string | null>(null);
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
  const arriba = useMemo(
    () =>
      new Set(
        (q.data?.reservas ?? [])
          .filter((c) => estadoDelDocumento(c) !== null)
          .map((c) => c.reserva_id),
      ),
    [q.data],
  );
  const deAbajo = (pendientes.data?.reservas ?? []).filter(
    (r) => r.revisar || !arriba.has(r.reserva_id),
  );
  const porSolicitar = deAbajo.filter(
    (r) => !r.revisar && !r.en_camino && (r.por_boletear > 0 || r.pide_monto),
  ).length;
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
  return (
    <div className="space-y-4">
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
        >
          {conLista(
            "Hoy no llegan cabañas ni quedan cobros pendientes.",
            reservas,
            <TablaDeRecepcion titulo="Check-in hoy">
              {reservas.map((c) => (
                <FilaDeRecepcion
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
                  accion={
                    <button
                      type="button"
                      onClick={() => setAbierta(c.reserva_id)}
                      className={
                        accionDe(c).boton
                          ? BOTON
                          : "max-w-full hover:opacity-80"
                      }
                    >
                      {accionDe(c).ver}
                    </button>
                  }
                />
              ))}
            </TablaDeRecepcion>,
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
            : porSolicitar > 0
              ? `${porSolicitar} por solicitar`
              : hay
                ? "Todo solicitado"
                : "Al día"
        }
      >
        {pendientes.data && !hay ? (
          <Vacio>
            Nada por solicitar. Las pagadas aparecen solas cuando Aloha marca el
            check-in.
          </Vacio>
        ) : (
          <div className="p-3">
            <CabanasPorBoletear solicita fuera={arriba} />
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
            <TablaDeRecepcion titulo="Próximos check-in">
              {proximas.map((c) => (
                <FilaDeRecepcion
                  key={c.reserva_id}
                  reserva={c}
                  monto={montoDe(c)}
                  detalle={detalleDe(c)}
                  accion={
                    faltaPagar(c)
                      ? chip("bg-amber-100 text-amber-800", "Falta pago")
                      : c.estado === "canal"
                        ? chip(VIOLETA, `Cobra ${c.canal_nombre}`)
                        : chip(VERDE, "Pagada")
                  }
                />
              ))}
            </TablaDeRecepcion>,
          )}
        </Bloque>
      )}

      {cobro && q.data && (
        <VentanaDelPago
          key={cobro.reserva_id}
          cobro={cobro}
          canales={q.data.canales}
          cajaAbierta={q.data.caja_abierta}
          solicita
          onCerrar={() => setAbierta(null)}
        />
      )}
    </div>
  );
}
