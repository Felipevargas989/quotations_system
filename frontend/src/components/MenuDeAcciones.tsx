import { MoreHorizontal } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";

// EL MENÚ «⋯» — PIEZA DE LA CASA (15-12-2026, decisión 166 del doc 17).
// Felipe, con la «Comparación de ofertas»: "mucho texto, mucho desplegable,
// mucho botón". Las acciones de una tarjeta que se usan de vez en cuando van
// aquí, en un solo lugar, y la tarjeta queda para leer. No es para elegir un
// valor: eso es `SelectWithSearch`. Cierra al elegir, con Escape y al pinchar
// afuera.
//
// 21-12-2026 (doc 28, sprint 3a): también con un botón con nombre (`boton`),
// un dato al costado de cada acción (`detalle`) y un pie propio (`pie`), para
// «Posponer» un chat: horas de siempre y, abajo, otro día y hora.
//
// 24-12-2026 (doc 28 §50): el botón con nombre puede llevar color (`tono`), y
// una acción puede ser la que ya está puesta (`actual`). Y puede abrir hacia
// arriba (`abre`) y traer solo su pie: los emoticones de la respuesta.
//
// 25-12-2026: si el botón queda en la mitad izquierda de la pantalla, el menú
// parte desde su izquierda; en el celular se salía por el borde.
//
// 28-12-2026: `grande`, para el período de Contabilidad; `aTodoElAncho` y el
// tono «plano», para la cuenta al pie del menú lateral.

/** El color del botón con nombre. */
const TONO = {
  plano: "border-transparent text-gray-700 hover:bg-gray-200/70",
  blanco: "border-gray-200 text-gray-700 hover:bg-gray-50",
  gris: "border-transparent bg-gray-100 text-gray-700 hover:bg-gray-200",
  morado: "border-transparent bg-violet-700 text-white hover:bg-violet-800",
  azul: "border-transparent bg-blue-700 text-white hover:bg-blue-800",
  ambar: "border-transparent bg-amber-100 text-amber-800 hover:bg-amber-200",
  verde: "border-transparent bg-green-100 text-green-800 hover:bg-green-200",
} as const;

export type AccionDelMenu = {
  readonly texto: string;
  readonly icono?: ReactNode;
  readonly alElegir: () => void;
  readonly desactivada?: boolean;
  /** Por qué está desactivada, al pasar el mouse. */
  readonly motivo?: string;
  /** Un dato corto a la derecha: a qué hora, cuánto. */
  readonly detalle?: ReactNode;
  /** Es lo que ya está puesto: se ve marcado y elegirlo no hace nada. */
  readonly actual?: boolean;
};

export default function MenuDeAcciones({
  acciones,
  etiqueta = "Más acciones",
  boton,
  tono = "blanco",
  abre = "abajo",
  pie,
  desactivado = false,
  grande = false,
  aTodoElAncho = false,
}: {
  readonly acciones: readonly AccionDelMenu[];
  readonly etiqueta?: string;
  /** Lo que muestra el botón. Sin esto, los tres puntos. */
  readonly boton?: ReactNode;
  /** El color de `boton`. */
  readonly tono?: keyof typeof TONO;
  /** «arriba», para un botón al pie: además parte desde su izquierda. */
  readonly abre?: "abajo" | "arriba";
  /** Algo más bajo las acciones; recibe cómo cerrar el menú. */
  readonly pie?: (cerrar: () => void) => ReactNode;
  readonly desactivado?: boolean;
  /** `boton` con el alto de los filtros grandes. */
  readonly grande?: boolean;
  readonly aTodoElAncho?: boolean;
}) {
  const [abierto, setAbierto] = useState(false);
  const [desdeLaIzquierda, setDesdeLaIzquierda] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const alPinchar = (e: MouseEvent) => {
      if (!caja.current?.contains(e.target as Node)) setAbierto(false);
    };
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAbierto(false);
    };
    document.addEventListener("mousedown", alPinchar);
    document.addEventListener("keydown", alTeclear);
    return () => {
      document.removeEventListener("mousedown", alPinchar);
      document.removeEventListener("keydown", alTeclear);
    };
  }, [abierto]);
  if (acciones.length === 0 && !pie) return null;
  return (
    <div ref={caja} className="relative shrink-0">
      <button
        type="button"
        disabled={desactivado}
        onClick={(e) => {
          // El grande es ancho: manda dónde parte, no dónde termina.
          const { left, right } = e.currentTarget.getBoundingClientRect();
          setDesdeLaIzquierda((grande ? left : right) < window.innerWidth / 2);
          setAbierto((v) => !v);
        }}
        aria-haspopup={acciones.length > 0 ? "menu" : "dialog"}
        aria-expanded={abierto}
        aria-label={etiqueta}
        className={
          boton
            ? `flex items-center gap-1.5 px-2 sm:px-3 ${grande ? "h-14 bg-white" : "py-1.5"} text-sm font-medium rounded-lg border whitespace-nowrap disabled:opacity-50 ${aTodoElAncho ? "w-full" : ""} ${TONO[tono]}`
            : "p-1.5 text-gray-500 rounded-lg hover:bg-gray-100 hover:text-gray-900 disabled:opacity-50"
        }
      >
        {boton ?? <MoreHorizontal size={18} />}
      </button>
      {abierto && (
        <div
          role={acciones.length > 0 ? "menu" : "dialog"}
          aria-label={etiqueta}
          className={`absolute z-20 w-max max-w-[80vw] bg-white border border-gray-200 rounded-lg shadow-lg py-1 ${abre === "arriba" ? "left-0 bottom-full mb-1" : `top-full mt-1 ${desdeLaIzquierda ? "left-0" : "right-0"}`}`}
        >
          {acciones.map((a) => (
            <button
              key={a.texto}
              type="button"
              role="menuitem"
              disabled={a.desactivada}
              aria-current={a.actual || undefined}
              title={a.desactivada ? a.motivo : undefined}
              onClick={() => {
                setAbierto(false);
                if (!a.actual) a.alElegir();
              }}
              className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm whitespace-nowrap disabled:opacity-50 ${
                a.actual
                  ? "bg-gray-100 font-medium text-gray-900"
                  : "text-gray-700 hover:bg-gray-50"
              }`}
            >
              {a.icono}
              {a.texto}
              {a.detalle && (
                <span className="ml-auto pl-4 text-xs text-gray-500">
                  {a.detalle}
                </span>
              )}
            </button>
          ))}
          {pie?.(() => setAbierto(false))}
        </div>
      )}
    </div>
  );
}
