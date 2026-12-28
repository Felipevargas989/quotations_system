import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Upload } from "lucide-react";
import PageSkeleton from "../../components/PageSkeleton";
import SelectorDeFiltro from "../../components/selects/SelectorDeFiltro";
import { toast } from "../../components/toast/Toast";
import {
  cargarLibros,
  getPanelDeContabilidad,
  type Grupo,
  type PanelDeContabilidad,
} from "../../services/contabilidad.service";
import { humanizeApiError } from "../../utils/apiErrors";
import GraficoDeCaja from "./GraficoDeCaja";
import TablaPorMes, { type FilaDeTabla } from "./TablaPorMes";
import { enMillones, estadoDelMes, rotuloDeMes, suma } from "./mesesYMontos";

// CONTABILIDAD Y CAJA (doc 29, 28-12-2026; maqueta v4). Una sola línea de
// tiempo: lo real, el mes en curso y el forecast, uno al lado del otro. El
// resultado va sin IVA; la caja, con IVA; el balance, hasta hoy y con el
// resultado del año dentro del patrimonio.

const PESTANAS = [
  { id: "resultado", nombre: "Resultado" },
  { id: "caja", nombre: "Caja" },
  { id: "balance", nombre: "Balance" },
] as const;
type Pestana = (typeof PESTANAS)[number]["id"];

const COLOR = {
  resultado: { cabecera: "bg-blue-900", total: "bg-blue-50" },
  caja: { cabecera: "bg-green-800", total: "bg-green-50" },
  balance: { cabecera: "bg-teal-800", total: "bg-teal-50" },
};
const EXPLICA: Record<Pestana, string> = {
  resultado:
    "Lo vendido y lo gastado, sin IVA. El forecast usa solo lo cerrado. Abre un grupo para ver sus cuentas, y una cuenta para ver sus nombres.",
  caja: "La plata del banco, con IVA. Cada evento se cobra 30 días después de hacerse, descontando lo ya abonado.",
  balance:
    "Lo que hay y lo que se debe al cierre de cada mes. El resultado del año va dentro del patrimonio.",
};

const deGrupos = (grupos: readonly Grupo[]): FilaDeTabla[] =>
  grupos.map((g) =>
    g.esTotal
      ? { tipo: "total", nombre: g.nombre, valores: g.valores, fuerte: true }
      : { tipo: "grupo", grupo: g },
  );

