/**
 * LA HISTORIA DE CADA DOCUMENTO DE LA LISTA (doc 19 §9.68, 09-12; Felipe
 * con la 481 de Santo Tomás: la NC 116 de noviembre anula la 377, de
 * octubre, y se leían sueltas). Desde los documentos del período, toda su
 * cadena (lo que modifica, hacia arriba, y sus notas, hacia abajo), y de
 * ella lo que quedó fuera de las fechas: va aparte en la lista
 * (`parientes`), se ve con su documento y no suma.
 */
export const idsDeLaHistoria = (
  delPeriodo: readonly number[],
  todos: readonly { id: number; modifica_id: number | null }[],
): number[] => {
  const porId = new Map(todos.map((d) => [d.id, d]));
  const notasDe = new Map<number, number[]>();
  for (const d of todos)
    if (d.modifica_id != null)
      notasDe.set(d.modifica_id, [...(notasDe.get(d.modifica_id) ?? []), d.id]);
  const enElPeriodo = new Set(delPeriodo);
  const afuera: number[] = [];
  const pendientes = [...delPeriodo];
  const vistos = new Set(pendientes);
  while (pendientes.length) {
    const id = pendientes.pop() as number;
    const arriba = porId.get(id)?.modifica_id;
    for (const otro of [
      ...(arriba != null ? [arriba] : []),
      ...(notasDe.get(id) ?? []),
    ]) {
      if (vistos.has(otro) || !porId.has(otro)) continue;
      vistos.add(otro);
      pendientes.push(otro);
      if (!enElPeriodo.has(otro)) afuera.push(otro);
    }
  }
  return afuera;
};
