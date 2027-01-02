import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Upload } from "lucide-react";
import PageSkeleton from "../../components/PageSkeleton";
import { toast } from "../../components/toast/Toast";
import {
  cargarLibros,
  getPanelDeContabilidad,
  type Grupo,
  type PanelDeContabilidad,
} from "../../services/contabilidad.service";
import { humanizeApiError } from "../../utils/apiErrors";
import BalanceDe8Columnas from "./BalanceDe8Columnas";
import CierreContable from "./CierreContable";
import GraficoDeCaja from "./GraficoDeCaja";
import LibroDiario from "./LibroDiario";
import LibroMayor from "./LibroMayor";
import { VerAsiento } from "./PiezasDeLibro";
import PlanDeCuentas from "./PlanDeCuentas";
import PorCobrarYPorPagar, { type ListaAbierta } from "./PorCobrarYPorPagar";
import SelectorDePeriodo from "./SelectorDePeriodo";
import TablaPorMes, { type FilaDeTabla } from "./TablaPorMes";
import { enMillones, rotuloDeMes, suma } from "./mesesYMontos";
import {
  alrededorDe,
  armarColumnas,
  lugaresDe,
  type Periodo,
  type VerPor,
} from "./periodos";

// CONTABILIDAD Y CAJA (doc 29, 28-12-2026; maqueta v4). Una sola línea de
// tiempo: lo real, el mes en curso y el forecast, uno al lado del otro. El
// resultado va sin IVA; la caja, con IVA; el balance, hasta hoy y con el
// resultado del año dentro del patrimonio.

const PESTANAS = [
  { id: "resultado", nombre: "Resultado" },
  { id: "caja", nombre: "Flujo de caja" },
  { id: "balance", nombre: "Balance" },
  { id: "balance8", nombre: "Balance 8 Columnas" },
  { id: "mayor", nombre: "Libro Mayor" },
  { id: "diario", nombre: "Libro Diario" },
  { id: "cierre", nombre: "Cierre / Apertura" },
  { id: "plan", nombre: "Plan de Cuentas" },
] as const;
type Pestana = (typeof PESTANAS)[number]["id"];
/** Las que van en columnas, un mes al lado del otro. */
type PorMes = "resultado" | "caja" | "balance";
const vaPorMes = (p: Pestana): p is PorMes =>
  ["resultado", "caja", "balance"].includes(p);

/** Desde aquí se avisa que los libros están atrasados. */
const DIAS_DE_LIBROS = 7;
const fechaYHora = (iso: string) =>
  new Date(iso).toLocaleString("es-CL", {
    dateStyle: "short",
    timeStyle: "short",
    hourCycle: "h23",
    timeZone: "America/Santiago",
  });
const diasDesde = (iso: string) =>
  Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);

const EXPLICA: Record<Pestana, string> = {
  resultado:
    "Lo vendido y lo gastado, sin IVA. El forecast usa solo lo cerrado. El hospedaje se reparte por cabaña según las reservas de Aloha, y el staff, según el cargo de cada persona.",
  caja: "La plata del banco, con IVA. Cada evento se cobra 30 días después de hacerse, descontando lo ya abonado.",
  balance:
    "Lo que hay y lo que se debe al cierre de cada mes. El resultado del año va dentro del patrimonio.",
  balance8:
    "Lo que se movió en cada cuenta en el período elegido arriba. Toca una cuenta para ir a su Libro Mayor.",
  mayor:
    "Los movimientos de una cuenta en el período elegido arriba. Toca el número para abrir el asiento. Un saldo en menos es lo que se debe o lo vendido.",
  diario:
    "Todos los asientos del período elegido arriba. Toca una cuenta para ir a su Libro Mayor.",
  cierre:
    "En un mes cerrado nadie agrega, cambia ni borra asientos, tampoco la carga de Clay. Los eventos sin facturar de un mes que pasó siguen en él hasta que lo cierras. Se puede abrir y cerrar las veces que quieras.",
  plan: "Todas las cuentas, con sus cuatro niveles. En azul, las que tienen movimientos: toca una para ir a su Libro Mayor.",
};

