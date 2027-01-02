import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight } from "lucide-react";
import {
  getDetalleDeContabilidad,
  type Fila,
  type Grupo,
  type TipoDeDetalle,
} from "../../services/contabilidad.service";
import { miles, porGrupo, porNombre, type EstadoDelMes } from "./mesesYMontos";
import { valorDe, type Columna, type Medida } from "./periodos";

// LA TABLA DE CONTABILIDAD: un grupo se abre en sus líneas o cuentas, y una
// cuenta en sus nombres, sus cabañas o sus cargos (doc 29 §3.4). Todas las columnas tienen el mismo ancho en las tres pestañas,
// y la etiqueta del mes dice si es real, en curso o forecast.

export type FilaDeTabla =
  | { tipo: "grupo"; grupo: Grupo }
  | { tipo: "titulo"; nombre: string }
  | {
      tipo: "total";
      nombre: string;
      valores: number[];
      fuerte?: boolean;
      medida?: Medida;
    };

const ETIQUETA: Record<EstadoDelMes, string> = {
  real: "text-gray-500",
  "por cerrar": "rounded-full bg-amber-100 px-1.5 text-amber-800",
  "en curso": "rounded-full bg-blue-100 px-1.5 text-blue-800",
  forecast: "rounded-full bg-purple-100 px-1.5 text-purple-800",
};
const CELDA: Record<EstadoDelMes, string> = {
  real: "",
  "por cerrar": "",
  // La línea de hoy: a la izquierda lo cerrado, a la derecha lo que viene.
  "en curso": "border-l-2 border-l-blue-500",
  forecast: "bg-purple-50/50",
};
const NOMBRE: Record<EstadoDelMes, string> = {
  real: "Real",
  "por cerrar": "Por cerrar",
  "en curso": "En curso",
  forecast: "Forecast",
};
const TOTAL = "bg-blue-50";
const PRIMERA = "sticky left-0 z-10 text-left whitespace-nowrap pr-4";

type Comun = {
  readonly columnas: readonly Columna[];
  /** El balance es una foto: no se suma ni se promedia. */
  readonly conTotal: boolean;
};

function Celdas({
  valores,
  columnas,
  conTotal,
  medida = conTotal ? "suma" : "cierra",
  fondo = false,
}: Comun & {
  readonly valores: readonly number[];
  /** Un saldo no se suma: vale el de la apertura o el del cierre. */
  readonly medida?: Medida;
  readonly fondo?: boolean;
}) {
  const indices = columnas.flatMap((c) => c.indices);
  const total = valorDe(valores, indices, medida);
  const celda = (n: number) =>
    `px-2 py-1.5 text-right tabular-nums whitespace-nowrap ${n < 0 ? "text-red-600" : ""}`;
  return (
    <>
      {columnas.map((c) => {
        const valor = valorDe(valores, c.indices, medida);
        return (
          <td
            key={c.indices[0]}
            className={`${celda(valor)} ${fondo && c.estado === "forecast" ? "" : CELDA[c.estado]}`}
          >
            {miles(valor)}
          </td>
        );
      })}
      {conTotal && (
        <>
          <td className={`${celda(total)} border-l border-blue-200`}>
            {miles(total)}
          </td>
          <td className={celda(total)}>
            {medida === "suma"
              ? miles(total / Math.max(indices.length, 1))
              : ""}
          </td>
        </>
      )}
    </>
  );
}

type Boton = (clave: string, nombre: string, abierto: boolean) => ReactNode;

/** Cuánto entra cada nivel: la línea, su cuenta y lo de adentro. */
const SANGRIA = ["pl-3", "pl-7", "pl-12", "pl-[4.25rem]", "pl-24"];

