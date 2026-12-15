import { useQuery } from "@tanstack/react-query";
import { getReclamos } from "../../services/comparacion.service";

/** Los reclamos de una perdida (decisión 128). Los miran el menú de la
 *  comparación, que dice hasta cuándo se reclama, y la ventana que los
 *  prepara (decisión 166). Es un solo pedido. */
export const useReclamos = (
  oportunidadId: number,
  /** La comparación lista: con una nueva, se piden de nuevo. */
  comparacionId: number | null,
  perdida = true,
) =>
  useQuery({
    queryKey: ["oportunidades", "reclamos", oportunidadId, comparacionId],
    queryFn: () => getReclamos(oportunidadId),
    enabled: perdida,
    // Mientras llegan los nuevos, se siguen viendo los de antes.
    placeholderData: (anterior) => anterior,
  });