const deGrupos = (grupos: readonly Grupo[]): FilaDeTabla[] =>
  grupos.map((g) =>
    g.esTotal
      ? { tipo: "total", nombre: g.nombre, valores: g.valores, fuerte: true }
      : { tipo: "grupo", grupo: g },
  );

const filasDe = (p: PanelDeContabilidad, pestana: PorMes): FilaDeTabla[] => {
  if (pestana === "resultado") return deGrupos(p.resultado);
  if (pestana === "caja") return deGrupos(p.caja.grupos);
  const b = p.balance;
  return [
    { tipo: "titulo", nombre: "Activo" },
    ...deGrupos(b.activo),
    {
      tipo: "total",
      nombre: "Total activo",
      valores: b.totalActivo,
      fuerte: true,
    },
    { tipo: "titulo", nombre: "Pasivo" },
    ...deGrupos(b.pasivo),
    {
      tipo: "total",
      nombre: "Total pasivo",
      valores: b.totalPasivo,
      fuerte: true,
    },
    { tipo: "titulo", nombre: "Patrimonio" },
    ...deGrupos(b.patrimonio),
    {
      tipo: "total",
      nombre: "Total patrimonio",
      valores: b.totalPatrimonio,
      fuerte: true,
    },
    {
      tipo: "total",
      nombre: "Pasivo + patrimonio",
      valores: b.totalPasivo.map((x, i) => x + b.totalPatrimonio[i]),
    },
  ];
};

function Tarjeta({
  titulo,
  nota,
  valor,
  detalle,
  color,
  abierta,
  onAbrir,
}: {
  readonly titulo: string;
  /** Qué trae la cifra, en gris al lado del título. */
  readonly nota?: string;
  readonly valor: number;
  readonly detalle: string;
  /** El color de la cifra; en contra, siempre rojo. */
  readonly color: string;
  /** Con lista propia, la tarjeta es un botón que la abre. */
  readonly abierta?: boolean;
  readonly onAbrir?: () => void;
}) {
  const contenido = (
    <>
      <p className="text-sm text-gray-700">
        {titulo}
        {nota && <span className="text-xs text-gray-500"> {nota}</span>}
      </p>
      <p
        className={`whitespace-nowrap text-2xl font-bold ${valor < 0 ? "text-red-600" : color}`}
      >
        {enMillones(valor)}
      </p>
      <p className="text-xs text-gray-600">
        {/* Si no cabe en un renglón, se corta en el punto y no en la cifra. */}
        {detalle
          .split(" · ")
          .map((parte) => parte.replace(/ /g, "\u00a0"))
          .join(" · ")}
      </p>
    </>
  );
  if (!onAbrir)
    return <div className="rounded-lg bg-white p-4 shadow">{contenido}</div>;
  return (
    <button
      type="button"
      aria-expanded={abierta}
      onClick={onAbrir}
      className={`flex flex-col items-start rounded-lg bg-white p-4 text-left shadow hover:bg-gray-50 ${abierta ? "ring-2 ring-blue-500" : ""}`}
    >
      {contenido}
    </button>
  );
}

