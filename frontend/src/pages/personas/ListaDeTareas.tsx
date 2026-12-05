import {
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from "react";
import {
  aLineas,
  aPantalla,
  BALA,
  desdePantalla,
  partirLinea,
} from "./tareasEnLineas";

// LAS TAREAS COMO LISTA DE PUNTOS (Felipe, 05-12-2026, doc 10 §21):
// «si yo aprieto Enter, me debería agregar un punto o algo y agrandar la
// fila… si en el resto es 11, acá sea 9… dejamos cada línea de esa
// cantidad de caracteres».
//
// - Cada tarea es una línea que empieza con «•». Enter abre otra línea con
//   su punto (no guarda); borrar al lado del punto junta la línea con la de
//   arriba (y si está vacía, la quita). Se guarda al salir de la casilla.
// - Letra 9 (12 px = 9 pt, en pantalla y en papel).
// - Un tope de caracteres por línea, el mismo en pantalla y en la hoja:
//   al llegar al tope no se escribe más en esa línea. Lo pegado que se
//   pasa se parte solo en líneas, por palabras.
// - La casilla crece con sus líneas, sin barra propia: crece la fila.
// - En la base se guarda el texto sin los puntos, una tarea por línea.

/** Las tareas escritas, una por línea con su punto (solo lectura y hoja). */
export function LineasDeTareas({ valor }: { readonly valor: string }) {
  const lineas = aLineas(valor.trim()).filter((l) => l.trim());
  return (
    <>
      {lineas.map((l, i) => (
        <span key={i} className="block">
          {BALA}
          {l.trim()}
        </span>
      ))}
    </>
  );
}

export function ListaDeTareas({
  valor,
  tope,
  largoMax,
  etiqueta,
  placeholder,
  className,
  filasMinimas = 1,
  alCambiar,
  alEnfocar,
  alSalir,
  alEscape,
}: {
  readonly valor: string;
  readonly tope: number;
  readonly largoMax: number;
  readonly etiqueta: string;
  readonly placeholder: string;
  readonly className: string;
  readonly filasMinimas?: number;
  readonly alCambiar: (v: string) => void;
  readonly alEnfocar: () => void;
  readonly alSalir: () => void;
  readonly alEscape: () => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const cursor = useRef<number | null>(null);
  const [enfocada, setEnfocada] = useState(false);
  const pegando = useRef(false);
  const [, volverAPintar] = useReducer((n: number) => n + 1, 0);
  // Vacía y sin foco se ve el texto de ayuda; al entrar aparece el punto.
  const texto = !enfocada && valor === "" ? "" : aPantalla(valor);

  // Crece con sus líneas (sin barra propia) y deja el cursor donde va.
  useLayoutEffect(() => {
    const t = ref.current;
    if (!t) return;
    t.style.height = "auto";
    t.style.height = `${String(t.scrollHeight + 2)}px`;
    if (cursor.current != null && document.activeElement === t) {
      t.setSelectionRange(cursor.current, cursor.current);
      cursor.current = null;
    }
  });

  const poner = (pantalla: string, caret: number | null) => {
    let v = desdePantalla(pantalla);
    if (aLineas(v).some((l) => l.length > tope)) {
      v = aLineas(v)
        .flatMap((l) => (l.length > tope ? partirLinea(l, tope) : [l]))
        .join("\n");
      caret = null;
    }
    if (v.length > largoMax) return;
    cursor.current = caret;
    alCambiar(v);
  };

  // Lo que entra sin tecla (autocompletar, dictado) también respeta el
  // tope: si alarga una línea más allá, no entra (borrar siempre se puede,
  // aunque una línea vieja venga más larga). Solo lo PEGADO se parte en
  // líneas, por palabras.
  const alCambiarTexto = (e: ChangeEvent<HTMLTextAreaElement>) => {
    const raw = e.target.value;
    const pego = pegando.current;
    pegando.current = false;
    const pasa = aLineas(desdePantalla(raw)).some((l) => l.length > tope);
    if (pasa && !pego && raw.length > texto.length) {
      cursor.current = Math.max(
        0,
        e.target.selectionStart - (raw.length - texto.length),
      );
      volverAPintar();
      return;
    }
    poner(raw, null);
  };

  const linea = (pos: number) => {
    const inicio = texto.lastIndexOf("\n", pos - 1) + 1;
    const fin = texto.indexOf("\n", pos);
    return { inicio, fin: fin === -1 ? texto.length : fin };
  };

  const alTeclear = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const t = e.currentTarget;
    const pos = t.selectionStart;
    const junto = pos === t.selectionEnd;
    const { inicio, fin } = linea(pos);
    const contenido = inicio + BALA.length;
    if (e.key === "Escape") {
      alEscape();
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      poner(
        texto.slice(0, pos) + "\n" + BALA + texto.slice(t.selectionEnd),
        pos + 1 + BALA.length,
      );
      return;
    }
    if (e.key === "Backspace" && junto && pos <= contenido && inicio > 0) {
      // Junto al punto: la línea sube a la de arriba (si cabe).
      e.preventDefault();
      const arriba = linea(inicio - 1);
      const largoArriba = inicio - 1 - (arriba.inicio + BALA.length);
      if (largoArriba + (fin - contenido) > tope) return;
      poner(texto.slice(0, inicio - 1) + texto.slice(contenido), inicio - 1);
      return;
    }
    if (e.key === "Backspace" && junto && pos <= contenido) {
      e.preventDefault(); // el punto de la primera línea no se borra
      return;
    }
    if (e.key === "Delete" && junto && pos === fin && fin < texto.length) {
      // Al final de la línea: la de abajo sube (si cabe).
      e.preventDefault();
      const abajo = linea(fin + 1);
      const largoAbajo = abajo.fin - (abajo.inicio + BALA.length);
      if (fin - contenido + largoAbajo > tope) return;
      poner(texto.slice(0, fin) + texto.slice(fin + 1 + BALA.length), fin);
      return;
    }
    // El tope: en una línea llena no se escribe más (se sigue con Enter).
    const escribe = e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey;
    if (escribe && junto && fin - contenido >= tope) e.preventDefault();
  };

  return (
    <textarea
      ref={ref}
      value={texto}
      rows={filasMinimas}
      aria-label={etiqueta}
      placeholder={placeholder}
      spellCheck
      onFocus={() => {
        setEnfocada(true);
        alEnfocar();
        if (valor === "") cursor.current = BALA.length;
      }}
      onBlur={() => {
        setEnfocada(false);
        alSalir();
      }}
      onKeyDown={alTeclear}
      // El cursor nunca queda dentro del punto: lo escrito iría antes de él.
      onSelect={(e) => {
        const t = e.currentTarget;
        if (t.selectionStart !== t.selectionEnd) return;
        const { inicio } = linea(t.selectionStart);
        if (texto && t.selectionStart < inicio + BALA.length)
          t.setSelectionRange(inicio + BALA.length, inicio + BALA.length);
      }}
      onPaste={() => (pegando.current = true)}
      onChange={alCambiarTexto}
      className={`block w-full resize-none overflow-hidden whitespace-pre-wrap text-[12px] leading-[1.35] ${className}`}
    />
  );
}
