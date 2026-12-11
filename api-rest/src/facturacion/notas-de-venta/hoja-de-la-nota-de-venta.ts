import {
  escapar,
  rutConPuntos,
  type EmisorDeLaProForma,
} from '../pro-forma/hoja-de-la-pro-forma';

/**
 * LA HOJA DE LA NOTA DE VENTA (doc 19 §9.84; Felipe, 11-12-2026: *"igual
 * como si fuese una factura, con el mismo detalle, mismo todo, pero sin la
 * formalidad"*).
 *
 * Lo que se marcó «No emitir» («Ya está facturado») en Eventos, Cabañas o
 * Recepción se ve abajo, en «Emitidos», como una nota de venta: un PDF por
 * si hay que mandarlo, antes de la factura o en vez de ella. Una página A4
 * con el aspecto de la pro forma (§9.63), en índigo: el emisor de «Mi
 * empresa» con su logo, el destinatario, el detalle, las referencias y SOLO
 * el total con IVA (sin neto ni IVA desglosados: no es un documento
 * tributario). Dice arriba y abajo «NOTA DE VENTA · documento sin validez
 * tributaria · no es una factura ni una boleta», y el recuadro dice «sin
 * folio · sin timbre del SII». Todo va escapado.
 */

export interface LineaDeLaNotaDeVenta {
  descripcion: string;
  cantidad: number;
  /** Precio unitario con IVA. */
  precio: number;
  /** Total de la línea con IVA. */
  total: number;
}

export interface NotaDeVentaParaImprimir {
  emisor: EmisorDeLaProForma;
  /** «Evento #688», «Cabaña 4 · reserva 51234», «Recepción». */
  que: string;
  /** La fecha de la fila (AAAA-MM-DD): del evento, la llegada o el pedido. */
  fecha: string;
  /** «Crédito 30 días», «Contado · Débito»; nulo si no se sabe. */
  condicion: string | null;
  destinatario: {
    nombre: string | null;
    rut: string | null;
    giro?: string | null;
    direccion?: string | null;
    comuna?: string | null;
    ciudad?: string | null;
  };
  lineas: LineaDeLaNotaDeVenta[];
  /** «Orden de compra N° 7781 · 20-11-2026». */
  referencias: string[];
  observaciones: string[];
  total: number;
  /** Cuándo se generó (AAAA-MM-DD). */
  hoy: string;
}

export const LEYENDA_DE_LA_NOTA_DE_VENTA =
  'NOTA DE VENTA · documento sin validez tributaria · no es una factura ni una boleta';

const pesos = (n: number) => `$${Math.round(n).toLocaleString('es-CL')}`;

export const fechaDeLaHoja = (f: string) => {
  const [a, m, d] = f.slice(0, 10).split('-');
  return `${d}-${m}-${a}`;
};

const dato = (titulo: string, valor: string | null | undefined) =>
  `<div class="dato"><span>${escapar(titulo)}</span>${escapar(valor) || '—'}</div>`;

