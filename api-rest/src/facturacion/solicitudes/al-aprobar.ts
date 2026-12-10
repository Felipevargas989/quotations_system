import { BadRequestException } from '@nestjs/common';
import type { LineaDeDetalle, Receptor } from '../archivo/tipos';
import type { DtePedido, LineaPedida } from '../facturas/borrador';
import type { MedioDePago } from '../facturas/pago-de-la-factura';

const BOLETA = 39;
const FACTURA = 33;

/** Lo que guarda una solicitud de boleta para emitirla después. */
export interface PedidoDeBoleta {
  lineas: LineaDeDetalle[];
  correo: string | null;
  cabana: string | null;
}

/** Lo que quien aprueba puede cambiar al emitir (doc 19 §9.81). */
export interface CambiosAlAprobar {
  tipo?: 33 | 39 | null;
  medio_de_pago?: MedioDePago | null;
  correo?: string | null;
  receptor?: Receptor | null;
}

/** Lo que se emite: una boleta o una factura, con su medio. */
export type LoQueSeEmite =
  | { tipo: 39; boleta: PedidoDeBoleta; medio: MedioDePago }
  | { tipo: 33; factura: DtePedido; medio: MedioDePago };

const correoDe = (c: string | null | undefined) =>
  (c ?? '').trim().toLowerCase() || null;

/**
 * DOC 19 §9.81 (Felipe, 09-12-2026: *"sin tener que rechazar y pedir de
 * nuevo"*): al aprobar una solicitud de recepción se puede emitir otro
 * documento (boleta por factura, o al revés) y con otro medio de pago.
 * Las líneas y el total son SIEMPRE los que pidió recepción: lo que se
 * cobró no cambia, solo cómo se documenta. En Eventia todo precio va con
 * IVA (la boleta y lo pedido de la factura), así que las líneas pasan tal
 * cual. La solicitud sigue guardando lo que pidió recepción; lo emitido
 * queda en su documento (`documento_id`).
 *
 * La factura que pasa a boleta no puede llevar descuentos ni referencias
 * (una OC, una nota de pedido): la boleta no tiene dónde ponerlos.
 * Lo emitido desde una solicitud no lleva la marca de la reserva de Aloha:
 * la lleva la solicitud, que es la que cuenta como boleteado (doc 26 §4).
 */
export const loQueSeEmite = (
  s: { tipo: number; pedido: unknown; medio_de_pago: string },
  c: CambiosAlAprobar = {},
): LoQueSeEmite => {
  const tipo = c.tipo ?? (s.tipo === BOLETA ? BOLETA : FACTURA);
  const medio = (c.medio_de_pago ?? s.medio_de_pago) as MedioDePago;
  const deBoleta = s.tipo === BOLETA ? (s.pedido as PedidoDeBoleta) : null;
  const deFactura = s.tipo === FACTURA ? (s.pedido as DtePedido) : null;

  if (tipo === BOLETA) {
    if (deBoleta)
      return {
        tipo,
        medio,
        boleta: {
          ...deBoleta,
          correo: c.correo !== undefined ? correoDe(c.correo) : deBoleta.correo,
        },
      };
    const f = deFactura as DtePedido;
    if ((f.referencias ?? []).length)
      throw new BadRequestException(
        'Esta factura lleva referencias (una OC o una nota de pedido): no puede salir como boleta',
      );
    if (f.lineas.some((l) => (l.descuento ?? 0) > 0))
      throw new BadRequestException(
        'Esta factura lleva descuentos: no puede salir como boleta',
      );
    return {
      tipo,
      medio,
      boleta: {
        lineas: f.lineas.map(
          (l): LineaDeDetalle => ({
            descripcion: l.descripcion,
            descripcionLarga: l.descripcion_larga ?? null,
            cantidad: l.cantidad,
            precio: l.precio,
            tarifario_id: l.tarifario_id ?? null,
          }),
        ),
        correo: correoDe(
          c.correo !== undefined ? c.correo : f.receptor?.correo,
        ),
        cabana: null,
      },
    };
  }

  const receptor = c.receptor ?? deFactura?.receptor ?? null;
  if (!receptor?.rut?.trim() || !receptor.razon_social?.trim())
    throw new BadRequestException(
      'Para la factura faltan el RUT y la razón social',
    );
  const correo =
    c.correo !== undefined
      ? correoDe(c.correo)
      : (receptor.correo ?? deBoleta?.correo ?? null);
  const conReceptor = { ...receptor, correo: receptor.correo || correo };
  if (deFactura) {
    const { aloha_reserva_id: _marca, ...resto } = deFactura;
    void _marca;
    return {
      tipo,
      medio,
      factura: { ...resto, receptor: conReceptor, medio_de_pago: medio },
    };
  }
  const b = deBoleta as PedidoDeBoleta;
  return {
    tipo,
    medio,
    factura: {
      tipo: FACTURA,
      orden_de_compra_id: null,
      receptor: conReceptor,
      lineas: b.lineas.map(
        (l): LineaPedida => ({
          descripcion: l.descripcion,
          descripcion_larga: l.descripcionLarga ?? null,
          cantidad: l.cantidad,
          precio: l.precio,
          // Sin el ítem del tarifario: con él, el motor repone su nombre y
          // su precio de hoy (`del-tarifario.ts`), y lo cobrado no cambia.
        }),
      ),
      referencias: [],
      pedir_siempre: [],
      forma_de_pago: 1,
      plazo_dias: null,
      medio_de_pago: medio,
    },
  };
};
