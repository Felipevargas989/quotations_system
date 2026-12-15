import { useQuery } from "@tanstack/react-query";
import { getAprendizajes } from "../../services/aprendizajes.service";

// Lo que se leyó del acta de una oportunidad. Lo miran dos partes de la
// pestaña (decisión 165): «Cómo fue la licitación», arriba, y «Lo que
// aprendemos de la comisión», abajo. Es un solo pedido.

export const claveDeLoAprendido = (id: number) => [
  "oportunidades",
  "aprendizajes",
  id,
];

export const useLoAprendido = (oportunidadId: number) =>
  useQuery({
    queryKey: claveDeLoAprendido(oportunidadId),
    queryFn: () => getAprendizajes(oportunidadId),
    refetchInterval: (q) =>
      q.state.data?.trabajo?.estado === "procesando" ? 5000 : false,
  });
