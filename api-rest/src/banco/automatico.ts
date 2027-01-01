// LO QUE SE CRUZA SOLO (doc 29 §8.7). Función pura, sin base: las reglas 1, 2,
// 4, 5, 8 y 12 del protocolo de conciliación. Cada una exige UN solo candidato,
// y que ningún otro movimiento pueda ser el dueño de lo mismo. Con la menor
// duda no cruza: queda para la persona.

import {
  aTiempo,
  dias,
  DIFERENCIA_CHICA,
  queSuman,
  rutDe,
  type FacturaPorPagar,
  type MovimientoPendiente,
} from './propuesta';

export type CruceSolo = {
  movimiento: number;
  facturas: number[];
  clase: 'factura' | 'sin_factura' | 'cliente' | 'traspaso';
  por: string;
};

export type LoPropio = {
  /** El RUT de la empresa: lo que va a él es un traspaso, no un pago. */
  rut: string | null;
  nombre: string;
  /** Con qué proveedores se ha cruzado antes cada quien (`aprender`). */
  vistos: Map<string, string[]>;
  /** Lo que una persona deshizo no se vuelve a cruzar solo. */
  deshechos: Set<number>;
};

/** Abonos de las máquinas de tarjetas: son ventas ya cobradas. */
const TARJETAS = /\b(GETNET|TRANSBANK?|TRANSBA)\b/i;
/** Cobros que nunca traen factura del SII y siempre son lo mismo. */
const FIJOS: [RegExp, string][] = [
  [/PAGO EN LINEA PREVIRED/i, 'Cotizaciones (Previred)'],
  [/FACEBK|METAPAY/i, 'Publicidad en Meta'],
  [/\b(CANVA|NETFLIX|OPENAI)\b/i, 'Suscripciones'],
];

const CON_TARJETA = /^(Compra|Pago:)\s/i;
/** Aquí el banco no dice quién vendió. */
const MERCADO = /MERPAGO|MERCADOPAGO|MERCADOLI|\*MERC/i;
const NO_DICEN_NADA = new Set(
  'compra pago merpago sociedad comercial comercializadora servicios limitada empresa empresas chile quillon chillan distribuidora inversiones ingenieria transportes asistido productos alimentos hermanos maria jose juan luis'.split(
    ' ',
  ),
);

const palabras = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((p) => p.length >= 4 && !NO_DICEN_NADA.has(p));

/** ¿El comercio de la tarjeta se llama como el que emitió la factura? */
export function mismoNombre(glosa: string, proveedor: string) {
  const suyas = palabras(proveedor);
  return palabras(glosa).some((p) => suyas.includes(p));
}

/** Un comercio, como lo escribe el banco, sin números ni «Compra». */
const comercio = (glosa: string) =>
  glosa
    .replace(/^(Compra|Pago:)\s+/i, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z]+/g, ' ')
    .trim();

/** Una persona que paga por otros (un reembolso) no es ese proveedor. */
const esEmpresa = (rut: string) => parseInt(rut, 10) >= 50_000_000;

const quien = (m: Pick<MovimientoPendiente, 'contraparte_rut' | 'glosa'>) => {
  const r = rutDe(m);
  if (r) return esEmpresa(r) ? r : null;
  return MERCADO.test(m.glosa) ? null : comercio(m.glosa) || null;
};

export type YaCruzado = {
  contraparte_rut: string | null;
  glosa: string;
  rut_emisor: string;
  veces: number;
};

/** De lo ya cruzado: quién factura detrás de cada cobro. Vale desde la 2ª vez. */
export function aprender(historia: YaCruzado[]) {
  const veces = new Map<string, Map<string, number>>();
  for (const h of historia) {
    const q = quien(h);
    if (!q) continue;
    const suyos = veces.get(q) ?? new Map<string, number>();
    suyos.set(h.rut_emisor, (suyos.get(h.rut_emisor) ?? 0) + h.veces);
    veces.set(q, suyos);
  }
  return new Map(
    [...veces].map(([q, suyos]) => [
      q,
      [...suyos].filter(([, n]) => n >= 2).map(([rut]) => rut),
    ]),
  );
}

