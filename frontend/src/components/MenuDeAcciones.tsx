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

export type AccionDelMenu = {
  readonly texto: string;
  readonly icono?: ReactNode;
  readonly alElegir: () => void;
  readonly desactivada?: boolean;
  /** Por qué está desactivada, al pasar el mouse. */
  readonly motivo?: string;
  /** Un dato corto a la derecha: a qué hora, cuánto. */
  readonly detalle?: ReactNode;
};

export default function MenuDeAcciones({
  acciones,
  etiqueta = "Más acciones",
  boton,
  pie,
  desactivado = false,
}: {
  readonly acciones: readonly AccionDelMenu[];
  readonly etiqueta?: string;
  /** Lo que muestra el botón. Sin esto, los tres puntos. */
  readonly boton?: ReactNode;
  /** Algo más bajo las acciones; recibe cómo cerrar el menú. */
  readonly pie?: (cerrar: () => void) => ReactNode;
  readonly desactivado?: boolean;
}) {
  const [abierto, setAbierto] = useState(false);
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
  if (acciones.length === 0) return null;
  return (
    <div ref={caja} className="relative shrink-0">
      <button
        type="button"
        disabled={desactivado}
        onClick={() => setAbierto((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={abierto}
        aria-label={etiqueta}
        className={
          boton
            ? "flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border border-gray-200 text-gray-700 whitespace-nowrap hover:bg-gray-50 disabled:opacity-50"
            : "p-1.5 text-gray-500 rounded-lg hover:bg-gray-100 hover:text-gray-900 disabled:opacity-50"
        }
      >
        {boton ?? <MoreHorizontal size={18} />}
      </button>
      {abierto && (
        <div
          role="menu"
          className="absolute right-0 top-full z-20 mt-1 w-max max-w-[80vw] bg-white border border-gray-200 rounded-lg shadow-lg py-1"
        >
          {acciones.map((a) => (
            <button
              key={a.texto}
              type="button"
              role="menuitem"
              disabled={a.desactivada}
              title={a.desactivada ? a.motivo : undefined}
              onClick={() => {
                setAbierto(false);
                a.alElegir();
              }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-gray-700 whitespace-nowrap hover:bg-gray-50 disabled:opacity-50"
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
