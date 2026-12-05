import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { X } from "lucide-react";

// LA PIEZA DE NOTAS (sacada de la ficha de cocina el 05-12-2026, doc 10 §21).
//
// Felipe, sobre las notas de la ficha de cocina: «esas notas, así mismo,
// notas del día, el mismo cuadro, el mismo agregar». Una sola pieza para:
// - la ficha de cocina: «Notas del evento» y las notas de cada día;
// - el Plan del día: «Notas del día» y las tareas AM y PM de cada persona.
//
// Cada nota es una línea con su cuadradito ámbar ■ y su «x» para borrarla.
// La casilla agrega con Enter o con «+ Agregar» y se vacía al guardar.
// Una nota no se edita: se borra y se escribe de nuevo (como en la ficha).
//
// Variantes (solo cambia el tamaño, no la forma):
// - "evento": casilla arriba y la lista debajo (Notas del evento).
// - "dia": la lista arriba y la casilla debajo (las notas de un día de la
//   ficha de varios días).
// - "celda": para una celda de tabla (las tareas AM/PM): letra de 12 px, el
//   texto con ANCHO FIJO (`anchoTexto`), igual en pantalla y en la hoja,
//   para que cada tarea parta sus líneas en el mismo lugar en los dos.

export interface Nota {
  readonly id: string | number;
  readonly texto: string;
}

type Variante = "evento" | "dia" | "celda";