const filasDe = (p: PanelDeContabilidad, pestana: Pestana): FilaDeTabla[] => {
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
  valor,
  detalle,
  borde,
}: {
  readonly titulo: string;
  readonly valor: number;
  readonly detalle: string;
  readonly borde: string;
}) {
  return (
    <div
      className={`rounded-xl border-t-4 bg-white px-4 py-3 shadow-sm ${borde}`}
    >
      <p className="text-sm text-slate-700">{titulo}</p>
      <p
        className={`whitespace-nowrap text-2xl font-bold ${valor < 0 ? "text-red-700" : "text-slate-900"}`}
      >
        {enMillones(valor)}
      </p>
      <p className="text-xs text-slate-600">{detalle}</p>
    </div>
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
            : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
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
  const ultimo = meses[meses.length - 1];
  const anio = (mesEnCurso ?? ultimo).slice(0, 4);
  // Parte en la segunda mitad del año: lo que se está viviendo y lo que viene.
  const [desde, setDesde] = useState(
    meses.includes(`${anio}-07`) ? `${anio}-07` : meses[0],
  );
  const [hasta, setHasta] = useState(ultimo);
  const [pestana, setPestana] = useState<Pestana>("resultado");

  const elegidos = useMemo(
    () => meses.flatMap((m, i) => (m >= desde && m <= hasta ? [i] : [])),
    [meses, desde, hasta],
  );
  const hastaHoy = balance.totalActivo.length;
  const delBalance = elegidos.filter((i) => i < hastaHoy);
  const recorta = (v: readonly number[]) => elegidos.map((i) => v[i]);
  const de = (clave: string) =>
    suma(recorta(resultado.find((g) => g.clave === clave)?.valores ?? []));

  const lineas = caja.grupos.flatMap((g) => g.filas);
  const entro = meses.map((_, i) =>
    suma(lineas.map((l) => Math.max(l.valores[i], 0))),
  );
  const salio = meses.map((_, i) =>
    suma(lineas.map((l) => Math.min(l.valores[i], 0))),
  );
  const bajo = elegidos.reduce((a, b) =>
    caja.saldo[b] < caja.saldo[a] ? b : a,
  );

  const futuros = meses.filter(
    (m) => estadoDelMes(m, mesEnCurso) === "forecast",
  );
  const rangos = [
    { nombre: "Todo", a: meses[0], b: ultimo },
    ...(meses.includes(`${anio}-01`) && meses.includes(`${anio}-12`)
      ? [{ nombre: `Solo ${anio}`, a: `${anio}-01`, b: `${anio}-12` }]
      : []),
    ...(futuros.length
      ? [{ nombre: "Solo forecast", a: futuros[0], b: ultimo }]
      : []),
  ];
  const opciones = meses.map((m) => ({ valor: m, nombre: rotuloDeMes(m) }));

  const descuadre = balance.totalActivo.findIndex(
    (x, i) =>
      Math.abs(x - balance.totalPasivo[i] - balance.totalPatrimonio[i]) > 2,
  );
  // Una cuenta con el signo al revés tiene algo mal anotado o sin cerrar.
  const alReves = [...balance.activo, ...balance.pasivo]
    .flatMap((g) => g.filas)
    .filter((f) => f.valores[hastaHoy - 1] < 0)
    .map((f) => f.nombre);

  const filas = filasDe(panel, pestana);
  const conSaldos: FilaDeTabla[] =
    pestana === "caja"
      ? [
          {
            tipo: "total",
            nombre: "Saldo al partir el mes",
            valores: caja.inicial,
          },
          ...filas,
          {
            tipo: "total",
            nombre: "Lo que quedó del mes",
            valores: caja.flujo,
          },
          {
            tipo: "total",
            nombre: "Saldo en el banco a fin de mes",
            valores: caja.saldo,
            fuerte: true,
          },
        ]
      : filas;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <SelectorDeFiltro
          titulo="Desde"
          opciones={opciones.filter((o) => o.valor <= hasta)}
          valor={desde}
          sinFiltrar={desde}
          onElegir={setDesde}
        />
        <SelectorDeFiltro
          titulo="Hasta"
          opciones={opciones.filter((o) => o.valor >= desde)}
          valor={hasta}
          sinFiltrar={hasta}
          onElegir={setHasta}
        />
        {rangos.map((r) => (
          <button
            key={r.nombre}
            type="button"
            aria-pressed={desde === r.a && hasta === r.b}
            onClick={() => {
              setDesde(r.a);
              setHasta(r.b);
            }}
            className={`whitespace-nowrap rounded-lg border px-3 py-2 text-sm font-medium ${
              desde === r.a && hasta === r.b
                ? "border-blue-600 bg-blue-600 text-white"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {r.nombre}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <Tarjeta
          titulo="Ventas"
          valor={de("ingresos")}
          detalle="Sin IVA"
          borde="border-green-600"
        />
        <Tarjeta
          titulo="EBITDA"
          valor={de("ebitda")}
          detalle="Lo que deja operar"
          borde="border-blue-600"
        />
        <Tarjeta
          titulo="Resultado final"
          valor={de("final")}
          detalle="Con inversión y subsidios"
          borde="border-violet-600"
        />
        <Tarjeta
          titulo="Entró a la caja"
          valor={suma(recorta(entro))}
          detalle="Con IVA"
          borde="border-green-600"
        />
        <Tarjeta
          titulo="Salió de la caja"
          valor={suma(recorta(salio))}
          detalle="Con IVA"
          borde="border-orange-600"
        />
        <Tarjeta
          titulo="Saldo más bajo"
          valor={caja.saldo[bajo]}
          detalle={`A fines de ${rotuloDeMes(meses[bajo])}`}
          borde="border-amber-500"
        />
      </div>

      <section className="rounded-xl bg-white p-4 shadow-sm">
        <h2 className="mb-2 text-lg font-semibold text-slate-900">
          Cómo se ha movido la caja
        </h2>
        <GraficoDeCaja
          meses={elegidos.map((i) => meses[i])}
          mesEnCurso={mesEnCurso}
          entro={recorta(entro)}
          salio={recorta(salio)}
          saldo={recorta(caja.saldo)}
        />
      </section>

      <section className="rounded-xl bg-white p-4 shadow-sm">
        <div
          role="tablist"
          className="mb-2 flex gap-6 border-b border-slate-200"
        >
          {PESTANAS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={pestana === p.id}
              onClick={() => setPestana(p.id)}
              className={`-mb-px border-b-2 pb-2 text-base font-semibold ${
                pestana === p.id
                  ? "border-blue-600 text-slate-900"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              {p.nombre}
            </button>
          ))}
        </div>
        <p className="mb-3 text-sm text-slate-600">{EXPLICA[pestana]}</p>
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
        {pestana === "balance" && !delBalance.length ? (
          <p className="py-6 text-sm text-slate-600">
            El balance no se proyecta. Elige un mes hasta{" "}
            {rotuloDeMes(meses[hastaHoy - 1])}.
          </p>
        ) : (
          <TablaPorMes
            key={pestana}
            tipo={pestana}
            filas={conSaldos}
            indices={pestana === "balance" ? delBalance : elegidos}
            meses={meses}
            mesEnCurso={mesEnCurso}
            conTotal={pestana !== "balance"}
            color={COLOR[pestana]}
            nombreDeLaTabla={
              PESTANAS.find((p) => p.id === pestana)?.nombre ?? ""
            }
          />
        )}
        {carga && (
          <p className="mt-3 text-xs text-slate-600">
            Libros de {carga.origen === "clay" ? "Clay" : "Eventia"} al{" "}
            {new Date(carga.hechaEn).toLocaleString("es-CL", {
              dateStyle: "short",
              timeStyle: "short",
              timeZone: "America/Santiago",
            })}
            : {carga.asientos.toLocaleString("es-CL")} asientos.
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
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">
          Contabilidad y caja
        </h1>
        {hay && <BotonDeCarga />}
      </div>
      {isError && (
        <div className="rounded-xl bg-white p-6 text-slate-700 shadow-sm">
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
        <div className="rounded-xl bg-white p-6 text-slate-700 shadow-sm">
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
