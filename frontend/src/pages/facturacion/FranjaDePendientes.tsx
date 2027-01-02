import { useEffect, useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { DIAS_DE_ALERTA } from "./antiguedad";
import { clp } from "./solicitudes";

// LO PENDIENTE, PLEGADO EN UNA FRANJA (doc 19 §9.74). Felipe, 09-12-2026:
// *"si la lista es muy larga, los pendientes por facturar, ¿cómo se va a
// leer el landing de esa página?"*. Con la maqueta: *"sio mandalo asi"*.
// Arriba de «Emitidos», una línea en ámbar: cuántos, cuánto y los que pasan
// de `DIAS_DE_ALERTA` días en rojo. Cerrada al entrar, siempre (no se
// guarda). Al abrir, los 3 más antiguos con su acción de siempre, y «Ver
// los N» despliega el resto. Sin pendientes no se dibuja.

export const PRIMEROS = 3;

// §9.95: los mismos colores que los bloques de Cabañas.
const TONOS = {
  verde: {
    caja: "border-emerald-200 bg-emerald-50",
    texto: "text-emerald-900",
    flecha: "text-emerald-700",
    linea: "border-emerald-200",
    boton: "border-emerald-300 text-emerald-900",
  },
  ambar: {
    caja: "border-amber-200 bg-amber-50",
    texto: "text-amber-900",
    flecha: "text-amber-700",
    linea: "border-amber-200",
    boton: "border-amber-300 text-amber-900",
  },
  azul: {
    caja: "border-blue-200 bg-blue-50",
    texto: "text-blue-900",
    flecha: "text-blue-700",
    linea: "border-blue-200",
    boton: "border-blue-300 text-blue-900",
  },
} as const;

export default function FranjaDePendientes({
  que,
  tono = "ambar",
  cuantos,
  monto,
  atrasados,
  abrir = 0,
  children,
}: {
  /** «Por facturar», «Por boletear», «Por aprobar». */
  readonly que: string;
  readonly tono?: keyof typeof TONOS;
  readonly cuantos: number;
  readonly monto: number;
  readonly atrasados: number;
  /** §9.84: cada vez que cambia (y no es 0) se abre con todo a la vista:
   *  una nota de venta volvió a esta lista con «✓ Emitir», marcada. */
  readonly abrir?: number;
  /** Lo que se ve al abrir: con `limite`, solo los primeros. */
  readonly children: (limite: number | null) => ReactNode;
}) {
  const [abierta, setAbierta] = useState(false);
  const [todos, setTodos] = useState(false);
  useEffect(() => {
    if (!abrir) return;
    setAbierta(true);
    setTodos(true);
  }, [abrir]);
  if (cuantos === 0) return null;
  const t = TONOS[tono];
  return (
    <section aria-label={que} className={`rounded-xl border ${t.caja}`}>
      <button
        type="button"
        aria-expanded={abierta}
        onClick={() => {
          setAbierta((a) => !a);
          setTodos(false);
        }}
        className="flex w-full items-center gap-3 px-4 py-2.5 text-left"
      >
        {abierta ? (
          <ChevronDown size={16} className={`shrink-0 ${t.flecha}`} />
        ) : (
          <ChevronRight size={16} className={`shrink-0 ${t.flecha}`} />
        )}
        <span className={`whitespace-nowrap text-sm font-semibold ${t.texto}`}>
          {que}: {cuantos}
        </span>
        {monto > 0 && (
          <span className={`whitespace-nowrap text-sm ${t.texto}`}>
            {clp(monto)}
          </span>
        )}
        {atrasados > 0 && (
          <span className="whitespace-nowrap rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800">
            {atrasados} con más de {DIAS_DE_ALERTA} días
          </span>
        )}
        <span
          className={`ml-auto whitespace-nowrap rounded-lg border bg-white px-3 py-1 text-xs font-semibold ${t.boton}`}
        >
          {abierta ? "Ocultar" : "Ver"}
        </span>
      </button>
      {abierta && (
        // `contain` deja que la tabla ancha se desplace adentro sin estirar
        // la página (la tabla de «Por facturar» pide 68rem).
        <div
          className={`space-y-2 rounded-b-xl border-t bg-white px-4 py-3 [contain:inline-size] ${t.linea}`}
        >
          {children(todos ? null : PRIMEROS)}
          {!todos && cuantos > PRIMEROS && (
            <button
              type="button"
              onClick={() => setTodos(true)}
              className="text-sm font-semibold text-blue-700 hover:underline"
            >
              Ver los {cuantos}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