function Nombres({
  tipo,
  fila,
  ruta,
  nivel,
  signo,
  meses,
  abiertos,
  boton,
  ...comun
}: Comun & {
  readonly tipo: TipoDeDetalle;
  readonly fila: Fila;
  readonly ruta: string;
  readonly nivel: number;
  readonly signo: 1 | -1;
  readonly meses: readonly string[];
  readonly abiertos: ReadonlySet<string>;
  readonly boton: Boton;
}) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["contabilidad", "detalle", tipo, fila.clave, fila.por],
    queryFn: () => getDetalleDeContabilidad(tipo, fila.clave, fila.por),
  });
  const ancho = comun.columnas.length + (comun.conTotal ? 3 : 1);
  const aviso = (texto: ReactNode) => (
    <tr>
      <td
        colSpan={ancho}
        className={`py-2 text-left text-gray-600 ${SANGRIA[nivel]}`}
      >
        {texto}
      </td>
    </tr>
  );
  if (!data)
    return aviso(
      isLoading
        ? "Cargando el detalle…"
        : isError && "No se pudo cargar el detalle. Cierra y abre la cuenta.",
    );
  const seVe = (n: { valores: number[] }) =>
    comun.columnas.some((c) =>
      c.indices.some((i) => Math.round(n.valores[i]) !== 0),
    );
  const nombres = (
    data.some((l) => l.dentro)
      ? porGrupo(data, meses)
      : porNombre(data, meses, { acumulado: tipo === "balance", signo }).map(
          (n) => ({ ...n, filas: [] }),
        )
  ).filter(seVe);
  if (!nombres.length) return aviso("Sin movimientos en estos meses.");
  const renglon = (
    clave: string,
    n: { nombre: string; valores: number[] },
    hondo: number,
    contenido: ReactNode = n.nombre,
  ) => (
    <tr key={clave} className="border-b border-gray-100 text-gray-600">
      <td
        className={`${PRIMERA} max-w-[20rem] truncate bg-white py-1 ${SANGRIA[hondo]}`}
        title={n.nombre}
      >
        {contenido}
      </td>
      <Celdas {...comun} valores={n.valores} />
    </tr>
  );
  return (
    <>
      {nombres.flatMap((n) => {
        const clave = `${ruta}/${n.nombre}`;
        const abierto = abiertos.has(clave);
        return [
          renglon(
            clave,
            n,
            nivel,
            n.filas.length ? boton(clave, n.nombre, abierto) : n.nombre,
          ),
          ...(abierto
            ? n.filas
                .filter(seVe)
                .map((h) => renglon(`${clave}/${h.nombre}`, h, nivel + 1))
            : []),
        ];
      })}
    </>
  );
}

