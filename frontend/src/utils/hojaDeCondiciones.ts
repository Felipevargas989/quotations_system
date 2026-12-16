// LA HOJA «CONDICIONES DE LA RESERVA» (Felipe, 16-12-2026, migración 252):
// "quiero que todas las cotizaciones traigan esta hoja (…) si no, quedan
// muchas cosas abiertas, como no dichas". Va al final de la cotización, en
// hoja propia, y es parte íntegra de ella. El texto es de cada empresa
// (Configuración de empresa); sin puntos escritos, la hoja no sale. La arma
// `buildQuotationPrintDoc`, así que sale igual en el visor, la impresión, el
// PDF del correo y el portal.
import type {
  CondicionesDeLaReserva,
  PuntoDeCondiciones,
} from "../types/companies.types";

const esc = (s: string) =>
  String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

/** Sin lo que quedó vacío; null si no hay ningún punto. */
export const condicionesEscritas = (
  c: CondicionesDeLaReserva | null | undefined,
): CondicionesDeLaReserva | null => {
  const limpio = (p?: PuntoDeCondiciones | null) => ({
    titulo: (p?.titulo || "").trim(),
    texto: (p?.texto || "").trim(),
  });
  const conAlgo = (p: PuntoDeCondiciones) => !!(p.titulo || p.texto);
  const puntos = (c?.puntos || []).map(limpio).filter(conAlgo);
  if (puntos.length === 0) return null;
  const cierre = limpio(c?.cierre);
  return { puntos, cierre: conAlgo(cierre) ? cierre : null };
};

export const cssDeCondiciones = (
  brandP: string,
  onBrandP: string,
  brandS: string | null,
) => `
    /* En pantalla, la segunda hoja va debajo de la primera; en papel,
       siempre empieza hoja nueva. */
    .qv-cond { margin-top:56px; break-before:page; page-break-before:always; }
    .qv-cond-cab { display:flex; justify-content:space-between; align-items:flex-end; border-bottom:3px solid ${brandP}; padding-bottom:12px; }
    .qv-cond-cab .tit { font-size:20px; font-weight:800; }
    .qv-cond-cab .ref { text-align:right; font-size:11px; color:#6b7280; }
    .qv-cond-cab .ref b { display:block; font-size:15px; color:${brandP}; }
    .qv-cond-intro { font-size:12px; line-height:1.5; color:#374151; margin:12px 0 8px; }
    .qv-cond-punto { display:flex; gap:13px; padding:8px 0; border-bottom:1px solid #eef0f2; break-inside:avoid; page-break-inside:avoid; }
    .qv-cond-punto .n { flex:0 0 22px; height:22px; line-height:22px; border-radius:50%; background:${brandP}; color:${onBrandP}; font-size:11px; font-weight:700; text-align:center; }
    .qv-cond-punto .t { font-size:12.5px; font-weight:700; }
    .qv-cond-punto .x { font-size:11.5px; line-height:1.45; color:#374151; margin-top:1px; white-space:pre-line; }
    .qv-cond-cierre { margin-top:16px; background:${brandS || "#f3f4f6"}; border-left:4px solid ${brandP}; border-radius:6px; padding:12px 16px; break-inside:avoid; page-break-inside:avoid; }
    .qv-cond-cierre .t { font-size:13px; font-weight:700; color:${brandP}; }
    .qv-cond-cierre .x { font-size:11.5px; line-height:1.5; margin-top:3px; white-space:pre-line; }
    @media print { .qv-cond { margin-top:0; } }
`;

export const hojaDeCondiciones = (
  condiciones: CondicionesDeLaReserva | null | undefined,
  numero: number,
): string => {
  const c = condicionesEscritas(condiciones);
  if (!c) return "";
  const textos = (p: PuntoDeCondiciones) =>
    `${p.titulo ? `<div class="t">${esc(p.titulo)}</div>` : ""}${p.texto ? `<div class="x">${esc(p.texto)}</div>` : ""}`;
  return `
      <div class="qv-cond">
        <div class="qv-cond-cab">
          <div class="tit">Condiciones de la reserva</div>
          <div class="ref"><b>N° ${numero}</b>Parte íntegra de la cotización</div>
        </div>
        <div class="qv-cond-intro">Estas condiciones forman parte de la cotización N° ${numero}. Al pagar el abono o enviar la orden de compra, el cliente declara conocerlas y las acepta.</div>
        ${c.puntos.map((p, i) => `<div class="qv-cond-punto"><div class="n">${i + 1}</div><div>${textos(p)}</div></div>`).join("")}
        ${c.cierre ? `<div class="qv-cond-cierre">${textos(c.cierre)}</div>` : ""}
      </div>`;
};
