import { BadRequestException } from '@nestjs/common';
import type { ItemDelTarifario } from '../boletas/suelta';

/**
 * QUÉ SE COBRÓ (doc 26 §7.3; Felipe, 17-12-2026: *"¿cómo podemos identificar
 * a qué corresponden esos 30? ¿si son un vino, un tour o una tinaja?"*).
 * Puro. Aloha entrega el saldo, no los cargos. Un pago junta dos cosas que no
 * tienen por qué calzar (*"compré una tinaja y en recepción compra otra…
 * tampoco va a cuadrar nunca"*):
 *   - lo pendiente en Aloha, del que recepción solo dice qué es;
 *   - lo que compró aquí (`aparte`), que no está en Aloha ni paga su saldo.
 * Lo que no tiene nombre es alojamiento.
 */
export interface ConceptoCobrado {
  nombre: string;
  cantidad: number;
  /** Con IVA. */
  precio: number;
  /** Nulo en «Otro». */
  tarifario_id: number | null;
  /** Comprado en recepción: no está en el total de Aloha. */
  aparte?: boolean;
}

export interface ConceptoPedido {
  tarifario_id?: number | null;
  cantidad?: number;
  /** Solo en «Otro». */
  nombre?: string;
  /** En «Otro», y en lo pendiente en Aloha: el saldo, no el tarifario. */
  monto?: number;
  aparte?: boolean;
}

const clp = (n: number) => `$${n.toLocaleString('es-CL')}`;

export const sumaDe = (cs: Pick<ConceptoCobrado, 'cantidad' | 'precio'>[]) =>
  cs.reduce((s, c) => s + c.cantidad * c.precio, 0);

/** Lo comprado en recepción: no baja el saldo de Aloha. */
export const sumaAparte = (
  cs:
    | Pick<ConceptoCobrado, 'cantidad' | 'precio' | 'aparte'>[]
    | null
    | undefined,
) => sumaDe((cs ?? []).filter((c) => c.aparte));

/** Lo elegido. Lo comprado aquí va con el nombre y el precio del tarifario
 *  (nunca los de la pantalla); lo de Aloha, con el nombre y su saldo. Si el
 *  canal cobró el alojamiento, lo de Aloha tiene que quedar dicho entero. */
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
        precio: !p.aparte && p.monto ? p.monto : item.precio,
        tarifario_id: item.id,
        ...(p.aparte ? { aparte: true } : {}),
      };
    }
    const nombre = (p.nombre ?? '').replace(/\s+/g, ' ').trim();
    if (!nombre || !p.monto)
      throw new BadRequestException('Falta qué se cobró y su monto');
    return {
      nombre,
      cantidad: 1,
      precio: p.monto,
      tarifario_id: null,
      ...(p.aparte ? { aparte: true } : {}),
    };
  });
  const suma = sumaDe(conceptos);
  const deAloha = suma - sumaAparte(conceptos);
  if (suma > monto || (soloExtras && deAloha > 0 && suma !== monto))
    throw new BadRequestException(
      `Lo elegido suma ${clp(suma)} y el pago es de ${clp(monto)}.`,
    );
  return conceptos;
};

/** «Alojamiento, Tinaja con tabla, 2 × Vino moscatel». */
export const textoDeLosConceptos = (
  cs: ConceptoCobrado[] | null | undefined,
  monto: number,
): string | null =>
  cs?.length
    ? [
        ...(sumaDe(cs) < monto ? ['Alojamiento'] : []),
        ...cs.map((c) =>
          c.cantidad > 1 ? `${c.cantidad} × ${c.nombre}` : c.nombre,
        ),
      ].join(', ')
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
