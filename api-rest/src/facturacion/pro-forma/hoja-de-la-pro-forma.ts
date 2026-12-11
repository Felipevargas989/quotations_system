import { valorDeLaLinea } from '../archivo/comun';
import type { Montos } from '../archivo/montos';
import { nombreDeReferencia, type DtePedido } from '../facturas/borrador';
import type { PagoDeLaFactura } from '../facturas/pago-de-la-factura';

/**
 * LA HOJA DE LA PRO FORMA (doc 19 §9.63; Felipe, 02-12-2026: muchos
 * clientes piden ver la factura antes de que se emita, para aprobarla o
 * para sacar la orden de compra).
 *
 * Una página A4 con el aspecto de una factura, armada SOLO con lo que ya
 * revisó el motor para la vista previa: el pedido (lo corregido en pantalla
 * incluido) y su revisión (`revisarDte`: los montos, la condición de pago,
 * las observaciones). No hay un segundo cálculo: el total de cada línea es
 * el mismo `valorDeLaLinea` del archivo, y el neto, el IVA y el total son
 * los de la revisión.
 *
 * Lo que la separa de una factura, a la vista: la banda ámbar «PRO FORMA ·
 * documento sin validez tributaria · no es una factura» arriba y abajo, la
 * marca de agua, y el recuadro sin folio ni timbre. Los precios van con IVA
 * (la regla de la casa), como en la pantalla.
 */

export interface EmisorDeLaProForma {
  razon_social: string | null;
  rut: string | null;
  giro: string | null;
  direccion: string | null;
  comuna: string | null;
  region: string | null;
  telefono: string | null;
  correo: string | null;
  sitio_web: string | null;
  /** El logo como `data:` (la hoja no sale a internet al imprimirse). */
  logo: string | null;
}

export interface DatosDeLaProForma {
  emisor: EmisorDeLaProForma;
  pedida: DtePedido;
  vista: {
    montos: Montos | null;
    pago: PagoDeLaFactura | null;
    observaciones: string[];
  };
  /** La fecha de emisión con que saldría (AAAA-MM-DD). */
  fecha: string;
  /** Cuándo se generó (AAAA-MM-DD). */
  hoy: string;
  evento: { numero: number; tipoDeEvento?: string | null } | null;
}

export const LEYENDA =
  'PRO FORMA · documento sin validez tributaria · no es una factura';

