import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight } from "lucide-react";
import {
  getDetalleDeContabilidad,
  type Fila,
  type Grupo,
  type TipoDeDetalle,
} from "../../services/contabilidad.service";
import {
  estadoDelMes,
  miles,
  porNombre,
  rotuloDeMes,
  suma,
  type EstadoDelMes,
} from "./mesesYMontos";

// LA TABLA DE CONTABILIDAD: un grupo se abre en sus cuentas y una cuenta en
// sus nombres. Todas las columnas tienen el mismo ancho en las tres pestañas,
// y el color de la columna dice si el mes es real, en curso o forecast.

export type FilaDeTabla =
  | { tipo: "grupo"; grupo: Grupo }
  | { tipo: "titulo"; nombre: string }
  | { tipo: "total"; nombre: string; valores: number[]; fuerte?: boolean };

const CABECERA: Record<EstadoDelMes, string> = {
  real: "",
  "en curso": "bg-amber-700",
  forecast: "bg-violet-700",
};
const CELDA: Record<EstadoDelMes, string> = {
  real: "",
  "en curso": "bg-amber-50",
  forecast: "bg-violet-50",
};
const PRIMERA = "sticky left-0 z-10 text-left whitespace-nowrap pr-4";

type Comun = {
  /** Los lugares de los meses que se muestran. */
  readonly indices: readonly number[];
  readonly meses: readonly string[];
  readonly mesEnCurso: string | null;
  /** El balance es una foto: no se suma ni se promedia. */
  readonly conTotal: boolean;
};

function Celdas({
  valores,
  indices,
  meses,
  mesEnCurso,
  conTotal,
  fondo = false,
}: Comun & { readonly valores: readonly number[]; readonly fondo?: boolean }) {
  const vistos = indices.map((i) => valores[i] ?? 0);
  const total = suma(vistos);
  const celda = (n: number) =>
    `px-2 py-1.5 text-right tabular-nums whitespace-nowrap ${n < 0 ? "text-red-700" : ""}`;
  return (
    <>
      {indices.map((i, k) => (
        <td
          key={i}
          className={`${celda(vistos[k])} ${fondo ? "" : CELDA[estadoDelMes(meses[i], mesEnCurso)]}`}
        >
          {miles(vistos[k])}
        </td>
      ))}
      {conTotal && (
        <>
          <td className={`${celda(total)} border-l border-blue-200`}>
            {miles(total)}
          </td>
          <td className={celda(total)}>
            {miles(total / Math.max(indices.length, 1))}
          </td>
        </>
      )}
    </>
  );
}

function Nombres({
  tipo,
  fila,
  signo,
  ...comun
}: Comun & {
  readonly tipo: TipoDeDetalle;
  readonly fila: Fila;
  readonly signo: 1 | -1;
}) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["contabilidad", "detalle", tipo, fila.clave],
    queryFn: () => getDetalleDeContabilidad(tipo, fila.clave),
  });
  const ancho = comun.indices.length + (comun.conTotal ? 3 : 1);
  if (!data) {
    return (
      <tr>
        <td colSpan={ancho} className="py-2 pl-12 text-left text-slate-600">
          {isLoading && "Cargando el detalle…"}
          {isError && "No se pudo cargar el detalle. Cierra y abre la cuenta."}
        </td>
      </tr>
    );
  }
  const nombres = porNombre(data, comun.meses, {
    acumulado: tipo === "balance",
    signo,
  }).filter((n) => comun.indices.some((i) => Math.round(n.valores[i]) !== 0));
  if (!nombres.length) {
    return (
      <tr>
        <td colSpan={ancho} className="py-2 pl-12 text-left text-slate-600">
          Sin movimientos en estos meses.
        </td>
      </tr>
    );
  }
  return (
    <>
      {nombres.map((n) => (
        <tr key={n.nombre} className="border-b border-slate-100 text-slate-600">
          <td
            className={`${PRIMERA} max-w-[20rem] truncate bg-white py-1 pl-12`}
            title={n.nombre}
          >
            {n.nombre}
          </td>
          <Celdas {...comun} valores={n.valores} />
        </tr>
      ))}
    </>
  );
}

