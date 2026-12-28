import { useId, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { useListaBuscable } from "../../hooks/useListaBuscable";

// EL SELECTOR DE UN FILTRO — PIEZA DE LA CASA (24-12-2026). Felipe, con la
// bandeja de Conversaciones: "quizá alguna otra forma más ordenada de ver
// todos esos chips". Varios filtros de pocas opciones van en una fila, uno
// al lado del otro: arriba qué filtra, abajo lo elegido, y en azul cuando
// está filtrando. Para listas largas o campos de un formulario, sigue
// siendo `SelectWithSearch`: aquí no hay buscador.
//
// El foco no sale del botón: flechas, Enter, Espacio y Escape. La mecánica
// es la de `useListaBuscable`, la misma de las otras listas.

export type OpcionDeFiltro<T extends string> = {
  readonly valor: T;
  readonly nombre: string;
  /** Un punto de color antes del nombre. */
  readonly punto?: string;
  /** Un número que pide atención, en ámbar. */
  readonly cantidad?: number;
};

export default function SelectorDeFiltro<T extends string>({
  titulo,
  opciones,
  valor,
  sinFiltrar,
  onElegir,
  aviso,
  haciaLaIzquierda = false,
  grande = false,
}: {
  /** Qué filtra: «Estado», «A cargo», «Canal». */
  readonly titulo: string;
  readonly opciones: readonly OpcionDeFiltro<T>[];
  readonly valor: T;
  /** El valor de siempre: con cualquier otro, se pone azul. */
  readonly sinFiltrar: T;
  readonly onElegir: (valor: T) => void;
  /** Un número que se ve sin abrir la lista, y lo que significa. */
  readonly aviso?: { readonly cantidad: number; readonly texto: string };
  /** El último de la fila: su lista se abre sin salirse por la derecha. */
  readonly haciaLaIzquierda?: boolean;
  /** Para una fila con espacio: más alto y con letra más grande. */
  readonly grande?: boolean;
}) {
  const [abierto, setAbierto] = useState(false);
  const id = useId();
  const boton = useRef<HTMLButtonElement>(null);
  const cerrar = () => setAbierto(false);
  const lista = useListaBuscable({
    opciones: opciones.map((o) => ({ value: o.valor, label: o.nombre })),
    abierta: abierto,
    alCerrar: cerrar,
  });
  const elegida = opciones.find((o) => o.valor === valor);
  const filtra = valor !== sinFiltrar;
  const conPuntos = opciones.some((o) => o.punto);

  const abrir = () => {
    lista.setMarcada(opciones.findIndex((o) => o.valor === valor));
    setAbierto(true);
    // Safari no enfoca un botón al pincharlo, y ahí vive el teclado.
    boton.current?.focus();
  };
  const elegir = (nuevo: string) => {
    cerrar();
    const o = opciones.find((x) => x.valor === nuevo);
    if (o && o.valor !== valor) onElegir(o.valor);
  };
  const alTeclear = (e: React.KeyboardEvent) => {
    if (!abierto) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        abrir();
      }
      return;
    }
    if (e.key === "Tab") cerrar();
    else if (e.key === " ") {
      e.preventDefault();
      if (lista.marcada >= 0) elegir(opciones[lista.marcada].valor);
    } else lista.teclaEnLista(e, elegir);
  };

  return (
    <div ref={lista.refRaiz} className="relative min-w-0">
      <button
        ref={boton}
        type="button"
        role="combobox"
        aria-label={`${titulo}: ${elegida?.nombre ?? ""}${aviso ? `. ${aviso.texto}` : ""}`}
        aria-haspopup="listbox"
        aria-expanded={abierto}
        aria-controls={abierto ? id : undefined}
        aria-activedescendant={
          abierto && lista.marcada >= 0
            ? `${id}-${String(lista.marcada)}`
            : undefined
        }
        title={aviso?.texto}
        onClick={() => (abierto ? cerrar() : abrir())}
        onKeyDown={alTeclear}
        className={`block w-full rounded-lg border text-left ${grande ? "h-14 min-w-32 px-3 py-1.5" : "px-1.5 py-1"} focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
          filtra
            ? "border-blue-400 bg-blue-50"
            : "border-gray-300 bg-white hover:bg-gray-50"
        }`}
      >
        <span
          className={`flex h-4 items-center gap-0.5 ${grande ? "text-xs" : "text-[11px]"} ${filtra ? "text-blue-700" : "text-gray-500"}`}
        >
          {titulo}
          {aviso && (
            <span className="rounded-full bg-amber-100 px-1 font-bold min-w-4 text-center leading-4 text-amber-800 tabular-nums">
              {aviso.cantidad}
            </span>
          )}
          <ChevronDown
            aria-hidden="true"
            className={`ml-auto h-3 w-3 shrink-0 transition-transform ${abierto ? "rotate-180" : ""}`}
          />
        </span>
        <span
          className={`block truncate font-medium ${grande ? "text-base leading-6" : "text-xs leading-4 max-[359px]:text-[11px] max-[359px]:tracking-tight"} ${filtra ? "text-blue-700" : "text-gray-900"}`}
        >
          {elegida?.nombre}
        </span>
      </button>
      {abierto && (
        <div
          id={id}
          role="listbox"
          aria-label={titulo}
          className={`absolute top-full z-20 mt-1 w-max min-w-full rounded-lg border border-gray-200 bg-white py-1 shadow-lg ${
            haciaLaIzquierda ? "right-0" : "left-0"
          }`}
        >
          {opciones.map((o, i) => (
            <button
              key={o.valor}
              id={`${id}-${String(i)}`}
              ref={i === lista.marcada ? lista.refMarcada : undefined}
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={o.valor === valor}
              onClick={() => elegir(o.valor)}
              onMouseEnter={() => lista.setMarcada(i)}
              className={`flex w-full items-center gap-2 whitespace-nowrap px-3 py-2 text-left text-sm text-gray-900 ${
                i === lista.marcada ? "bg-blue-50" : ""
              } ${o.valor === valor ? "font-medium" : ""}`}
            >
              {conPuntos && (
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${o.punto ?? ""}`}
                />
              )}
              {o.nombre}
              {o.cantidad ? (
                <span className="rounded-full bg-amber-100 px-1.5 text-xs font-bold text-amber-800 tabular-nums">
                  {o.cantidad}
                </span>
              ) : null}
              <Check
                aria-hidden="true"
                className={`ml-auto h-4 w-4 shrink-0 text-blue-600 ${o.valor === valor ? "" : "invisible"}`}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
