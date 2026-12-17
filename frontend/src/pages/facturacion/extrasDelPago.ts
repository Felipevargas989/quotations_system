import type { ItemDelTarifario } from "../../services/boletas.service";
import type { ConceptoPedido } from "../../services/cobros.service";

// QUÉ SE COBRÓ EN LA CABAÑA (doc 26 §7.3; Felipe, 17-12-2026: *"¿cómo
// podemos identificar a qué corresponden esos 30? ¿si son un vino, un tour o
// una tinaja?"*). Lo puro: cuánto suma lo elegido y qué le falta.

/** Lo que no está en el tarifario (un tour): se escribe qué es y su monto. */
export const OTRO = "otro";

export interface ExtraElegido {
  clave: string;
  /** El id del tarifario, «otro», o vacío: todavía sin elegir. */
  que: string;
  cantidad?: number;
  nombre?: string;
  monto?: number;
}

export const extraNuevo = (): ExtraElegido => ({
  clave: crypto.randomUUID(),
  que: "",
  cantidad: 1,
});

export const valorDelExtra = (
  e: ExtraElegido,
  tarifario: ItemDelTarifario[],
): number =>
  e.que === OTRO
    ? (e.monto ?? 0)
    : (tarifario.find((t) => String(t.id) === e.que)?.precio ?? 0) *
      (e.cantidad ?? 0);

export const sumaDeLosExtras = (
  extras: ExtraElegido[],
  tarifario: ItemDelTarifario[],
) => extras.reduce((s, e) => s + valorDelExtra(e, tarifario), 0);

/** Elegido y completo. El que no se ha elegido no cuenta. */
export const extrasCompletos = (
  extras: ExtraElegido[],
  tarifario: ItemDelTarifario[],
) =>
  extras
    .filter((e) => e.que)
    .every(
      (e) =>
        valorDelExtra(e, tarifario) > 0 &&
        (e.que !== OTRO || !!e.nombre?.trim()),
    );

/** Lo que va al motor, que pone el nombre y el precio del tarifario. */
export const conceptosPedidos = (extras: ExtraElegido[]): ConceptoPedido[] =>
  extras
    .filter((e) => e.que)
    .map((e) =>
      e.que === OTRO
        ? { nombre: e.nombre?.trim(), monto: e.monto }
        : { tarifario_id: Number(e.que), cantidad: e.cantidad },
    );

/** «Tinaja con tabla, 2 × Vino moscatel». */
export const textoDeLosConceptos = (
  cs: { nombre: string; cantidad: number }[] | null | undefined,
) =>
  (cs ?? [])
    .map((c) => (c.cantidad > 1 ? `${c.cantidad} × ${c.nombre}` : c.nombre))
    .join(", ");
