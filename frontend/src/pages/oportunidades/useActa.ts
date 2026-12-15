import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { toast } from "../../components/toast/Toast";
import { pedirAprendizaje } from "../../services/aprendizajes.service";
import { getAdjuntos } from "../../services/oportunidades.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { claveDeLoAprendido, useLoAprendido } from "./useLoAprendido";

// EL ACTA DE EVALUACIÓN (decisiones 60, 128 y 165; aparte desde la 166). En
// una licitación llega y se lee sola cuando adjudican; aquí, lo que hay, cómo
// va la lectura y el pedido de leerla de nuevo. De lo que la IA anota de la
// comisión, la pantalla usa el cuadro de puntajes; el resto sirve para
// pronosticar las próximas.

export const claveDeLasActas = (id: number) => [
  "oportunidades",
  "adjuntos",
  id,
  "acta",
];

export function useActa(oportunidadId: number, actaPublicada: boolean) {
  const qc = useQueryClient();
  const { data: estado } = useLoAprendido(oportunidadId);
  const { data: actas = [] } = useQuery({
    queryKey: claveDeLasActas(oportunidadId),
    queryFn: () => getAdjuntos(oportunidadId, "acta"),
  });
  const pedido = useMutation({
    mutationFn: () => pedirAprendizaje(oportunidadId),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: claveDeLoAprendido(oportunidadId) }),
    onError: (e) =>
      toast.error(humanizeApiError(e, "No se pudo leer el acta.")),
  });
  const trabajo = estado?.trabajo ?? null;

  // El acta puede llegar por detrás, mientras la IA trabaja: al terminar, la
  // lista se pide de nuevo.
  const veniaLeyendo = useRef(false);
  useEffect(() => {
    const lee = trabajo?.estado === "procesando";
    if (veniaLeyendo.current && !lee) {
      void qc.invalidateQueries({ queryKey: claveDeLasActas(oportunidadId) });
    }
    veniaLeyendo.current = lee;
  }, [trabajo?.estado, oportunidadId, qc]);

  return {
    actas,
    leyendo: trabajo?.estado === "procesando" || pedido.isPending,
    leida: trabajo?.estado === "listo",
    error: trabajo?.estado === "error" ? trabajo.error : null,
    evaluacion:
      trabajo?.estado === "listo"
        ? (trabajo.resultado?.evaluacion ?? null)
        : null,
    sePuedeLeer: actas.length > 0 || actaPublicada,
    leer: () => pedido.mutate(),
  };
}
