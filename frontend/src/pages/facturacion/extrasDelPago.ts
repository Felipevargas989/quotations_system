import type { ItemDelTarifario } from "../../services/boletas.service";
import type { ConceptoPedido } from "../../services/cobros.service";

// QUÉ SE COBRÓ EN LA CABAÑA (doc 26 §7.3; Felipe, 17-12-2026: *"compré una
// tinaja y en recepción llega y compra otra tinaja. Tampoco va a cuadrar
// nunca con el total"*). Lo puro: lo pendiente en Aloha solo se nombra, y lo
// que compró aquí se elige del tarifario y se suma aparte.

/** Lo que no está en el tarifario (un tour): se escribe qué es. */
export const OTRO = "otro";
/** Lo pendiente en Aloha, si no es un extra. */
export const ALOJAMIENTO = "alojamiento";

export interface CompraElegida {
  clave: string;
  /** El id del tarifario, «otro», o vacío: todavía sin elegir. */
  que: string;
  cantidad?: number;
  nombre?: string;
  monto?: number;
}

export const compraNueva = (): CompraElegida => ({
  clave: crypto.randomUUID(),
  que: "",
  cantidad: 1,
});

export const valorDeLaCompra = (
  e: CompraElegida,
  tarifario: ItemDelTarifario[],
): number =>
  e.que === OTRO
    ? (e.monto ?? 0)
    : (tarifario.find((t) => String(t.id) === e.que)?.precio ?? 0) *
      (e.cantidad ?? 0);

export const sumaDeLasCompras = (
  compras: CompraElegida[],
  tarifario: ItemDelTarifario[],
) => compras.reduce((s, e) => s + valorDeLaCompra(e, tarifario), 0);

/** Todas elegidas y con su valor. */
export const comprasCompletas = (
  compras: CompraElegida[],
  tarifario: ItemDelTarifario[],
) =>
  compras.every(
    (e) =>
      valorDeLaCompra(e, tarifario) > 0 &&
      (e.que !== OTRO || !!e.nombre?.trim()),
  );

/** Qué es lo pendiente en Aloha: «alojamiento», un ítem, u «otro». */
export interface LoPendiente {
  que: string;
  nombre: string;
}

export const faltaDecirQueEs = (p: LoPendiente) =>
  !p.que || (p.que === OTRO && !p.nombre.trim());

/** Lo que va al motor: lo de Aloha por su saldo; de lo comprado aquí, el
 *  motor pone el nombre y el precio del tarifario. */
export const conceptosPedidos = (
  pendiente: LoPendiente,
  saldo: number,
  compras: CompraElegida[],
): ConceptoPedido[] => [
  ...(saldo <= 0 || pendiente.que === ALOJAMIENTO
    ? []
    : [
        pendiente.que === OTRO
          ? { nombre: pendiente.nombre.trim(), monto: saldo }
          : { tarifario_id: Number(pendiente.que), monto: saldo },
      ]),
  ...compras.map((e) => ({
    ...(e.que === OTRO
      ? { nombre: e.nombre?.trim(), monto: e.monto }
      : { tarifario_id: Number(e.que), cantidad: e.cantidad }),
    aparte: true,
  })),
];

/** «Alojamiento, Tinaja con tabla, 2 × Vino moscatel». */
export const textoDeLosConceptos = (
  cs: { nombre: string; cantidad: number; precio: number }[] | null | undefined,
  monto: number,
) => {
  if (!cs?.length) return "";
  const suma = cs.reduce((s, c) => s + c.cantidad * c.precio, 0);
  return [
    ...(suma < monto ? ["Alojamiento"] : []),
    ...cs.map((c) =>
      c.cantidad > 1 ? `${c.cantidad} × ${c.nombre}` : c.nombre,
    ),
  ].join(", ");
};