export const escapar = (t: string | number | null | undefined) =>
  String(t ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const pesos = (n: number) => `$${Math.round(n).toLocaleString('es-CL')}`;

const fecha = (f: string) => {
  const [a, m, d] = f.slice(0, 10).split('-');
  return `${d}-${m}-${a}`;
};

/** «77701305K» o «77.701.305-K» → «77.701.305-K». */
export const rutConPuntos = (rut: string | null | undefined) => {
  const limpio = (rut ?? '').replace(/[^0-9kK]/g, '').toUpperCase();
  if (limpio.length < 2) return rut ?? '';
  const cuerpo = limpio.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${cuerpo}-${limpio.slice(-1)}`;
};

const condicion = (pago: PagoDeLaFactura | null) =>
  !pago || pago.forma === 1 || !pago.vencimiento
    ? 'Contado'
    : `Crédito ${pago.dias} días · vence ${fecha(pago.vencimiento)}`;

const dato = (titulo: string, valor: string | null | undefined) =>
  `<div class="dato"><span>${escapar(titulo)}</span>${escapar(valor) || '—'}</div>`;

export function hojaDeLaProForma(d: DatosDeLaProForma): string {
  const factura = d.pedida.tipo === 33;
  const e = d.emisor;
  const r = d.pedida.receptor;
  const conDescuento = d.pedida.lineas.some((l) => !!l.descuento);
  const montos = d.vista.montos;
  const lugar = [e.direccion, e.comuna, e.region].filter(Boolean).join(', ');
  const contacto = [e.telefono, e.correo, e.sitio_web]
    .filter(Boolean)
    .join(' · ');

  const filas = d.pedida.lineas
    .map(
      (l) => `<tr>
        <td>${escapar(l.descripcion)}${l.descripcion_larga ? `<div class="larga">${escapar(l.descripcion_larga)}</div>` : ''}</td>
        <td class="num">${escapar(l.cantidad.toLocaleString('es-CL'))}</td>
        <td class="num">${pesos(l.precio)}</td>
        ${conDescuento ? `<td class="num">${l.descuento ? `${escapar(l.descuento)} %` : ''}</td>` : ''}
        <td class="num">${pesos(valorDeLaLinea(l))}</td>
      </tr>`,
    )
    .join('');

  const referencias =
    factura && d.pedida.referencias.length
      ? `<section><h2>Referencias</h2><ul>${d.pedida.referencias
          .map(
            (x) =>
              `<li>${escapar(nombreDeReferencia(x.tipo))}${x.folio ? ` N° ${escapar(x.folio)}` : ''}${x.fecha ? ` · ${fecha(x.fecha)}` : ''}${x.razon ? ` · ${escapar(x.razon)}` : ''}</li>`,
          )
          .join('')}</ul></section>`
      : '';

  const observaciones = d.vista.observaciones.filter((o) => o.trim());

  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Pro forma</title>
<style>
  @page { size: A4; margin: 14mm 14mm 16mm; }
  * { box-sizing: border-box; }
  body { font-family: Helvetica, Arial, sans-serif; color: #1f2937; font-size: 10.5px; margin: 0; }
  .banda { background: #fef3c7; border: 1.5px solid #f59e0b; color: #92400e; font-weight: 700;
    text-align: center; padding: 6px; border-radius: 6px; letter-spacing: .3px; font-size: 11px; }
  .agua { position: fixed; top: 42%; left: 0; right: 0; text-align: center; transform: rotate(-28deg);
    font-size: 110px; font-weight: 800; color: rgba(245, 158, 11, .10); z-index: -1; letter-spacing: 6px; }
  header { display: flex; justify-content: space-between; gap: 16px; margin: 14px 0 12px; }
  .emisor { display: flex; gap: 12px; align-items: flex-start; }
  .emisor img { max-height: 58px; max-width: 120px; object-fit: contain; }
  .emisor h1 { font-size: 15px; margin: 0 0 3px; color: #111827; }
  .emisor p { margin: 1px 0; color: #4b5563; }
  .recuadro { border: 2px dashed #f59e0b; border-radius: 8px; padding: 8px 14px; text-align: center;
    min-width: 190px; color: #92400e; }
  .recuadro .rut { font-weight: 700; color: #111827; }
  .recuadro .grande { font-size: 20px; font-weight: 800; letter-spacing: 1px; margin: 3px 0; }
  .recuadro .chico { font-size: 9px; }
  section { margin-top: 10px; }
  h2 { font-size: 10px; text-transform: uppercase; letter-spacing: .6px; color: #1d4ed8;
    border-bottom: 1px solid #dbeafe; padding-bottom: 3px; margin: 0 0 6px; }
  .grilla { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px 14px; }
  .grilla .ancho { grid-column: span 3; } .grilla .medio { grid-column: span 2; }
  .dato span { display: block; color: #6b7280; font-size: 8.5px; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-weight: 600; color: #6b7280; font-size: 9px; border-bottom: 1px solid #e5e7eb; padding: 4px 4px; }
  td { padding: 5px 4px; border-bottom: 1px solid #f3f4f6; vertical-align: top; }
  .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .larga { color: #6b7280; font-size: 9px; }
  ul { margin: 0; padding-left: 16px; }
  .pie { display: flex; justify-content: space-between; gap: 16px; align-items: flex-start; margin-top: 10px; }
  .obs { flex: 1; color: #374151; }
  .obs p { margin: 2px 0; }
  .totales { width: 230px; border: 1px solid #e5e7eb; border-radius: 6px; padding: 6px 10px; }
  .totales div { display: flex; justify-content: space-between; padding: 2px 0; }
  .totales .total { font-weight: 800; font-size: 13px; border-top: 1px solid #e5e7eb; margin-top: 3px; padding-top: 5px; }
  .aviso { margin-top: 14px; color: #6b7280; font-size: 8.5px; text-align: center; }
</style></head>
<body>
  <div class="agua">PRO FORMA</div>
  <div class="banda">${LEYENDA}</div>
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
      <div class="grande">PRO FORMA</div>
      <div>de ${factura ? 'factura electrónica' : 'boleta electrónica'}</div>
      <div class="chico">Sin folio · sin timbre del SII</div>
    </div>
  </header>

  <section>
    <h2>Documento</h2>
    <div class="grilla">
      ${dato('Fecha de emisión prevista', fecha(d.fecha))}
      ${factura ? dato('Condición de pago', condicion(d.vista.pago)) : ''}
      ${d.evento ? dato('Cotización', `N° ${d.evento.numero}${d.evento.tipoDeEvento ? ` · ${d.evento.tipoDeEvento}` : ''}`) : ''}
    </div>
  </section>

  <section>
    <h2>Destinatario</h2>
    ${
      factura
        ? `<div class="grilla">
      <div class="ancho">${dato('Razón social', r.razon_social)}</div>
      ${dato('RUT', r.rut ? rutConPuntos(r.rut) : null)}
      <div class="medio">${dato('Giro', r.giro)}</div>
      ${dato('Dirección', r.direccion)}
      ${dato('Comuna', r.comuna)}
      ${dato('Ciudad', r.ciudad)}
    </div>`
        : `<p>${escapar(r.razon_social) || 'Consumidor final'}</p>`
    }
  </section>

  <section>
    <h2>Ítems</h2>
    <table>
      <thead><tr>
        <th>Descripción</th><th class="num">Cantidad</th><th class="num">Precio c/IVA</th>
        ${conDescuento ? '<th class="num">Desc. %</th>' : ''}<th class="num">Total c/IVA</th>
      </tr></thead>
      <tbody>${filas}</tbody>
    </table>
  </section>

  ${referencias}

  <div class="pie">
    <div class="obs">
      ${observaciones.length ? `<h2>Observaciones</h2>${observaciones.map((o) => `<p>${escapar(o)}</p>`).join('')}` : ''}
    </div>
    <div class="totales">
      <div><span>Neto</span><span class="num">${montos ? pesos(montos.neto) : '—'}</span></div>
      ${montos?.exento ? `<div><span>Exento</span><span class="num">${pesos(montos.exento)}</span></div>` : ''}
      <div><span>IVA 19 %</span><span class="num">${montos ? pesos(montos.iva) : '—'}</span></div>
      <div class="total"><span>Total</span><span class="num">${montos ? pesos(montos.total) : '—'}</span></div>
    </div>
  </div>

  <p class="aviso">Documento de referencia para revisar y aprobar antes de la emisión. La ${factura ? 'factura' : 'boleta'} electrónica se emite después, con su folio y el timbre del SII. Generado el ${fecha(d.hoy)}.</p>
  <div class="banda" style="margin-top:8px">${LEYENDA}</div>
</body></html>`;
}
