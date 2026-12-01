import { useQuery } from "@tanstack/react-query";
import { getPorBoletearAloha } from "../../services/aloha.service";

/** «Cabañas»: lo pagado en Aloha por boletear (doc 26 §4). */
export const LLAVE_CABANAS = ["facturacion", "aloha", "por-boletear"];

export function useCabanasPorBoletear(activo: boolean) {
  return useQuery({
    queryKey: LLAVE_CABANAS,
    queryFn: getPorBoletearAloha,
    enabled: activo,
    refetchInterval: 60_000,
  });
}
