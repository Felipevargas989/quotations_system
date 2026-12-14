// IMPRIMIR UN PEDAZO DE LA PANTALLA COMO HOJA (23-11-2026)
//
// Nació para el resumen del día de Planificación. Copia lo que se ve, con
// los mismos estilos de la app, en una pestaña limpia y abre SOLA la
// ventana de imprimir / guardar como PDF, igual que la cotización, sin
// botón de por medio (Felipe, 23-11-2026: "se pasa distinto, como que me
// abre otra hoja y me hace apretar otro botón"). El título de la pestaña
// es el nombre con que se guarda el PDF.
//
// - Lo marcado con `data-no-imprimir` (botones, la ✕) no va.
// - Lo marcado con `data-dinero` tampoco: la hoja sale sin montos, porque
//   anda de mano en mano (Felipe, 23-11-2026: "puede ser sin dinero, me
//   preocupa que alguien más lo vea").
// - Los campos se cambian por su valor escrito: el HTML de un <input> no
//   trae lo que se tecleó, y la hora del servicio salía vacía.
// - Los botones que quedan (ej: un nombre que abre algo) van como texto.
// - Lo marcado con `data-solo-hoja` (escondido con `hidden` en pantalla)
//   aparece solo en la hoja: lo escrito en las tareas (doc 10 §21), «Llegó»
//   (Felipe, 28-11-2026) y los eventos del día en una línea (doc 10 §25).
// - Lo marcado con `data-bloque-hoja` salta entero a la hoja siguiente si
//   no cabe (05-12-2026; desde el 10-12-2026, cada cargo con su gente).

import { estiloDeLaHoja, type MarcaDeLaHoja } from "./estiloDeLaHoja";

const escapar = (t: string) =>
  t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** El HTML de la hoja: lo que se ve, sin controles. Aparte para probarlo. */
export function cuerpoDeLaHoja(nodo: HTMLElement): string {
  const copia = nodo.cloneNode(true) as HTMLElement;
  const originales = nodo.querySelectorAll("input, textarea, select");
  copia.querySelectorAll("input, textarea, select").forEach((campo, i) => {
    const original = originales[i] as HTMLInputElement | undefined;
    const valor = original?.value ?? "";
    const texto = document.createElement("span");
    texto.textContent = valor || "—";
    texto.className = "font-medium";
    campo.replaceWith(texto);
  });
  copia
    .querySelectorAll("[data-no-imprimir], [data-dinero]")
    .forEach((n) => n.remove());
  // Lo que es SOLO de la hoja (las tareas, «Llegó», el evento como texto;
  // 28-11-2026) vive escondido en la pantalla y aparece acá.
  copia
    .querySelectorAll("[data-solo-hoja]")
    .forEach((n) => n.classList.remove("hidden"));
  // Una celda que cruza la tabla entera (el título de cada cargo) cruza
  // las columnas que QUEDAN en la hoja, que no son las de la pantalla.
  copia
    .querySelectorAll<HTMLTableCellElement>("td[data-ancho-completo]")
    .forEach((celda) => {
      const columnas = celda
        .closest("table")
        ?.querySelectorAll("thead tr:first-child > th").length;
      if (columnas) celda.colSpan = columnas;
    });
  copia.querySelectorAll("button").forEach((b) => {
    const texto = document.createElement("span");
    texto.innerHTML = b.innerHTML;
    texto.className = b.className;
    b.replaceWith(texto);
  });
  return copia.outerHTML;
}

