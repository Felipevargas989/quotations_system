import { Cadena, type DocumentoDeLaCadena } from '../notas/cadena';

/**
 * LA CUENTA DEL CLIENTE (doc 19 §9.97)
 *
 * Felipe, 02-01-2027: *"en el perfil del cliente yo debería poder ver si
 * tiene deuda o no tiene deuda (…) y las facturas pendientes"*.
 *
 * Una factura no guarda si está pagada: lo pagado vive en las cuotas de su
 * evento. Por eso sale de cruzar las dos cosas, evento por evento:
 * - lo que DEBE es el saldo de sus cuotas, lo mismo que «Saldo pendiente»;
 * - de eso, lo que ya tiene factura es lo facturado menos lo pagado;
 * - el resto todavía no tiene factura.
 * Lo pagado cubre primero la factura del mismo monto y después la más
 * vieja. Lo facturado sale de la misma cadena que «Por facturar»: una
 * factura anulada no cuenta. Puro: no lee la base.
 */

const FACTURA = 33;
const BOLETA = 39;

export interface EventoDeLaCuenta {
  id: string;
  numero: number;
  tipo: string | null;
  fecha: string | null;
  cuotas: {
    monto: number;
    estado: string;
    vence: string | null;
    abonos: number[];
  }[];
}

export type DocumentoDeLaCuenta = DocumentoDeLaCadena & {
  quotation_id: string | null;
  razon_social: string | null;
  vencimiento: string | null;
};

type Evento = Pick<EventoDeLaCuenta, 'id' | 'numero' | 'tipo' | 'fecha'>;

export interface Documento {
  id: number;
  tipo: number;
  folio: number | null;
  fecha: string | null;
  razon_social: string | null;
  /** Lo que vale con sus notas de crédito. */
  total: number;
  evento: Evento | null;
}

export type Pendiente =
  | (Documento & { clase: 'documento'; debe: number; vence: string | null })
  | {
      clase: 'sin_factura' | 'facturado_fuera';
      debe: number;
      vence: string | null;
      evento: Evento;
    };

export interface CuentaDelCliente {
  debe: number;
  con_factura: number;
  sin_factura: number;
  pendientes: Pendiente[];
  pagadas: Documento[];
  anuladas: (Documento & { nota: number | null })[];
  /** Las facturas a sus RUT que no son de un evento (una cabaña): Eventia
   *  no sabe si están pagadas, así que no suman a la deuda. */
  sin_evento: Documento[];
}

const sumar = (n: number[]) => n.reduce((s, x) => s + x, 0);

/** Una cuota pagada antes de que existieran los abonos vale entera. */
const abonosDe = (c: EventoDeLaCuenta['cuotas'][number]) =>
  c.abonos.length ? c.abonos : c.estado === 'pagado' ? [c.monto] : [];

const masNuevoPrimero = (a: Documento, b: Documento) =>
  (b.fecha ?? '').localeCompare(a.fecha ?? '') || b.id - a.id;

/** Cuánto queda por pagar de cada factura. Lo pendiente cae en las más
 *  nuevas, y en las que tienen un abono por su mismo monto, al final. */
export const repartirLoPendiente = (
  documentos: Documento[],
  abonos: number[],
  pendiente: number,
) => {
  const quedan = abonos.map(Math.round);
  const conSuAbono = new Set<number>();
  for (const d of [...documentos].sort(masNuevoPrimero).reverse()) {
    const i = quedan.indexOf(d.total);
    if (i < 0) continue;
    quedan.splice(i, 1);
    conSuAbono.add(d.id);
  }
  const orden = [...documentos].sort(
    (a, b) =>
      Number(conSuAbono.has(a.id)) - Number(conSuAbono.has(b.id)) ||
      masNuevoPrimero(a, b),
  );
  const debe = new Map<number, number>();
  let resto = pendiente;
  for (const d of orden) {
    const suyo = Math.min(resto, d.total);
    debe.set(d.id, suyo);
    resto -= suyo;
  }
  return debe;
};

export const armarCuenta = (
  eventos: EventoDeLaCuenta[],
  filas: DocumentoDeLaCuenta[],
  facturadosFuera: ReadonlySet<string> = new Set(),
): CuentaDelCliente => {
  const cadena = new Cadena(filas);
  const cuenta: CuentaDelCliente = {
    debe: 0,
    con_factura: 0,
    sin_factura: 0,
    pendientes: [],
    pagadas: [],
    anuladas: [],
    sin_evento: [],
  };

  /** Aparta lo anulado y devuelve lo que sigue valiendo. */
  const vigentes = (suyos: DocumentoDeLaCuenta[], evento: Evento | null) =>
    suyos
      .filter((d) => d.tipo === FACTURA || d.tipo === BOLETA)
      .flatMap((d) => {
        const total = cadena.facturado(d.id);
        const doc: Documento = {
          id: d.id,
          tipo: d.tipo,
          folio: d.folio,
          fecha: d.fecha_emision,
          razon_social: d.razon_social,
          total,
          evento,
        };
        if (total > 0) return [doc];
        const estado = cadena.estado(d.id);
        const nota =
          estado.como === 'anulado'
            ? estado.por
            : estado.como === 'rebajado'
              ? estado.por[estado.por.length - 1]
              : null;
        cuenta.anuladas.push({
          ...doc,
          total: d.total,
          nota: nota?.folio ?? null,
        });
        return [];
      });

  for (const { cuotas, ...evento } of eventos) {
    const impagas = cuotas.filter((c) => c.estado !== 'pagado');
    const debe = Math.max(
      0,
      Math.round(sumar(impagas.map((c) => c.monto - sumar(c.abonos)))),
    );
    const abonos = cuotas.flatMap(abonosDe);
    const suyos = filas.filter((d) => d.quotation_id === evento.id);
    const docs = vigentes(suyos, evento);
    const facturado = sumar(docs.map((d) => d.total));
    // $1 de redondeo se tolera, como en «Por facturar».
    const sobra = facturado - sumar(abonos);
    const conFactura = sobra > 1 ? Math.min(debe, Math.round(sobra)) : 0;
    const reparto = repartirLoPendiente(docs, abonos, conFactura);
    const vence =
      impagas
        .map((c) => c.vence)
        .filter((v): v is string => !!v)
        .sort()[0] ?? null;

    for (const doc of docs) {
      const suDeuda = reparto.get(doc.id) ?? 0;
      if (suDeuda > 0)
        cuenta.pendientes.push({
          ...doc,
          clase: 'documento',
          debe: suDeuda,
          vence: suyos.find((d) => d.id === doc.id)?.vencimiento ?? vence,
        });
      else cuenta.pagadas.push(doc);
    }
    const resto = debe - conFactura;
    const fuera = facturadosFuera.has(evento.id);
    if (resto > 0)
      cuenta.pendientes.push({
        clase: fuera ? 'facturado_fuera' : 'sin_factura',
        debe: resto,
        vence,
        evento,
      });
    cuenta.debe += debe;
    cuenta.con_factura += conFactura + (fuera ? resto : 0);
    cuenta.sin_factura += fuera ? 0 : resto;
  }

  cuenta.sin_evento = vigentes(
    filas.filter((d) => d.quotation_id === null),
    null,
  );
  cuenta.pendientes.sort(
    (a, b) =>
      (a.vence ?? '9999').localeCompare(b.vence ?? '9999') || b.debe - a.debe,
  );
  cuenta.pagadas.sort(masNuevoPrimero);
  cuenta.anuladas.sort(masNuevoPrimero);
  cuenta.sin_evento.sort(masNuevoPrimero);
  return cuenta;
};
