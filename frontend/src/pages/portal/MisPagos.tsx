import { useState } from "react";
import { ChevronDown } from "lucide-react";
import {
  verMisPagos,
  type LineaDePago,
  type PagosDeLaPersona,
  type Transferencia,
} from "../../services/turnos.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { formatFechaEvento } from "../../utils/dates";

// MIS PAGOS (doc 10 §27.1). Se abre con los 4 últimos números del RUT. La
// clave vive solo mientras se escribe: no se guarda en el teléfono.

const pesos = (n: number) => `$${n.toLocaleString("es-CL")}`;
const corta = (dia: string) =>
  formatFechaEvento(dia, "diaMes").replace(".", "");
const diaCorto = (dia: string) => {
  const semana = formatFechaEvento(dia, "diaYMes").split(" ")[0];
  return `${semana.charAt(0).toUpperCase()}${semana.slice(1)} ${corta(dia)}`;
};
const diasTrabajados = (n: number) =>
  n === 1 ? "1 día trabajado" : `${String(n)} días trabajados`;
/** Las transferencias que se ven de entrada; el resto, con «Ver». */
const DE_ENTRADA = 6;

function detalle(l: LineaDePago) {
  if (l.jornada === null)
    return l.propina > 0 ? `Propina ${pesos(l.propina)}` : null;
  if (l.propina <= 0) return null;
  return l.jornada > 0
    ? `${pesos(l.jornada)} + propina ${pesos(l.propina)}`
    : "Propina";
}

function Linea({ l }: { readonly l: LineaDePago }) {
  const abajo = detalle(l);
  return (
    <li className="flex items-start justify-between gap-3 px-4 py-3">
      <div className="min-w-0">
        <p className="text-base font-semibold text-gray-900">
          {diaCorto(l.dia)}
        </p>
        <p className="text-sm text-gray-600">{l.cargo}</p>
        {abajo && <p className="text-sm tabular-nums text-gray-600">{abajo}</p>}
      </div>
      <div className="shrink-0 whitespace-nowrap text-right">
        <p className="text-base font-bold tabular-nums text-gray-900">
          {l.total === null ? (
            <span className="text-sm font-medium text-gray-500">
              Por definir
            </span>
          ) : (
            pesos(l.total)
          )}
        </p>
      </div>
    </li>
  );
}

const LISTA = "divide-y divide-gray-100";

/** Un abono del banco: fecha y total a la vista, y adentro los días que suma. */
function Abono({
  x,
  abierto,
}: {
  readonly x: Transferencia;
  readonly abierto: boolean;
}) {
  const [ver, setVer] = useState(abierto);
  return (
    <li className="overflow-hidden rounded-2xl bg-white shadow-sm">
      <button
        type="button"
        aria-expanded={ver}
        onClick={() => setVer(!ver)}
        className="flex w-full items-center justify-between gap-3 bg-emerald-50 px-4 py-3 text-left text-emerald-950"
      >
        <span className="min-w-0">
          <span className="block text-base font-bold">
            {x.pagado_el ? `Pagado el ${corta(x.pagado_el)}` : "Pagado"}
          </span>
          <span className="block text-sm">{diasTrabajados(x.dias)}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span className="whitespace-nowrap text-lg font-bold tabular-nums">
            {pesos(x.total)}
          </span>
          <ChevronDown
            aria-hidden
            className={`h-5 w-5 ${ver ? "rotate-180" : ""}`}
          />
        </span>
      </button>
      {ver && (
        <ul className={LISTA}>
          {x.lineas.map((l, i) => (
            <Linea key={`${l.dia}-${String(i)}`} l={l} />
          ))}
        </ul>
      )}
    </li>
  );
}

function Pagado({ lista }: { readonly lista: readonly Transferencia[] }) {
  const [todas, setTodas] = useState(false);
  if (lista.length === 0) return null;
  const visibles = todas ? lista : lista.slice(0, DE_ENTRADA);
  return (
    <section>
      <h2 className="text-base font-bold text-gray-900">Pagado</h2>
      <p className="text-sm text-gray-600">
        Cada cuadro es una transferencia a tu cuenta
      </p>
      <ul className="mt-2 space-y-3">
        {visibles.map((x, i) => (
          <Abono
            key={`${x.pagado_el ?? ""}-${String(i)}`}
            x={x}
            abierto={i === 0}
          />
        ))}
      </ul>
      {visibles.length < lista.length && (
        <button
          type="button"
          onClick={() => setTodas(true)}
          className="mt-1 min-h-[44px] w-full text-sm font-semibold text-gray-700 underline"
        >
          Ver {lista.length - visibles.length} más
        </button>
      )}
    </section>
  );
}

