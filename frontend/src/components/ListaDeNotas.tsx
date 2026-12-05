import { useState } from "react";
import { X } from "lucide-react";

// LA PIEZA DE NOTAS (sacada de la ficha de cocina el 05-12-2026, doc 10 §21).
//
// Felipe, sobre las notas de la ficha de cocina: «esas notas, así mismo,
// notas del día, el mismo cuadro, el mismo agregar». Una sola pieza para:
// - la ficha de cocina: «Notas del evento» y las notas de cada día;
// - el Plan del día: «Notas del día».
//
// Cada nota es una línea con su cuadradito ámbar ■ y su «x» para borrarla.
// La casilla agrega con Enter o con «+ Agregar» y se vacía al guardar.
// Una nota no se edita: se borra y se escribe de nuevo (como en la ficha).
//
// Variantes (solo cambia el orden y el tamaño, no la forma):
// - "evento": casilla arriba y la lista debajo (Notas del evento).
// - "dia": la lista arriba y la casilla debajo (las notas de un día de la
//   ficha de varios días).
// - `compacta` (Notas del día del Plan, Felipe 05-12-2026: «achica un
//   poquitito el punto… para que no sea tan grande el tamaño de la fila»):
//   el cuadradito más chico y la fila más baja. La ficha no la usa.

export interface Nota {
  readonly id: string | number;
  readonly texto: string;
}

export default function ListaDeNotas({
  notas,
  alAgregar,
  alQuitar,
  placeholder,
  etiqueta,
  deshabilitado = false,
  variante = "evento",
  compacta = false,
  largoMax,
  soloLectura = false,
}: {
  readonly notas: readonly Nota[];
  /** Guarda la nota; devuelve true si quedó guardada (la casilla se vacía). */
  readonly alAgregar: (texto: string) => boolean | Promise<boolean>;
  readonly alQuitar: (id: Nota["id"]) => void;
  readonly placeholder: string;
  readonly etiqueta?: string;
  readonly deshabilitado?: boolean;
  readonly variante?: "evento" | "dia";
  readonly compacta?: boolean;
  /** Tope de caracteres de cada nota: al llegar, la casilla no deja escribir. */
  readonly largoMax?: number;
  /** Solo mirar (sin el permiso): la lista sin «x» ni casilla. */
  readonly soloLectura?: boolean;
}) {
  const [borrador, setBorrador] = useState("");

  const agregar = async () => {
    const t = borrador.trim();
    if (!t || deshabilitado) return;
    if (await alAgregar(t)) setBorrador("");
  };

  const lista =
    notas.length > 0 ? (
      <ul
        className={`bg-amber-50 border border-amber-200 rounded-lg px-3 divide-y divide-amber-100 ${variante === "dia" || compacta ? "py-1" : "py-1.5"}`}
      >
        {notas.map((n) => (
          <li
            key={n.id}
            className={`flex items-center justify-between gap-2 text-sm text-gray-800 ${compacta ? "py-1" : "py-1.5"}`}
          >
            <span>
              <span
                className={
                  compacta
                    ? "text-amber-600 mr-1.5 text-[9px] align-[1px]"
                    : "text-amber-600 mr-1.5"
                }
              >
                ■
              </span>
              {n.texto}
            </span>
            {!soloLectura && (
              <button
                type="button"
                data-no-imprimir
                onClick={() => alQuitar(n.id)}
                disabled={deshabilitado}
                className="text-gray-300 hover:text-red-500 shrink-0 disabled:invisible"
                aria-label="Eliminar nota"
              >
                <X size={14} />
              </button>
            )}
          </li>
        ))}
      </ul>
    ) : null;

  if (soloLectura) return lista;

  const casilla = (
    // El envoltorio lleva la marca: la hoja impresa no muestra la casilla.
    <div data-no-imprimir className="flex items-center gap-2">
      <input
        value={borrador}
        onChange={(e) => setBorrador(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") void agregar();
        }}
        disabled={deshabilitado}
        maxLength={largoMax}
        placeholder={placeholder}
        aria-label={etiqueta}
        className={`flex-1 border border-gray-300 rounded-lg px-3 text-sm disabled:bg-gray-100 ${variante === "dia" ? "py-1.5" : "py-2"}`}
      />
      <button
        type="button"
        onClick={() => void agregar()}
        disabled={deshabilitado || !borrador.trim()}
        className={`px-3 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 disabled:opacity-40 ${variante === "dia" ? "py-1.5 text-xs" : "py-2 text-sm"}`}
      >
        + Agregar
      </button>
    </div>
  );

  return variante === "evento" ? (
    <>
      {casilla}
      {lista}
    </>
  ) : (
    <>
      {lista}
      {casilla}
    </>
  );
}
