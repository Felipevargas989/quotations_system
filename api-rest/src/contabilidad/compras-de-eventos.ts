import {
  buildConsolidationContext,
  consolidateEvent,
  mapNameIds,
  newAccumulator,
  type EventItemsSnapshot,
  type InsumoBase,
  type LineaDeReceta,
  type MuebleBase,
} from 'src/logistics/utils/consolidacion';

// LO QUE CUESTAN LOS INSUMOS DE UN EVENTO, con la misma cuenta de la
// pantalla de Compras (doc 29 §3.1). Sin base: recibe el catálogo.

type Fila = Record<string, unknown>;

export function comprasPorEvento(
  recetas: Fila[],
  insumos: Fila[],
  nombres: Parameters<typeof mapNameIds>[0],
): (servicios: unknown, personas: number) => number {
  const cuenta = buildConsolidationContext<InsumoBase, MuebleBase>(
    (recetas as unknown as LineaDeReceta[]).map((r) => ({
      ...r,
      qty_per_person: Number(r.qty_per_person) || 0,
    })),
    (insumos as unknown as InsumoBase[]).map((i) => ({
      ...i,
      price: Number(i.price) || 0,
      waste_pct: Number(i.waste_pct) || 0,
    })),
    [],
    mapNameIds(nombres),
    {},
  );
  return (servicios, personas) =>
    Math.round(
      consolidateEvent(
        servicios as EventItemsSnapshot | null,
        personas,
        cuenta,
        newAccumulator(),
      ).costoInsumos,
    );
}
