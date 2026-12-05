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
  cabe,
  envolver,
  leerPantalla,
  partirTarea,
  posEnPantalla,
  SANGRIA,
  SANGRIA_DURA,
} from "./tareasEnLineas";

// LAS TAREAS COMO LISTA DE PUNTOS (Felipe, 05-12-2026, doc 10 §21):
// «si yo aprieto Enter, me debería agregar un punto o algo y agrandar la
// fila… si en el resto es 11, acá sea 9…» y «recuerda que el máximo de
// texto son 2 líneas de 22 caracteres».
//
// - Cada tarea empieza con «•» y ocupa hasta 2 líneas de 22 (44 en total).
//   La 2.ª línea sigue la misma tarea, con sangría bajo el texto y sin
//   punto nuevo; el corte va por palabras. Llena, no entra nada más: se
//   sigue con Enter, que abre otra tarea con su punto (no guarda).
// - Borrar al lado del punto junta la tarea con la de arriba (si cabe; y si
//   está vacía, la quita). Se guarda al salir de la casilla.
// - Letra 9 (12 px = 9 pt, en pantalla y en papel).
// - Lo pegado que no cabe se parte solo en tareas, por palabras.
// - La casilla crece con sus líneas, sin barra propia: crece la fila.
// - En la base se guarda el texto sin los puntos, una tarea por línea.

/** Las tareas escritas, cada una con su punto y su 2.ª línea con sangría,
 *  cortadas igual que en la casilla (solo lectura y hoja). */
export function LineasDeTareas({ valor }: { readonly valor: string }) {
  const tareas = aLineas(valor.trim())
    .map((l) => l.trim())
    .filter(Boolean);
  return (
    <>
      {tareas.flatMap((t, i) =>
        envolver(t).map((s, k) => (
          <span
            key={`${String(i)}-${String(k)}`}
            className="block whitespace-pre-wrap"
          >
            {k === 0 ? BALA : s.dura ? SANGRIA_DURA : SANGRIA}
            {s.texto}
          </span>
        )),
      )}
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
  const tareas = aLineas(valor);
  // Vacía y sin foco se ve el texto de ayuda; al entrar aparece el punto.
  const texto = !enfocada && valor === "" ? "" : aPantalla(tareas, tope);
  const caben = (ts: readonly string[]) => ts.every((t) => cabe(t, tope));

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

  /** Deja las tareas y el cursor en el carácter `off` de la tarea `i`. */
  const poner = (ts: string[], i: number | null, off = 0) => {
    const v = ts.join("\n");
    if (v.length > largoMax) return;
    cursor.current = i == null ? null : posEnPantalla(ts, i, off, tope);
    alCambiar(v);
    volverAPintar(); // el cursor se acomoda aunque el texto no cambie
  };

  // Todo lo escrito pasa por aquí: se lee la casilla en tareas y se vuelve
  // a cortar. Si una tarea no cabe, no entra (autocompletar, dictado). Solo
  // lo PEGADO se parte en tareas, por palabras.
  const alCambiarTexto = (e: ChangeEvent<HTMLTextAreaElement>) => {
    const raw = e.target.value;
    const pego = pegando.current;
    pegando.current = false;
    const leido = leerPantalla(raw, e.target.selectionStart);
    if (caben(leido.tareas)) {
      poner(leido.tareas, leido.i, leido.off);
      return;
    }
    if (!pego) {
      cursor.current = Math.max(
        0,
        e.target.selectionStart - (raw.length - texto.length),
      );
      volverAPintar();
      return;
    }
    poner(
      leido.tareas.flatMap((t) => (cabe(t, tope) ? [t] : partirTarea(t, tope))),
      null,
    );
  };

  const linea = (pos: number) => {
    const inicio = texto.lastIndexOf("\n", pos - 1) + 1;
    const fin = texto.indexOf("\n", pos);
    return { inicio, fin: fin === -1 ? texto.length : fin };
  };
  /** La línea es la 2.ª de una tarea (empieza con sangría, no con «•»). */
  const esSegunda = (inicio: number) => texto[inicio] === SANGRIA[0];

  const alTeclear = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const t = e.currentTarget;
    const pos = t.selectionStart;
    const hasta = t.selectionEnd;
    const junto = pos === hasta;
    const { inicio, fin } = linea(pos);
    const contenido = inicio + BALA.length;
    if (e.key === "Escape") {
      alEscape();
      return;
    }
    if (e.key === "Enter") {
      // Otra tarea con su punto, desde el cursor.
      e.preventDefault();
      const {
        tareas: ts,
        i,
        off,
      } = leerPantalla(texto.slice(0, pos) + texto.slice(hasta), pos);
      const actual = ts[i];
      ts.splice(
        i,
        1,
        actual.slice(0, off).trimEnd(),
        actual.slice(off).trimStart(),
      );
      if (caben(ts)) poner(ts, i + 1, 0);
      return;
    }
    const { tareas: ts, i, off } = leerPantalla(texto, pos);
    if (e.key === "Backspace" && junto && pos <= contenido) {
      e.preventDefault();
      if (esSegunda(inicio)) {
        // Al inicio de la 2.ª línea: se borra lo que la separa de la 1.ª.
        ts[i] = ts[i].slice(0, off - 1) + ts[i].slice(off);
        if (caben(ts)) poner(ts, i, off - 1);
        return;
      }
      if (i === 0) return; // el punto de la primera tarea no se borra
      // Junto al punto: la tarea sube a la de arriba (si cabe).
      const largoArriba = ts[i - 1].length;
      ts.splice(i - 1, 2, ts[i - 1] + ts[i]);
      if (caben(ts)) poner(ts, i - 1, largoArriba);
      return;
    }
    if (e.key === "Delete" && junto && pos === fin && fin < texto.length) {
      e.preventDefault();
      if (esSegunda(fin + 1)) {
        // Al final de la 1.ª línea: la 2.ª sube.
        ts[i] = ts[i].slice(0, off) + ts[i].slice(off + 1);
      } else {
        // Al final de la tarea: la de abajo sube (si cabe).
        ts.splice(i, 2, ts[i] + ts[i + 1]);
      }
      if (caben(ts)) poner(ts, i, off);
      return;
    }
    // El tope: si con la letra la tarea no cabe, no se escribe (se sigue
    // con Enter en una tarea nueva).
    const escribe = e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey;
    if (
      escribe &&
      !caben(
        leerPantalla(texto.slice(0, pos) + e.key + texto.slice(hasta), pos + 1)
          .tareas,
      )
    )
      e.preventDefault();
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
      // Mínimo 180 px: caben las 22 letras de una línea (154 px hasta en
      // MAYÚSCULAS) más el punto y el borde, y el navegador no la parte.
      className={`block w-full min-w-[180px] resize-none overflow-hidden whitespace-pre-wrap text-[12px] leading-[1.35] ${className}`}
    />
  );
}
