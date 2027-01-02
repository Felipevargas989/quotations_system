import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight } from "lucide-react";
import {
  getPlanDeCuentas,
  type CuentaDelPlan,
} from "../../services/contabilidad.service";
import { descargarExcel } from "./libros";
import { BotonDescargar, Buscador } from "./PiezasDeLibro";
import {
  filasDelPlan,
  nombreDeClasificacion,
  otroNombre,
  planEnExcel,
} from "./plan";

// EL PLAN DE CUENTAS (doc 29 §3.10, 02-01-2027), como el de Clay: los cuatro
// grupos y, adentro, hasta cuatro niveles. Solo se mira: mientras los libros
// vengan de Clay, las cuentas se agregan allá.

const GRUPOS = ["1", "2", "3", "4"];
const SANGRIA = ["pl-2", "pl-2 sm:pl-6", "pl-5 sm:pl-12", "pl-12 sm:pl-24"];

function FilaDelPlan({
  cuenta,
  abierta,
  onAlternar,
  onCuenta,
}: {
  readonly cuenta: CuentaDelPlan;
  readonly abierta: boolean;
  readonly onAlternar: () => void;
  readonly onCuenta: (codigo: string) => void;
}) {
  const { codigo, nivel, enEventia } = cuenta;
  const nombre = codigo === "2" ? "Pasivo / Patrimonio" : cuenta.nombre;
  const clasificacion = nombreDeClasificacion(cuenta);
  const otro = otroNombre(cuenta);
  const Flecha = abierta ? ChevronDown : ChevronRight;
  const texto = (
    <>
      <span className="tabular-nums">{codigo}</span> {nombre}
    </>
  );
  return (
    <li
      className={`flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5 pr-2 text-sm ${SANGRIA[nivel - 1]} ${
        nivel === 1
          ? "mt-2 rounded-lg bg-blue-50 font-semibold text-gray-900 first:mt-0"
          : "border-b border-gray-100 text-gray-800"
      } ${nivel === 2 ? "font-medium" : ""}`}
    >
      {nivel < 4 ? (
        <button
          type="button"
          aria-expanded={abierta}
          onClick={onAlternar}
          className="flex items-start gap-1 text-left hover:text-blue-700"
        >
          <Flecha size={18} className="shrink-0 text-gray-500" aria-hidden />
          <span>{texto}</span>
        </button>
      ) : enEventia ? (
        <button
          type="button"
          onClick={() => onCuenta(codigo)}
          className="text-left text-blue-700 hover:underline"
        >
          {texto}
        </button>
      ) : (
        <span className="text-gray-600">{texto}</span>
      )}
      {cuenta.puente && (
        <span
          title="Cuenta puente: lo que queda por cobrar o por pagar hasta el pago"
          className="rounded-full bg-blue-600 px-1.5 text-xs font-semibold text-white"
        >
          P
        </span>
      )}
      {clasificacion && (
        <span className="whitespace-nowrap rounded-full bg-gray-100 px-2 py-0.5 text-xs font-normal text-gray-700">
          {clasificacion}
        </span>
      )}
      {otro && <span className="text-xs text-gray-500">{otro}</span>}
    </li>
  );
}

export default function PlanDeCuentas({
  onCuenta,
}: {
  readonly onCuenta: (codigo: string) => void;
}) {
  const [busca, setBusca] = useState("");
  const [abiertas, setAbiertas] = useState<ReadonlySet<string>>(
    () => new Set(GRUPOS),
  );
  const { data, isError } = useQuery({
    queryKey: ["contabilidad", "plan"],
    queryFn: getPlanDeCuentas,
  });
  const filas = useMemo(
    () => filasDelPlan(data ?? [], abiertas, busca),
    [data, abiertas, busca],
  );
  const alternar = (codigo: string) =>
    setAbiertas((antes) => {
      const ahora = new Set(antes);
      if (!ahora.delete(codigo)) ahora.add(codigo);
      return ahora;
    });

  if (isError)
    return (
      <p className="py-6 text-sm text-gray-700">
        No se pudo cargar el Plan de Cuentas.
      </p>
    );
  if (!data) return <p className="py-6 text-sm text-gray-600">Cargando…</p>;
  if (!data.length)
    return (
      <p className="py-6 text-sm text-gray-600">
        Falta el plan: llega con la próxima carga de los libros.
      </p>
    );

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Buscador texto={busca} onTexto={setBusca} ejemplo="Nombre o código" />
        <div className="ml-auto">
          <BotonDescargar
            descargar={() =>
              descargarExcel(
                "Plan de Cuentas",
                "Plan de Cuentas",
                planEnExcel(data),
              )
            }
          />
        </div>
      </div>
      {filas.length ? (
        <ul>
          {filas.map((c) => (
            <FilaDelPlan
              key={c.codigo}
              cuenta={c}
              abierta={!!busca.trim() || abiertas.has(c.codigo)}
              onAlternar={() => alternar(c.codigo)}
              onCuenta={onCuenta}
            />
          ))}
        </ul>
      ) : (
        <p className="py-6 text-sm text-gray-600">
          Ninguna cuenta calza con «{busca.trim()}».
        </p>
      )}
    </>
  );
}