export function cruzarSolos(
  pendientes: MovimientoPendiente[],
  porPagar: FacturaPorPagar[],
  propio: LoPropio,
): CruceSolo[] {
  const libres = new Map(
    pendientes
      .filter((m) => !m.en_espera && !propio.deshechos.has(m.id))
      .filter((m) => m.falta === Math.abs(m.monto))
      .map((m) => [m.id, m]),
  );
  const facturas = new Map(porPagar.map((f) => [f.id, f]));
  const hechos: CruceSolo[] = [];
  const cruzar = (c: CruceSolo) => {
    hechos.push(c);
    libres.delete(c.movimiento);
    c.facturas.forEach((id) => facturas.delete(id));
  };
  const nombre = comercio(propio.nombre).replace(/ (spa|ltda|sa|eirl)$/, '');
  const esPropio = (m: MovimientoPendiente) =>
    rutDe(m)
      ? rutDe(m) === propio.rut
      : nombre.length >= 6 && comercio(m.glosa).includes(nombre);
  const vistos = (m: MovimientoPendiente) =>
    propio.vistos.get(quien(m) ?? '') ?? [];

  // Lo que se reconoce por la glosa.
  for (const m of [...libres.values()]) {
    const fijo = FIJOS.find(([r]) => r.test(m.glosa));
    if (m.monto > 0 && TARJETAS.test(m.glosa))
      cruzar({
        movimiento: m.id,
        facturas: [],
        clase: 'cliente',
        por: 'Ventas con tarjeta',
      });
    else if (m.monto < 0 && fijo)
      cruzar({
        movimiento: m.id,
        facturas: [],
        clase: 'sin_factura',
        por: fijo[1],
      });
  }

  // De un banco propio al otro: el mismo monto, a 2 días o menos.
  const suyos = [...libres.values()].filter(esPropio);
  const parejas = (m: MovimientoPendiente) =>
    suyos.filter(
      (o) =>
        o.monto === -m.monto &&
        o.banco !== m.banco &&
        Math.abs(dias(o.fecha, m.fecha)) <= 2,
    );
  for (const m of suyos.filter((x) => x.monto < 0)) {
    const [par, otro] = parejas(m);
    if (!par || otro || parejas(par).length > 1) continue;
    for (const x of [m, par])
      cruzar({
        movimiento: x.id,
        facturas: [],
        clase: 'traspaso',
        por: 'Entre bancos propios',
      });
  }

  // Los pagos con factura. Primero lo más seguro: el mismo RUT.
  const pagos = () =>
    [...libres.values()]
      .filter((m) => m.monto < 0 && !esPropio(m))
      .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id - b.id);
  const ruts = (m: MovimientoPendiente) => {
    const r = rutDe(m);
    return r ? [r, ...vistos(m)] : [];
  };
  const suyas = (m: MovimientoPendiente) =>
    [...facturas.values()].filter(
      (f) => ruts(m).includes(f.rut) && aTiempo(f, m.fecha, 180),
    );
  const gemelos = (m: MovimientoPendiente) =>
    pagos().filter((o) => o.monto === m.monto && rutDe(o) === rutDe(m)).length;

  for (const m of pagos()) {
    if (gemelos(m) > 1) continue;
    const iguales = suyas(m).filter((f) => f.saldo === m.falta);
    if (iguales.length === 1)
      cruzar({
        movimiento: m.id,
        facturas: [iguales[0].id],
        clase: 'factura',
        por: 'Mismo proveedor y mismo monto',
      });
  }
  for (const m of pagos()) {
    if (gemelos(m) > 1) continue;
    const todas = suyas(m);
    if (todas.some((f) => f.saldo === m.falta)) continue;
    const juntas = queSuman(todas, m.falta);
    const casi = todas.filter(
      (f) => Math.abs(f.saldo - m.falta) <= DIFERENCIA_CHICA,
    );
    if (juntas.length === 1 && !casi.length)
      cruzar({
        movimiento: m.id,
        facturas: juntas[0].map((f) => f.id),
        clase: 'factura',
        por: 'Mismo proveedor, y las facturas suman justo',
      });
    else if (!juntas.length && casi.length === 1)
      cruzar({
        movimiento: m.id,
        facturas: [casi[0].id],
        clase: 'factura',
        por: 'Mismo proveedor, con una diferencia chica',
      });
  }

  // Lo que viene sin RUT: el monto, la fecha y quién cobra. Si ya se ha
  // cruzado con ese proveedor, la factura puede ser de hasta 60 días antes.
  for (const m of pagos()) {
    if (rutDe(m)) continue;
    const conocidos = vistos(m);
    const delMonto = [...facturas.values()].filter((f) => {
      const d = dias(f.fecha, m.fecha);
      return (
        f.saldo === m.falta &&
        d >= -30 &&
        d <= (conocidos.includes(f.rut) ? 60 : 3)
      );
    });
    const gemelo = pagos().some(
      (o) => o.id !== m.id && o.monto === m.monto && !rutDe(o),
    );
    if (delMonto.length !== 1 || gemelo) continue;
    const [f] = delMonto;
    const por = conocidos.includes(f.rut)
      ? 'El mismo proveedor de siempre y mismo monto'
      : !CON_TARJETA.test(m.glosa)
        ? null
        : MERCADO.test(m.glosa)
          ? 'Compra por internet: única factura por ese monto'
          : mismoNombre(m.glosa, f.proveedor)
            ? 'Mismo comercio y mismo monto'
            : null;
    if (por)
      cruzar({ movimiento: m.id, facturas: [f.id], clase: 'factura', por });
  }
  return hechos;
}