export function hojaDeLaNotaDeVenta(d: NotaDeVentaParaImprimir): string {
  const e = d.emisor;
  const r = d.destinatario;
  const lugar = [e.direccion, e.comuna, e.region].filter(Boolean).join(', ');
  const contacto = [e.telefono, e.correo, e.sitio_web]
    .filter(Boolean)
    .join(' · ');
  const filas = d.lineas
    .map(
      (l) => `<tr>
        <td>${escapar(l.descripcion)}</td>
        <td class="num">${escapar(l.cantidad.toLocaleString('es-CL'))}</td>
        <td class="num">${pesos(l.precio)}</td>
        <td class="num">${pesos(l.total)}</td>
      </tr>`,
    )
    .join('');
  const observaciones = d.observaciones.filter((o) => o.trim());

  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Nota de venta</title>
<style>
  @page { size: A4; margin: 14mm 14mm 16mm; }
  * { box-sizing: border-box; }
  body { font-family: Helvetica, Arial, sans-serif; color: #1f2937; font-size: 10.5px; margin: 0; }
  .banda { background: #e0e7ff; border: 1.5px solid #6366f1; color: #3730a3; font-weight: 700;
    text-align: center; padding: 6px; border-radius: 6px; letter-spacing: .3px; font-size: 11px; }
  header { display: flex; justify-content: space-between; gap: 16px; margin: 14px 0 12px; }
  .emisor { display: flex; gap: 12px; align-items: flex-start; }
  .emisor img { max-height: 58px; max-width: 120px; object-fit: contain; }
  .emisor h1 { font-size: 15px; margin: 0 0 3px; color: #111827; }
  .emisor p { margin: 1px 0; color: #4b5563; }
  .recuadro { border: 2px solid #6366f1; border-radius: 8px; padding: 8px 14px; text-align: center;
    min-width: 190px; color: #3730a3; }
  .recuadro .rut { font-weight: 700; color: #111827; }
  .recuadro .grande { font-size: 18px; font-weight: 800; letter-spacing: 1px; margin: 3px 0; }
  .recuadro .chico { font-size: 9px; color: #6366f1; }
  section { margin-top: 10px; }
  h2 { font-size: 10px; text-transform: uppercase; letter-spacing: .6px; color: #4338ca;
    border-bottom: 1px solid #e0e7ff; padding-bottom: 3px; margin: 0 0 6px; }
  .grilla { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px 14px; }
  .grilla .ancho { grid-column: span 3; } .grilla .medio { grid-column: span 2; }
  .dato span { display: block; color: #6b7280; font-size: 8.5px; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-weight: 600; color: #6b7280; font-size: 9px; border-bottom: 1px solid #e5e7eb; padding: 4px 4px; }
  td { padding: 5px 4px; border-bottom: 1px solid #f3f4f6; vertical-align: top; }
  .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  ul { margin: 0; padding-left: 16px; }
  .pie { display: flex; justify-content: space-between; gap: 16px; align-items: flex-start; margin-top: 10px; }
  .obs { flex: 1; color: #374151; }
  .obs p { margin: 2px 0; }
  .total { width: 240px; border: 1px solid #e5e7eb; border-radius: 6px; padding: 8px 10px;
    display: flex; justify-content: space-between; font-weight: 800; font-size: 13px; }
  .aviso { margin-top: 14px; color: #6b7280; font-size: 8.5px; text-align: center; }
</style></head>
<body>
  <div class="banda">${LEYENDA_DE_LA_NOTA_DE_VENTA}</div>
  <header>
    <div class="emisor">
      ${e.logo ? `<img src="${escapar(e.logo)}" alt="">` : ''}
      <div>
        <h1>${escapar(e.razon_social)}</h1>
        ${e.giro ? `<p>${escapar(e.giro)}</p>` : ''}
        ${lugar ? `<p>${escapar(lugar)}</p>` : ''}
        ${contacto ? `<p>${escapar(contacto)}</p>` : ''}
      </div>
    </div>
    <div class="recuadro">
      ${e.rut ? `<div class="rut">R.U.T. ${escapar(rutConPuntos(e.rut))}</div>` : ''}
      <div class="grande">NOTA DE VENTA</div>
      <div>${escapar(d.que)}</div>
      <div class="chico">Sin folio · sin timbre del SII</div>
    </div>
  </header>

  <section>
    <h2>Señor(es)</h2>
    <div class="grilla">
      <div class="medio">${dato('Nombre o razón social', r.nombre)}</div>
      ${dato('RUT', r.rut ? rutConPuntos(r.rut) : null)}
      ${r.giro ? `<div class="medio">${dato('Giro', r.giro)}</div>` : ''}
      ${r.direccion ? dato('Dirección', r.direccion) : ''}
      ${r.comuna ? dato('Comuna', r.comuna) : ''}
      ${r.ciudad ? dato('Ciudad', r.ciudad) : ''}
      ${dato('Fecha', fechaDeLaHoja(d.fecha))}
      ${d.condicion ? dato('Condición de pago', d.condicion) : ''}
    </div>
  </section>

  <section>
    <h2>Detalle</h2>
    <table>
      <thead><tr>
        <th>Descripción</th><th class="num">Cantidad</th><th class="num">Precio c/IVA</th><th class="num">Total c/IVA</th>
      </tr></thead>
      <tbody>${filas}</tbody>
    </table>
  </section>

  ${
    d.referencias.length
      ? `<section><h2>Referencias</h2><ul>${d.referencias
          .map((x) => `<li>${escapar(x)}</li>`)
          .join('')}</ul></section>`
      : ''
  }

  <div class="pie">
    <div class="obs">
      ${observaciones.length ? `<h2>Observaciones</h2>${observaciones.map((o) => `<p>${escapar(o)}</p>`).join('')}` : ''}
    </div>
    <div class="total"><span>Total (IVA incluido)</span><span class="num">${pesos(d.total)}</span></div>
  </div>

  <p class="aviso">Generada por Eventia el ${fechaDeLaHoja(d.hoy)}. Si se necesita, la factura o la boleta electrónica se emite aparte, con su folio y el timbre del SII.</p>
  <div class="banda" style="margin-top:8px">${LEYENDA_DE_LA_NOTA_DE_VENTA}</div>
</body></html>`;
}
