import { cssDelCirculoDeMarca } from "./circuloDeMarca";

// EL FORMATO DE LA HOJA DEL PLAN DEL DÍA (Felipe, 14-12-2026: «me gusta más
// el formato A, es como más acorde a los demás fichas»). El mismo lenguaje
// de la Ficha de Cocina: el logo y la raya del color de la marca arriba,
// los datos del día, los títulos de sección con su línea y cada cargo en
// una franja suave. Los colores son los de la empresa, nunca fijos.
// Estas reglas viven SOLO en la hoja: la pantalla no cambia.

export interface MarcaDeLaHoja {
  readonly primary?: string | null;
  readonly secondary?: string | null;
}

const hex = (c?: string | null) =>
  c && /^#[0-9a-fA-F]{6}$/.test(c) ? c : null;

/** Negro o blanco, lo que se lea mejor encima de ese color. */
const letraSobre = (color: string) => {
  const n = parseInt(color.slice(1), 16);
  const luz =
    (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) /
    255;
  return luz > 0.6 ? "#111827" : "#ffffff";
};

export function estiloDeLaHoja(marca: MarcaDeLaHoja = {}): string {
  const fuerte = hex(marca.primary) ?? "#1e3a8a";
  const suave = hex(marca.secondary) ?? "#eef2ff";
  return `
  .hj-head { display:flex; justify-content:space-between; align-items:flex-end; border-bottom:3px solid ${fuerte}; padding-bottom:12px; }
  .hj-marca { display:flex; gap:12px; align-items:center; }
  ${cssDelCirculoDeMarca(".hj-logo", 56, fuerte, letraSobre(fuerte))}
  .hj-empresa { font-size:17px; font-weight:700; color:#111827; }
  .hj-chico { font-size:11px; color:#6b7280; }
  .hj-folio { text-align:right; white-space:nowrap; }
  .hj-tipo { font-size:11px; font-weight:800; letter-spacing:2px; text-transform:uppercase; color:${fuerte}; }
  .hj-fecha { font-size:22px; font-weight:800; line-height:1.2; color:#111827; }
  .hj-datos { display:flex; gap:40px; padding:10px 0; border-bottom:1px solid #e5e7eb; margin-bottom:14px; }
  .hj-valor { font-size:16px; font-weight:800; color:${fuerte}; }
  .hj-valor.falta { color:#b45309; }
  .hoja .hj-seccion, .hoja [data-tareas-generales] h5 { display:flex; align-items:center; gap:8px; margin:0 0 6px; font-size:11px; font-weight:800; letter-spacing:1.6px; text-transform:uppercase; color:${fuerte}; }
  .hoja .hj-seccion::after, .hoja [data-tareas-generales] h5::after { content:""; flex:1; border-top:1px solid #e5e7eb; }
  .hj-eventos { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:3px 28px; font-size:12.5px; color:#1f2937; }
  .hj-evento { display:flex; gap:8px; }
  .hj-evento b { font-weight:700; color:${fuerte}; }
  .hj-evento .cliente { flex:1; min-width:0; overflow-wrap:anywhere; }
  .hj-evento .cuantos { white-space:nowrap; color:#6b7280; }
  .hoja table[data-tabla-gente] thead tr { color:#6b7280; text-transform:none; border-bottom:1px solid #d1d5db; }
  .hoja [data-franja-cargo] { background:${suave}; border-radius:6px; padding:4px 10px; }
  .hoja [data-franja-cargo] > span { color:#374151; }
  .hoja [data-franja-cargo] > span:first-child { margin-right:auto; font-size:12px; font-weight:800; letter-spacing:.6px; text-transform:uppercase; color:${letraSobre(suave) === "#ffffff" ? "#ffffff" : fuerte}; }
  .hoja table[data-tabla-gente] th { font-size:11px; }
  /* 12 px: en sus 34 mm cabe «Scarlette Navarrete» en una línea. */
  .hoja td[data-hoja-col="persona"] { font-size:12px; line-height:20px; font-weight:600; letter-spacing:-.1px; }
  .hoja [data-tareas-generales] > div[data-solo-hoja] { background:#fffbeb; border-color:#fde68a; border-radius:8px; }
  .hoja [data-numero-evento] { color:${fuerte}; }`;
}
