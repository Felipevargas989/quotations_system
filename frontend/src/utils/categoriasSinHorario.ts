// LAS CATEGORÍAS QUE NO LLEVAN HORARIO (migración 218, 29-11-2026).
// Sin dependencias: lo usan la Ficha de Cocina, el resumen del día y sus
// pruebas.
/** Las categorías SIN horario (migración 218), por nombre sin tildes ni
 *  mayúsculas: sus servicios no salen en la lista de horarios de la Ficha
 *  de Cocina ni en el resumen del día. Las cotizaciones guardan el nombre
 *  de la categoría, no su id. */
export const categoriasSinHorario = (
  categorias: readonly { name: string; lleva_horario?: boolean }[],
): ReadonlySet<string> =>
  new Set(
    categorias
      .filter((c) => c.lleva_horario === false)
      .map((c) => normalizarCategoria(c.name)),
  );

export const normalizarCategoria = (nombre: string | null | undefined) =>
  String(nombre ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