/** Abre la hoja en una pestaña nueva, lista para imprimir o guardar en PDF. */
export function imprimirHoja(
  nodo: HTMLElement,
  titulo: string,
  marca?: MarcaDeLaHoja,
) {
  // Los mismos estilos de la app (Tailwind ya armado), para que la hoja se
  // vea igual que la pantalla.
  const estilos = [
    ...document.querySelectorAll('link[rel="stylesheet"], style'),
  ]
    .map((n) => {
      if (n instanceof HTMLLinkElement)
        return `<link rel="stylesheet" href="${n.href}">`;
      return n.outerHTML;
    })
    .join("\n");
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8">
<title>${escapar(titulo)}</title>
${estilos}
<style>
  body { background:#fff; padding:24px; }
  /* Los colores de cada tabla también en papel y en PDF. */
  * { -webkit-print-color-adjust:exact; print-color-adjust:exact; }
  /* Que salga TODO, aunque sean varias hojas (Felipe, 28-11-2026: el
     sábado 28 la tabla de planta saltaba entera a otra hoja y su título
     quedaba solo, con la página en blanco abajo). Las tablas se pueden
     partir; las filas no; el encabezado se repite en cada hoja, y el
     título de una tabla nunca queda solo al pie. */
  tr { break-inside:avoid; page-break-inside:avoid; }
  thead { display:table-header-group; }
  [data-titulo-hoja] { break-after:avoid; page-break-after:avoid; }
  /* Los bloques saltan enteros (Felipe, 05-12-2026): desde el 10-12-2026,
     cada cargo con su gente (doc 10 §25). Solo un bloque más largo que una hoja
     se parte, con los títulos de columna repetidos arriba. */
  [data-bloque-hoja] { break-inside:avoid; page-break-inside:avoid; }
  /* LA TABLA DE GENTE CON ANCHOS FIJOS (05-12-2026): sin esto el papel
     apretaba las tareas a ~3 cm y cada línea bajaba a dos renglones. Las
     dos columnas de tarea quedan de 48 mm (en carta: 192 mm útiles), donde
     caben las 22 letras de cada línea (TOPE_TAREA), también en mayúsculas.
     El nombre, si es muy largo, baja de renglón: nunca pisa al horario. */
  table[data-tabla-gente] { table-layout:fixed; width:100%; }
  /* Desde el 10-12-2026 (doc 10 §25) el cargo es el título de cada grupo
     y su columna pasa a ser la del evento («#703»): 13 mm. La persona se
     queda con lo que sobra (~34 mm). */
  th[data-hoja-col="evento"] { width:13mm; }
  th[data-hoja-col="horario"] { width:23mm; white-space:nowrap; }
  th[data-hoja-col="colacion"] { width:15mm; padding-right:1mm; }
  th[data-hoja-col="tarea"] { width:48mm; }
  th[data-hoja-col="llego"] { width:11mm; }
  td[data-hoja-col="horario"] { white-space:nowrap; }
  td[data-hoja-col="persona"] { white-space:normal; }
  /* Las tareas AM y PM con su raya: lo vacío se escribe a mano. */
  td[data-celda-tarea] { border-left:1px dashed #d1d5db; }
  /* El formato de la casa, con los colores de la empresa (14-12-2026). */
  ${estiloDeLaHoja(marca)}
  /* La hoja usa todo el ancho del papel, sin el marco de la pantalla. */
  .hoja > * { border:0 !important; border-radius:0 !important;
    padding:0 !important; width:100% !important; max-width:none !important; }
  @media print {
    /* Hoja carta (Felipe, 05-12-2026: «hoja en carta»). */
    @page { size:letter portrait; margin:12mm; }
    body { padding:0; }
  }
</style></head><body>
<main class="hoja">${cuerpoDeLaHoja(nodo)}</main>
<script>
  // Un bloque más alto que una hoja entera no puede saltar entero: ese sí
  // se parte, empezando donde va, en vez de dejar la hoja anterior en
  // blanco (05-12-2026). Se mide al ancho útil del papel.
  function partirLosMuyLargos() {
    var alto = (279.4 - 24) * 96 / 25.4;
    var main = document.querySelector("main");
    main.style.width = "191.9mm";
    document.querySelectorAll("[data-bloque-hoja]").forEach(function (b) {
      if (b.getBoundingClientRect().height > alto) b.style.breakInside = "auto";
    });
    main.style.width = "";
  }
  // Cuando cargaron los estilos, el diálogo de imprimir solo, una vez.
  window.addEventListener("load", function () { setTimeout(function () { partirLosMuyLargos(); window.print(); }, 150); });
</script>
</body></html>`;
  const win = window.open("", "_blank");
  if (!win) return;
  win.document.write(html);
  win.document.close();
}
