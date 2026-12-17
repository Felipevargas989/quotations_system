import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getCobros } from "../../services/cobros.service";
import { LLAVE_CABANAS } from "./cabanas";
import { LLAVE_DEL_TURNO, LLAVE_SOLICITUDES } from "./solicitudes";

/** El cobro de las cabañas en recepción (doc 26 §7). */
export const LLAVE_COBROS = ["facturacion", "aloha", "cobros"];

export function useCobros(activo = true) {
  return useQuery({
    queryKey: LLAVE_COBROS,
    queryFn: getCobros,
    enabled: activo,
    refetchInterval: 60_000,
    retry: false,
  });
}

/** Tras un cambio: la lista, «Por boletear» (trae el medio), la caja y las
 *  solicitudes. */
export function useCobrosAlDia() {
  const queryClient = useQueryClient();
  return () => {
    for (const queryKey of [
      LLAVE_COBROS,
      LLAVE_CABANAS,
      ["caja"],
      LLAVE_DEL_TURNO,
      LLAVE_SOLICITUDES,
    ])
      void queryClient.invalidateQueries({ queryKey });
  };
}