function Clave({
  codigo,
  color,
  onAbrir,
}: {
  readonly codigo: string;
  readonly color: string;
  readonly onAbrir: (p: PagosDeLaPersona) => void;
}) {
  const [clave, setClave] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const abrir = async () => {
    setAviso(null);
    setOcupado(true);
    try {
      onAbrir(await verMisPagos(codigo, clave));
    } catch (e) {
      const texto = humanizeApiError(e, "No se pudo abrir. Intenta de nuevo.");
      // El límite por conexión del motor habla en inglés.
      setAviso(
        texto.startsWith("ThrottlerException")
          ? "Vas muy rápido. Espera un minuto e intenta de nuevo."
          : texto,
      );
      setClave("");
      setOcupado(false);
    }
  };

  return (
    <form
      className="rounded-2xl bg-white p-5 shadow-sm"
      autoComplete="off"
      onSubmit={(e) => {
        e.preventDefault();
        if (clave.length === 4 && !ocupado) void abrir();
      }}
    >
      <label
        htmlFor="clave-de-pagos"
        className="block text-base font-bold text-gray-900"
      >
        Los 4 últimos números de tu RUT, antes del guion
      </label>
      <p id="ejemplo-de-clave" className="mt-1 text-sm text-gray-600">
        Si tu RUT fuera 12.34<b>5.678</b>-9, escribe <b>5678</b>.
      </p>
      <input
        id="clave-de-pagos"
        aria-describedby="ejemplo-de-clave"
        value={clave}
        onChange={(e) => {
          setAviso(null);
          setClave(e.target.value.replace(/\D/g, "").slice(0, 4));
        }}
        inputMode="numeric"
        autoComplete="off"
        placeholder="0000"
        className="mt-4 min-h-[56px] w-full select-text rounded-xl border border-gray-300 text-center text-2xl font-bold tracking-[0.5em] tabular-nums text-gray-900 placeholder:text-gray-300"
      />
      {aviso && (
        <p role="alert" className="mt-2 text-sm font-medium text-red-700">
          {aviso}
        </p>
      )}
      <button
        type="submit"
        disabled={clave.length !== 4 || ocupado}
        className="mt-3 min-h-[50px] w-full rounded-xl text-base font-bold text-white disabled:opacity-40"
        style={{ backgroundColor: color }}
      >
        {ocupado ? "Abriendo…" : "Ver mis pagos"}
      </button>
    </form>
  );
}

export default function MisPagos({
  codigo,
  color,
  tieneRut,
  contacto,
  pagos,
  onAbrir,
}: {
  readonly codigo: string;
  readonly color: string;
  readonly tieneRut: boolean;
  readonly contacto: React.ReactNode;
  readonly pagos: PagosDeLaPersona | null;
  readonly onAbrir: (p: PagosDeLaPersona) => void;
}) {
  if (!tieneRut)
    return (
      <div className="rounded-2xl bg-white p-5 text-center shadow-sm">
        <p className="text-base font-bold text-gray-900">
          Falta tu RUT en tu ficha
        </p>
        <p className="mb-4 mt-1 text-sm text-gray-600">
          Pídele al equipo que lo complete para ver tus pagos acá.
        </p>
        {contacto}
      </div>
    );
  if (!pagos) return <Clave codigo={codigo} color={color} onAbrir={onAbrir} />;

  const vacio = pagos.por_pagar.length + pagos.transferencias.length === 0;
  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-amber-300 bg-amber-100 p-5 text-amber-950">
        <p className="text-sm font-semibold">Pendiente de pago</p>
        <p className="text-3xl font-bold tabular-nums">{pesos(pagos.saldo)}</p>
        <p className="mt-0.5 text-sm">
          {pagos.dias === 0
            ? "Nada pendiente por ahora"
            : diasTrabajados(pagos.dias)}
        </p>
      </div>
      {vacio && (
        <p className="text-center text-sm text-gray-600">
          Cuando trabajes tu primer turno, lo verás acá.
        </p>
      )}
      {pagos.por_pagar.length > 0 && (
        <section>
          <h2 className="text-base font-bold text-gray-900">
            Pendiente de pago
          </h2>
          <ul className={`mt-2 rounded-2xl bg-white shadow-sm ${LISTA}`}>
            {pagos.por_pagar.map((l, i) => (
              <Linea key={`${l.dia}-${String(i)}`} l={l} />
            ))}
          </ul>
        </section>
      )}
      <Pagado lista={pagos.transferencias} />
    </div>
  );
}