function BotonDeCarga({ principal }: { readonly principal?: boolean }) {
  const cliente = useQueryClient();
  const entrada = useRef<HTMLInputElement>(null);
  const carga = useMutation({
    mutationFn: cargarLibros,
    onSuccess: ({ asientos }) => {
      toast.success(
        `Libros cargados: ${asientos.toLocaleString("es-CL")} asientos.`,
      );
      cliente.invalidateQueries({ queryKey: ["contabilidad"] });
    },
    onError: (e) =>
      toast.error(humanizeApiError(e, "No se pudieron cargar los libros.")),
  });
  return (
    <>
      <input
        ref={entrada}
        type="file"
        accept=".json,application/json"
        aria-label="Archivo de los libros"
        className="hidden"
        onChange={(e) => {
          const archivo = e.target.files?.[0];
          e.target.value = "";
          if (archivo) carga.mutate(archivo);
        }}
      />
      <button
        type="button"
        disabled={carga.isPending}
        onClick={() => entrada.current?.click()}
        className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium disabled:opacity-60 ${
          principal
            ? "bg-blue-600 text-white hover:bg-blue-700"
            : "border border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
        }`}
      >
        <Upload size={16} />
        {carga.isPending ? "Cargando…" : "Cargar libros"}
      </button>
    </>
  );
}

function Contenido({ panel }: { readonly panel: PanelDeContabilidad }) {
  const { meses, mesEnCurso, caja, balance, resultado, carga } = panel;
  const { forecastEn, cuentas, porCerrar } = panel;
  const hoy = mesEnCurso ?? meses[meses.length - 1];
  const [periodo, setPeriodo] = useState<Periodo>(() => alrededorDe(hoy));
  const [verPor, setVerPor] = useState<VerPor>("mes");
  const [pestana, setPestana] = useState<Pestana>("resultado");
  // Los libros: la cuenta del Mayor y el asiento abierto.
  const [cuenta, setCuenta] = useState("");
  const [asiento, setAsiento] = useState<string | null>(null);
  const irAlMayor = (codigo: string) => {
    setCuenta(codigo);
    setAsiento(null);
    setPestana("mayor");
  };
  const [lista, setLista] = useState<ListaAbierta>(null);
  const alternar = (cual: ListaAbierta) =>
    setLista((ya) => (ya === cual ? null : cual));

  const elegidos = useMemo(() => lugaresDe(meses, periodo), [meses, periodo]);
  const hastaHoy = balance.totalActivo.length;
  const delBalance = elegidos.filter((i) => i < hastaHoy);
  const recorta = (v: readonly number[]) => elegidos.map((i) => v[i]);
  const columnasDe = (lugares: readonly number[]) =>
    armarColumnas(lugares, meses, mesEnCurso, verPor, porCerrar);
  const de = (clave: string) =>
    resultado.find((g) => g.clave === clave)?.valores ?? meses.map(() => 0);

  const lineas = caja.grupos.flatMap((g) => g.filas);
  const entro = meses.map((_, i) =>
    suma(lineas.map((l) => Math.max(l.valores[i], 0))),
  );
  const salio = meses.map((_, i) =>
    suma(lineas.map((l) => Math.min(l.valores[i], 0))),
  );
  // El más bajo de lo que viene; lo pasado, solo si es lo único elegido.
  const porVenir = elegidos.filter(
    (i) => !mesEnCurso || meses[i] >= mesEnCurso,
  );
  const bajo = (porVenir.length ? porVenir : elegidos).reduce((a, b) =>
    caja.saldo[b] < caja.saldo[a] ? b : a,
  );

  // Cuánto de la cifra es definitivo y cuánto se puede mover: lo del primer
  // mes por cerrar en adelante o, si no hay, lo del mes en curso.
  const abierto = porCerrar[0] ?? mesEnCurso;
  const movibles = elegidos.filter((i) => !abierto || meses[i] >= abierto);
  const reales = elegidos.filter((i) => !movibles.includes(i));
  const reparte = (v: readonly number[]) => {
    if (!movibles.length) return "Todo real";
    if (!reales.length && meses[elegidos[0]] === porCerrar[0])
      return porVenir.length ? "Por cerrar y forecast" : "Por cerrar";
    if (!reales.length)
      return meses[elegidos[0]] === mesEnCurso
        ? "Mes en curso y forecast"
        : "Todo forecast";
    const de = (lugares: number[]) =>
      enMillones(suma(lugares.map((i) => v[i])));
    return `Real ${de(reales)} · Desde ${rotuloDeMes(meses[movibles[0]]).slice(0, 3).toLowerCase()} ${de(movibles)}`;
  };

  const descuadre = balance.totalActivo.findIndex(
    (x, i) =>
      Math.abs(x - balance.totalPasivo[i] - balance.totalPatrimonio[i]) > 2,
  );
  // Una cuenta con el signo al revés tiene algo mal anotado o sin cerrar.
  const alReves = [...balance.activo, ...balance.pasivo]
    .flatMap((g) => g.filas)
    .filter((f) => f.valores[hastaHoy - 1] < 0)
    .map((f) => f.nombre);

  const unidad = verPor === "anio" ? "año" : verPor;
  const filas = vaPorMes(pestana) ? filasDe(panel, pestana) : [];
  const conSaldos: FilaDeTabla[] =
    pestana === "caja"
      ? [
          {
            tipo: "total",
            nombre: `Saldo al partir el ${unidad}`,
            valores: caja.inicial,
            medida: "abre",
          },
          ...filas,
          {
            tipo: "total",
            nombre: `Lo que quedó del ${unidad}`,
            valores: caja.flujo,
          },
          {
            tipo: "total",
            nombre: `Saldo en el banco a fin de ${unidad}`,
            valores: caja.saldo,
            medida: "cierra",
            fuerte: true,
          },
        ]
      : filas;

  return (
    <>
      <SelectorDePeriodo
        meses={meses}
        hoy={hoy}
        periodo={periodo}
        onPeriodo={setPeriodo}
        verPor={verPor}
        onVerPor={setVerPor}
      />

      <div
        className={`grid grid-cols-2 gap-3 ${cuentas ? "lg:grid-cols-4" : "lg:grid-cols-3 xl:grid-cols-6"}`}
      >
        <Tarjeta
          titulo="Ventas"
          nota="sin IVA"
          valor={suma(recorta(de("ingresos")))}
          detalle={reparte(de("ingresos"))}
          color="text-green-600"
        />
        <Tarjeta
          titulo="EBITDA"
          nota="lo que deja operar"
          valor={suma(recorta(de("ebitda")))}
          detalle={reparte(de("ebitda"))}
          color="text-blue-600"
        />
        <Tarjeta
          titulo="Resultado final"
          nota="con inversión"
          valor={suma(recorta(de("final")))}
          detalle={reparte(de("final"))}
          color="text-purple-600"
        />
        <Tarjeta
          titulo="Entró a la caja"
          nota="con IVA"
          valor={suma(recorta(entro))}
          detalle={reparte(entro)}
          color="text-blue-600"
        />
        <Tarjeta
          titulo="Salió de la caja"
          nota="con IVA"
          valor={-suma(recorta(salio))}
          detalle={reparte(salio.map((x) => -x))}
          color="text-gray-700"
        />
        <Tarjeta
          titulo="Saldo más bajo"
          valor={caja.saldo[bajo]}
          detalle={`A fines de ${rotuloDeMes(meses[bajo])}`}
          color="text-indigo-600"
        />
        {cuentas && (
          <>
            <Tarjeta
              titulo="Por cobrar"
              valor={suma(cuentas.porCobrar.map((c) => c.monto))}
              detalle={`Hoy, ${cuentas.porCobrar.length} eventos hechos`}
              color="text-blue-600"
              abierta={lista === "cobrar"}
              onAbrir={() => alternar("cobrar")}
            />
            <Tarjeta
              titulo="Por pagar"
              valor={suma(cuentas.porPagar.map((c) => c.monto))}
              detalle={`Hoy, ${cuentas.porPagar.length} proveedores`}
              color="text-amber-600"
              abierta={lista === "pagar"}
              onAbrir={() => alternar("pagar")}
            />
          </>
        )}
      </div>

      {cuentas && lista && (
        <PorCobrarYPorPagar
          key={lista}
          lista={lista}
          cuentas={cuentas}
          mesesDePago={meses.filter((m) => !mesEnCurso || m >= mesEnCurso)}
          onCerrar={() => setLista(null)}
        />
      )}

      <section className="rounded-xl bg-white p-4 shadow-sm">
        <h2 className="mb-2 text-lg font-semibold text-gray-900">
          Cómo se ha movido la caja
        </h2>
        <GraficoDeCaja
          columnas={columnasDe(elegidos)}
          entro={entro}
          salio={salio}
          saldo={caja.saldo}
        />
      </section>

      <section className="rounded-xl bg-white p-4 shadow-sm">
        <div
          role="tablist"
          className="mb-2 flex gap-6 overflow-x-auto overflow-y-hidden border-b border-gray-200"
        >
          {PESTANAS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={pestana === p.id}
              onClick={() => setPestana(p.id)}
              className={`-mb-px whitespace-nowrap border-b-2 pb-2 text-base font-semibold ${
                pestana === p.id
                  ? "border-blue-600 text-gray-900"
                  : "border-transparent text-gray-600 hover:text-gray-900"
              }`}
            >
              {p.nombre}
            </button>
          ))}
        </div>
        <p className="mb-3 text-sm text-gray-600">{EXPLICA[pestana]}</p>
        {pestana === "balance" && (descuadre >= 0 || alReves.length > 0) && (
          <div className="mb-3 flex gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
            <div>
              {descuadre >= 0 && (
                <p>
                  El balance no cuadra en {rotuloDeMes(meses[descuadre])}:
                  vuelve a cargar los libros.
                </p>
              )}
              {alReves.length > 0 && (
                <p>Con el signo al revés, por revisar: {alReves.join(", ")}.</p>
              )}
            </div>
          </div>
        )}
        {pestana === "balance8" && (
          <BalanceDe8Columnas
            periodo={periodo}
            anio={Number(hoy.slice(0, 4))}
            onCuenta={irAlMayor}
          />
        )}
        {pestana === "mayor" && (
          <LibroMayor
            periodo={periodo}
            cuenta={cuenta}
            onCuenta={setCuenta}
            onAsiento={setAsiento}
          />
        )}
        {pestana === "diario" && (
          <LibroDiario
            periodo={periodo}
            onCuenta={irAlMayor}
            onAsiento={setAsiento}
          />
        )}
        {pestana === "cierre" && <CierreContable meses={meses} hoy={hoy} />}
        {pestana === "plan" && <PlanDeCuentas onCuenta={irAlMayor} />}
        {asiento && (
          <VerAsiento
            id={asiento}
            onCuenta={irAlMayor}
            onCerrar={() => setAsiento(null)}
          />
        )}
        {!vaPorMes(pestana) ? null : pestana === "balance" &&
          !delBalance.length ? (
          <p className="py-6 text-sm text-gray-600">
            El balance no se proyecta. Elige un período hasta{" "}
            {rotuloDeMes(meses[hastaHoy - 1])}.
          </p>
        ) : (
          <TablaPorMes
            key={pestana}
            tipo={pestana}
            filas={conSaldos}
            columnas={columnasDe(pestana === "balance" ? delBalance : elegidos)}
            meses={meses}
            conTotal={pestana !== "balance"}
            nombreDeLaTabla={
              PESTANAS.find((p) => p.id === pestana)?.nombre ?? ""
            }
          />
        )}
        {carga && (
          <p className="mt-3 text-xs text-gray-600">
            Libros de {carga.origen === "clay" ? "Clay" : "Eventia"} al{" "}
            {fechaYHora(carga.hechaEn)}:{" "}
            {carga.asientos.toLocaleString("es-CL")} asientos.
            {forecastEn && ` Forecast calculado el ${fechaYHora(forecastEn)}.`}
          </p>
        )}
        {carga && diasDesde(carga.hechaEn) > DIAS_DE_LIBROS && (
          <p className="mt-1 text-xs font-medium text-amber-700">
            Los libros tienen {diasDesde(carga.hechaEn)} días. Lo cobrado y lo
            pagado después no está en la caja: carga los libros de nuevo.
          </p>
        )}
      </section>
    </>
  );
}

export default function ContabilidadPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["contabilidad", "panel"],
    queryFn: getPanelDeContabilidad,
  });
  if (isLoading) return <PageSkeleton />;
  const hay = !!data?.meses.length;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-gray-900">Contabilidad</h1>
        {hay && <BotonDeCarga />}
      </div>
      {isError && (
        <div className="rounded-xl bg-white p-6 text-gray-700 shadow-sm">
          <p className="mb-3">No se pudo cargar la contabilidad.</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            Reintentar
          </button>
        </div>
      )}
      {data && !hay && (
        <div className="rounded-xl bg-white p-6 text-gray-700 shadow-sm">
          <p className="mb-3">
            Todavía no hay libros. Carga el archivo con las cuentas y los
            asientos para ver el resultado, la caja y el balance.
          </p>
          <BotonDeCarga principal />
        </div>
      )}
      {data && hay && <Contenido panel={data} />}
    </div>
  );
}