export default function TablaPorMes({
  tipo,
  filas,
  nombreDeLaTabla,
  meses,
  ...comun
}: Comun & {
  /** Todos los del panel, en el orden de los valores. */
  readonly meses: readonly string[];
  readonly tipo: TipoDeDetalle;
  readonly filas: readonly FilaDeTabla[];
  readonly nombreDeLaTabla: string;
}) {
  const [abiertos, setAbiertos] = useState<ReadonlySet<string>>(new Set());
  const alternar = (clave: string) =>
    setAbiertos((antes) => {
      const nuevo = new Set(antes);
      if (!nuevo.delete(clave)) nuevo.add(clave);
      return nuevo;
    });
  const { columnas, conTotal } = comun;
  // En el balance, un pasivo o un patrimonio es haber menos debe.
  let signo: 1 | -1 = 1;

  const boton: Boton = (clave, nombre, abierto) => (
    <button
      type="button"
      onClick={() => alternar(clave)}
      aria-expanded={abierto}
      className="inline-flex items-center gap-1 hover:text-blue-700"
    >
      {abierto ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
      {nombre}
    </button>
  );
  // Lo que arma el motor (la apertura, el resultado) no es una cuenta: no
  // tiene nombres adentro.
  const seAbre = (f: Fila) =>
    !f.cerrada && (tipo !== "balance" || /^\d/.test(f.clave));

  // Una línea del negocio se abre en sus cuentas, y una cuenta en su detalle.
  const deFila = (
    f: Fila,
    padre: string,
    nivel: number,
    suSigno: 1 | -1,
  ): ReactNode[] => {
    const ruta = `${padre}/${f.clave}`;
    const abierto = abiertos.has(ruta);
    return [
      <tr key={ruta} className={f.filas || f.por ? "font-medium" : ""}>
        <td className={`${PRIMERA} bg-white py-1.5 ${SANGRIA[nivel]}`}>
          {seAbre(f) ? boton(ruta, f.nombre, abierto) : f.nombre}
          {f.nota && (
            <span className="ml-2 rounded-full bg-amber-100 px-1.5 text-[11px] font-medium text-amber-800">
              {f.nota}
            </span>
          )}
        </td>
        <Celdas {...comun} valores={f.valores} />
      </tr>,
      ...(!abierto
        ? []
        : f.filas
          ? f.filas.flatMap((h) => deFila(h, ruta, nivel + 1, suSigno))
          : [
              <Nombres
                key={`${ruta}-nombres`}
                {...comun}
                meses={meses}
                tipo={tipo}
                fila={f}
                ruta={ruta}
                nivel={nivel + 1}
                signo={suSigno}
                abiertos={abiertos}
                boton={boton}
              />,
            ]),
    ];
  };

  return (
    // Con muchos meses se desliza la tabla, no la página: `contain` evita que
    // su ancho estire el marco.
    <div className="overflow-x-auto [contain:inline-size]">
      <table
        aria-label={nombreDeLaTabla}
        className="w-full border-separate border-spacing-0 text-xs text-gray-800"
      >
        <thead className="bg-gray-50 text-gray-700">
          <tr>
            <th
              className={`${PRIMERA} border-b-2 border-gray-300 bg-gray-50 py-2 pl-3`}
            >
              Pesos
            </th>
            {columnas.map((c) => (
              <th
                key={c.indices[0]}
                className={`whitespace-nowrap border-b-2 border-gray-300 px-2 py-1.5 text-right ${c.estado === "en curso" ? CELDA[c.estado] : ""}`}
              >
                {c.nombre}
                <span className="block text-[11px] font-medium">
                  <span className={ETIQUETA[c.estado]}>{NOMBRE[c.estado]}</span>
                </span>
              </th>
            ))}
            {conTotal && (
              <>
                <th className="border-b-2 border-gray-300 px-2 text-right">
                  Total
                </th>
                <th className="whitespace-nowrap border-b-2 border-gray-300 px-2 text-right">
                  Promedio mes
                </th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => {
            if (f.tipo === "titulo") {
              signo = f.nombre === "Activo" ? 1 : -1;
              return (
                <tr key={`titulo-${f.nombre}`}>
                  <td
                    colSpan={columnas.length + (conTotal ? 3 : 1)}
                    className="pl-3 pt-4 pb-1 text-left text-sm font-bold"
                  >
                    {f.nombre}
                  </td>
                </tr>
              );
            }
            if (f.tipo === "total") {
              const fondo = f.fuerte ? TOTAL : "bg-gray-50";
              return (
                <tr key={`total-${f.nombre}`} className={`font-bold ${fondo}`}>
                  <td className={`${PRIMERA} py-1.5 pl-3 ${fondo}`}>
                    {f.nombre}
                  </td>
                  <Celdas
                    {...comun}
                    valores={f.valores}
                    medida={f.medida}
                    fondo
                  />
                </tr>
              );
            }
            const g = f.grupo;
            const abierto = abiertos.has(g.clave);
            const suSigno = signo;
            return [
              <tr key={g.clave} className="font-semibold">
                <td className={`${PRIMERA} bg-white py-1.5 pl-3`}>
                  {g.filas.length
                    ? boton(g.clave, g.nombre, abierto)
                    : g.nombre}
                </td>
                <Celdas {...comun} valores={g.valores} />
              </tr>,
              ...(abierto
                ? g.filas.flatMap((c) => deFila(c, g.clave, 1, suSigno))
                : []),
            ];
          })}
        </tbody>
      </table>
    </div>
  );
}