export default function TablaPorMes({
  tipo,
  filas,
  color,
  nombreDeLaTabla,
  ...comun
}: Comun & {
  readonly tipo: TipoDeDetalle;
  readonly filas: readonly FilaDeTabla[];
  /** El color de la cabecera y el de las filas de total. */
  readonly color: { readonly cabecera: string; readonly total: string };
  readonly nombreDeLaTabla: string;
}) {
  const [abiertos, setAbiertos] = useState<ReadonlySet<string>>(new Set());
  const alternar = (clave: string) =>
    setAbiertos((antes) => {
      const nuevo = new Set(antes);
      if (!nuevo.delete(clave)) nuevo.add(clave);
      return nuevo;
    });
  const { indices, meses, mesEnCurso, conTotal } = comun;
  // En el balance, un pasivo o un patrimonio es haber menos debe.
  let signo: 1 | -1 = 1;

  const boton = (clave: string, nombre: string, abierto: boolean) => (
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
  const esCuenta = (clave: string) => tipo !== "balance" || /^\d/.test(clave);

  return (
    // Con muchos meses se desliza la tabla, no la página: `contain` evita que
    // su ancho estire el marco.
    <div className="overflow-x-auto [contain:inline-size]">
      <table
        aria-label={nombreDeLaTabla}
        className="w-full border-separate border-spacing-0 text-xs text-slate-800"
      >
        <thead className={`text-white ${color.cabecera}`}>
          <tr>
            <th
              className={`${PRIMERA} rounded-tl-lg py-2 pl-3 ${color.cabecera}`}
            >
              Pesos
            </th>
            {indices.map((i) => {
              const estado = estadoDelMes(meses[i], mesEnCurso);
              return (
                <th
                  key={i}
                  className={`whitespace-nowrap px-2 py-1.5 text-right ${CABECERA[estado]}`}
                >
                  {rotuloDeMes(meses[i])}
                  <span className="block text-[11px] font-medium">
                    {estado === "real"
                      ? "Real"
                      : estado === "en curso"
                        ? "En curso"
                        : "Forecast"}
                  </span>
                </th>
              );
            })}
            {conTotal && (
              <>
                <th className="px-2 text-right">Total</th>
                <th className="whitespace-nowrap px-2 text-right">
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
                    colSpan={indices.length + (conTotal ? 3 : 1)}
                    className="pl-3 pt-4 pb-1 text-left text-sm font-bold"
                  >
                    {f.nombre}
                  </td>
                </tr>
              );
            }
            if (f.tipo === "total") {
              const fondo = f.fuerte ? color.total : "bg-slate-100";
              return (
                <tr key={`total-${f.nombre}`} className={`font-bold ${fondo}`}>
                  <td className={`${PRIMERA} py-1.5 pl-3 ${fondo}`}>
                    {f.nombre}
                  </td>
                  <Celdas {...comun} valores={f.valores} fondo />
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
                ? g.filas.flatMap((c) => {
                    const clave = `${g.clave}/${c.clave}`;
                    const verNombres = abiertos.has(clave);
                    return [
                      <tr key={clave}>
                        <td className={`${PRIMERA} bg-white py-1.5 pl-7`}>
                          {esCuenta(c.clave)
                            ? boton(clave, c.nombre, verNombres)
                            : c.nombre}
                        </td>
                        <Celdas {...comun} valores={c.valores} />
                      </tr>,
                      ...(verNombres
                        ? [
                            <Nombres
                              key={`${clave}-nombres`}
                              {...comun}
                              tipo={tipo}
                              fila={c}
                              signo={suSigno}
                            />,
                          ]
                        : []),
                    ];
                  })
                : []),
            ];
          })}
        </tbody>
      </table>
    </div>
  );
}
