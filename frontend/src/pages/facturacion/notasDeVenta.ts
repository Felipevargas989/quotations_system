import { useQuery } from "@tanstack/react-query";
import { getNotasDeVenta } from "../../services/notasDeVenta.service";
import { matchesSearch } from "../../utils/searchMatch";
import { LLAVE_NOTAS_DE_VENTA } from "./llaveDeLasNotasDeVenta";
import type { Filtros } from "./filtrosDeLaLista";
import type { PestanaDeOrigen } from "./origenDeLaLista";

// Las notas de venta de «Emitidos» (doc 19 §9.83): la consulta y lo que
// comparten la lista y su fila (aparte para que la fila sea solo un
// componente).

export const ICONO =
  "inline-flex h-7 w-7 items-center justify-center rounded-md border border-gray-200 bg-white text-gray-600 hover:border-blue-300 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-gray-200 disabled:hover:text-gray-600";

/** El tipo del filtro de la lista para las notas de venta. */
export const NOTA_DE_VENTA = "nv";

/** Las notas de venta del período, de la pestaña y de los filtros de la
 *  lista: el buscador, el tipo «Notas de venta» y el estado (una nota de
 *  venta no tiene estado: va solo con «Todos»). */
export function useNotasDeVenta(
  f: Filtros,
  origen: PestanaDeOrigen,
  activa: boolean,
) {
  const consulta = useQuery({
    queryKey: [...LLAVE_NOTAS_DE_VENTA, f.desde, f.hasta],
    queryFn: () => getNotasDeVenta(f.desde, f.hasta),
    enabled: activa,
  });
  const todas = (consulta.data ?? []).filter(
    (n) => origen === "todo" || n.pestana === origen,
  );
  const visibles = todas.filter(
    (n) =>
      (!f.tipos.length || f.tipos.includes(NOTA_DE_VENTA as never)) &&
      f.estado === "todos" &&
      (!f.q.trim() ||
        matchesSearch(f.q, n.titulo, n.que, n.cliente, n.detalle)),
  );
  return { todas, visibles };
}