export default function ListaDeNotas({
  notas,
  alAgregar,
  alQuitar,
  placeholder,
  etiqueta,
  deshabilitado = false,
  variante = "evento",
  largoMax,
  maxLineas,
  anchoTexto,
  soloLectura = false,
}: {
  readonly notas: readonly Nota[];
  /** Guarda la nota; devuelve true si quedó guardada (la casilla se vacía). */
  readonly alAgregar: (texto: string) => boolean | Promise<boolean>;
  readonly alQuitar: (id: Nota["id"]) => void;
  readonly placeholder: string;
  readonly etiqueta?: string;
  readonly deshabilitado?: boolean;
  readonly variante?: Variante;
  /** Tope de caracteres de cada nota: al llegar, la casilla no deja escribir. */
  readonly largoMax?: number;
  /** Tope de líneas de cada nota a `anchoTexto` (solo "celda"). */
  readonly maxLineas?: number;
  /** Ancho fijo del texto de cada nota, en px (solo "celda"). */
  readonly anchoTexto?: number;
  /** Solo mirar (sin el permiso): la lista sin «x» ni casilla. */
  readonly soloLectura?: boolean;
}) {
  const [borrador, setBorrador] = useState("");
  const caja = useRef<HTMLTextAreaElement>(null);
  // La casilla de una celda crece con sus líneas (hasta `maxLineas`).
  useLayoutEffect(() => {
    const t = caja.current;
    if (!t) return;
    t.style.height = "auto";
    if (t.scrollHeight) t.style.height = `${String(t.scrollHeight + 2)}px`;
  }, [borrador]);
  const celda = variante === "celda";
  const anchoFijo: CSSProperties | undefined =
    celda && anchoTexto ? { width: anchoTexto } : undefined;

  const agregar = async () => {
    const t = borrador.trim();
    if (!t || deshabilitado) return;
    if (await alAgregar(t)) setBorrador("");
  };

  // La casilla de una celda es de varias líneas, al mismo ancho que la
  // nota escrita: lo que no cabe en `largoMax` letras ni en `maxLineas`
  // líneas no entra. Lo pegado o dictado de una vez entra hasta donde cabe.
  const cabe = (v: string) =>
    (!largoMax || v.length <= largoMax) &&
    !(
      celda &&
      maxLineas &&
      anchoTexto &&
      lineasQueOcupa(v, anchoTexto) > maxLineas
    );
  const cambiar = (v: string) => {
    let sinSaltos = v.replace(/\n/g, " ");
    if (!cabe(sinSaltos)) {
      if (sinSaltos.length <= borrador.length) return;
      if (largoMax) sinSaltos = sinSaltos.slice(0, largoMax);
      while (sinSaltos.length > borrador.length && !cabe(sinSaltos))
        sinSaltos = sinSaltos.slice(0, -1);
      if (!cabe(sinSaltos)) return;
    }
    setBorrador(sinSaltos);
  };

  const lista =
    notas.length > 0 ? (
      <ul
        className={
          celda
            ? "space-y-0.5"
            : `bg-amber-50 border border-amber-200 rounded-lg px-3 divide-y divide-amber-100 ${variante === "dia" ? "py-1" : "py-1.5"}`
        }
      >
        {notas.map((n) => (
          <li
            key={n.id}
            className={
              celda
                ? "flex items-start gap-1 text-[12px] leading-[1.35] text-gray-900"
                : "flex items-center justify-between gap-2 py-1.5 text-sm text-gray-800"
            }
          >
            {celda ? (
              <>
                <span
                  data-cuadradito
                  className="text-amber-600 text-[9px] leading-[16px] w-2.5 shrink-0"
                >
                  ■
                </span>
                <span
                  className="shrink-0 whitespace-pre-wrap [overflow-wrap:anywhere]"
                  style={anchoFijo}
                >
                  {n.texto}
                </span>
              </>
            ) : (
              <span>
                <span className="text-amber-600 mr-1.5">■</span>
                {n.texto}
              </span>
            )}
            {!soloLectura && (
              <button
                type="button"
                data-no-imprimir
                onClick={() => alQuitar(n.id)}
                disabled={deshabilitado}
                className="text-gray-300 hover:text-red-500 shrink-0 disabled:invisible"
                aria-label={celda ? `Eliminar «${n.texto}»` : "Eliminar nota"}
              >
                <X size={celda ? 12 : 14} />
              </button>
            )}
          </li>
        ))}
      </ul>
    ) : null;

  const casilla = celda ? (
    // El envoltorio lleva la marca: la hoja impresa no muestra la casilla.
    <div data-no-imprimir className="flex items-start gap-1 pl-3.5">
      <textarea
        ref={caja}
        value={borrador}
        rows={1}
        onChange={(e) => cambiar(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            void agregar();
          }
        }}
        disabled={deshabilitado}
        maxLength={largoMax}
        placeholder={placeholder}
        aria-label={etiqueta ?? placeholder}
        className="resize-none overflow-hidden border border-gray-200 rounded-md px-1 py-0.5 text-[12px] leading-[1.35] text-gray-900 placeholder:text-gray-300 focus:border-blue-400 focus:outline-none [overflow-wrap:anywhere] min-h-[16px] disabled:bg-gray-100"
        // Borde (1+1) y relleno (4+4) aparte: el texto queda al mismo
        // ancho que la nota escrita.
        style={anchoTexto ? { width: anchoTexto + 10 } : undefined}
      />
    </div>
  ) : (
    <div data-no-imprimir className="flex items-center gap-2">
      <input
        value={borrador}
        onChange={(e) => cambiar(e.target.value)}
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

  if (soloLectura) return lista;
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

/** Cuántas líneas ocupa un texto con letra de 12 px a ese ancho. Mide con un
 *  elemento escondido con la misma letra que la nota. Sin navegador que
 *  mida (las pruebas), dice 1: manda solo el tope de caracteres. */
function lineasQueOcupa(texto: string, ancho: number): number {
  const m = document.createElement("div");
  m.style.cssText = `position:absolute;visibility:hidden;left:-9999px;top:0;width:${String(ancho)}px;font-size:12px;line-height:16.2px;white-space:pre-wrap;overflow-wrap:anywhere;`;
  m.textContent = texto || " ";
  document.body.appendChild(m);
  const alto = m.offsetHeight;
  m.remove();
  return alto ? Math.round(alto / 16.2) : 1;
}
