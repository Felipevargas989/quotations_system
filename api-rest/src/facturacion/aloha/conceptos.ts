import { BadRequestException } from '@nestjs/common';
import type { ReservaDeAloha } from 'src/aloha/reservas.repository';
import type { LineaDeDetalle } from '../archivo/tipos';
import type { ItemDelTarifario } from '../boletas/suelta';
import { cabanaCorta, lineaDeLaReserva } from './por-boletear';

/**
 * QUÉ SE COBRÓ (doc 26 §7.3; Felipe, 17-12-2026: *"¿cómo podemos identificar
 * a qué corresponden esos 30? ¿si son un vino, un tour o una tinaja?"*).
 * Puro. Aloha no entrega los cargos: recepción los elige del tarifario, o
 * escribe «Otro». Lo que no suman, hasta el monto del pago, es alojamiento.
 */
export interface ConceptoCobrado {
  nombre: string;
  cantidad: number;
  /** Con IVA. */
  precio: number;
  /** Nulo en «Otro». */
  tarifario_id: number | null;
}

export interface ConceptoPedido {
  tarifario_id?: number | null;
  cantidad?: number;
  /** Solo en «Otro». */
  nombre?: string;
  monto?: number;
}

const clp = (n: number) => `$${n.toLocaleString('es-CL')}`;

export const sumaDe = (cs: Pick<ConceptoCobrado, 'cantidad' | 'precio'>[]) =>
  cs.reduce((s, c) => s + c.cantidad * c.precio, 0);

/** Lo elegido, con el nombre y el precio del tarifario (nunca los de la
 *  pantalla). En un cobro de solo extras tiene que sumar justo el pago. */
export const conceptosDelPago = (
  pedidos: ConceptoPedido[] | undefined,
  tarifario: ItemDelTarifario[],
  monto: number,
  soloExtras: boolean,
): ConceptoCobrado[] | null => {
  if (!pedidos?.length) return null;
  const conceptos = pedidos.map((p): ConceptoCobrado => {
    if (p.tarifario_id != null) {
      const item = tarifario.find((t) => t.id === p.tarifario_id);
      if (!item?.activo)
        throw new BadRequestException(
          'Ese ítem del tarifario no existe o está desactivado',
        );
      return {
        nombre: item.nombre,
        cantidad: p.cantidad ?? 1,
        precio: item.precio,
        tarifario_id: item.id,
      };
    }
    const nombre = (p.nombre ?? '').replace(/\s+/g, ' ').trim();
    if (!nombre || !p.monto)
      throw new BadRequestException('Falta qué se cobró y su monto');
    return { nombre, cantidad: 1, precio: p.monto, tarifario_id: null };
  });
  const suma = sumaDe(conceptos);
  if (suma > monto || (soloExtras && suma !== monto))
    throw new BadRequestException(
      `Lo elegido suma ${clp(suma)} y el pago es de ${clp(monto)}.`,
    );
  return conceptos;
};

/** «Tinaja con tabla y espumante, 2 × Vino moscatel». */
export const textoDeLosConceptos = (
  cs: ConceptoCobrado[] | null | undefined,
): string | null =>
  cs?.length
    ? cs
        .map((c) => (c.cantidad > 1 ? `${c.cantidad} × ${c.nombre}` : c.nombre))
        .join(', ')
    : null;

/** Los extras sin documento: los de los pagos posteriores al último. */
export const conceptosSinDocumento = (
  pagos: {
    reserva_id: string;
    registrado_en: string;
    conceptos?: ConceptoCobrado[] | null;
  }[],
  reservaId: string,
  ultimo: string | null | undefined,
): ConceptoCobrado[] =>
  pagos
    .filter(
      (p) =>
        p.reserva_id === reservaId &&
        (!ultimo || Date.parse(p.registrado_en) > Date.parse(ultimo)),
    )
    .flatMap((p) => p.conceptos ?? []);

/**
 * Las líneas de la boleta o factura: el alojamiento y cada extra. Suman el
 * monto del motor. Si los extras no caben en él (un pago de Aloha que se
 * cruzó, los pesos escritos a mano), va todo en una, como antes. Con algo ya
 * emitido, $1 es el redondeo de la factura (§4.1) y no es una línea.
 */
export const lineasDeLaReserva = (
  r: Parameters<typeof lineaDeLaReserva>[0] &
    Pick<ReservaDeAloha, 'numero' | 'cabana'>,
  monto: number,
  extras: ConceptoCobrado[] = [],
  boleteado = 0,
): LineaDeDetalle[] => {
  const resto = monto - sumaDe(extras);
  const redondeo = boleteado > 0 && Math.abs(resto) <= 1;
  if (!extras.length || (resto < 0 && !redondeo))
    return [lineaDeLaReserva(r, monto)];
  const deLaCabana = ` · ${cabanaCorta(r)}`;
  return [
    ...(resto > 0 && !redondeo ? [lineaDeLaReserva(r, resto)] : []),
    ...extras.map((e) => ({
      descripcion: `${e.nombre.slice(0, 80 - deLaCabana.length)}${deLaCabana}`,
      cantidad: e.cantidad,
      precio: e.precio,
      ...(e.tarifario_id != null ? { tarifario_id: e.tarifario_id } : {}),
    })),
  ];
};
