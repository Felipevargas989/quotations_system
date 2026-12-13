import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { MisTurnos } from "../../services/turnos.service";
import { formatFechaEvento } from "../../utils/dates";
import {
  casillasDelMes,
  estadoPorDia,
  mesVecino,
  rangoDeMeses,
  type EstadoDelDia,
} from "./mesDeTurnos";

// EL MES DE LA PERSONA (doc 10 §27.1). Se mira, no se toca: se responde en la
// lista de abajo. No lleva montos: los de días ya trabajados van con la clave.

const COLORES: Record<EstadoDelDia, { texto: string; clase: string }> = {
  confirmado: {
    texto: "Confirmado",
    clase: "bg-emerald-100 text-emerald-900",
  },
  pendiente: { texto: "Por confirmar", clase: "bg-amber-200 text-amber-950" },
  trabajado: { texto: "Trabajado", clase: "bg-blue-100 text-blue-900" },
  no: { texto: "No puedo", clase: "bg-red-100 text-red-800" },
};
const ORDEN: EstadoDelDia[] = ["confirmado", "pendiente", "trabajado", "no"];

export default function CalendarioDeTurnos({
  datos,
}: {
  readonly datos: Pick<MisTurnos, "hoy" | "trabajados" | "turnos">;
}) {
  const { hoy } = datos;
  const dias = estadoPorDia(datos);
  const { primero, ultimo } = rangoDeMeses(dias.keys(), hoy);
  const [mes, setMes] = useState(hoy.slice(0, 7));
  const titulo = formatFechaEvento(`${mes}-01`, "largoSinDia").replace(
    /^1 de /,
    "",
  );

  const flecha = (n: 1 | -1) => {
    const Icono = n === 1 ? ChevronRight : ChevronLeft;
    return (
      <button
        type="button"
        disabled={n === 1 ? mes >= ultimo : mes <= primero}
        onClick={() => setMes(mesVecino(mes, n))}
        aria-label={n === 1 ? "Mes siguiente" : "Mes anterior"}
        className="flex h-11 w-11 items-center justify-center rounded-xl text-gray-700 active:bg-gray-100 disabled:opacity-25"
      >
        <Icono className="h-5 w-5" />
      </button>
    );
  };

  return (
    <section className="rounded-2xl bg-white p-3 shadow-sm">
      <div className="flex items-center justify-between">
        {flecha(-1)}
        <h2 aria-live="polite" className="text-base font-bold text-gray-900">
          {titulo.charAt(0).toUpperCase() + titulo.slice(1)}
        </h2>
        {flecha(1)}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1 text-center">
        {["lu", "ma", "mi", "ju", "vi", "sá", "do"].map((d) => (
          <span key={d} className="pb-1 text-xs font-medium text-gray-500">
            {d}
          </span>
        ))}
        {casillasDelMes(mes).map((dia, i) => {
          if (!dia) return <span key={`vacia-${String(i)}`} />;
          const e = dias.get(dia);
          return (
            <span
              key={dia}
              aria-label={
                e &&
                `${formatFechaEvento(dia, "diaYMes")}: ${COLORES[e].texto.toLowerCase()}`
              }
              className={`flex h-10 items-center justify-center rounded-lg text-sm tabular-nums ${
                e ? `font-bold ${COLORES[e].clase}` : "text-gray-500"
              } ${dia === hoy ? "ring-2 ring-inset ring-gray-900" : ""}`}
            >
              {Number(dia.slice(8))}
            </span>
          );
        })}
      </div>
      <ul className="mt-3 flex flex-wrap justify-center gap-x-3 gap-y-1 border-t border-gray-100 pt-3 text-xs text-gray-600">
        {ORDEN.map((e) => (
          <li key={e} className="flex items-center gap-1.5">
            <span className={`h-3 w-3 rounded ${COLORES[e].clase}`} />
            {COLORES[e].texto}
          </li>
        ))}
      </ul>
    </section>
  );
}
