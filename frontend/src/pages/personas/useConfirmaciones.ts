import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "../../components/toast/Toast";
import {
  getConfirmaciones,
  marcarEnviado,
  prepararEnlaces,
  type PersonaConTurnos,
} from "../../services/turnos.service";
import { humanizeApiError } from "../../utils/apiErrors";
import { hoyEnChile } from "../../utils/dates";

// QUIÉN CONFIRMÓ Y EL LINK DE CADA UNO (doc 10 §27). Lo comparten la ficha
// de la persona y la planificación.

export const CONFIRMACIONES = ["people", "confirmaciones"] as const;

const firmaDe = (ps: readonly PersonaConTurnos[]) =>
  ps
    .flatMap((p) => p.turnos.map((t) => `${String(t.id)}${t.estado}`))
    .join("|");

const ultima = new Map<string, string>();

export function useConfirmaciones(
  desde: string,
  hasta: string,
  persona?: number,
) {
  const qc = useQueryClient();
  const hoy = hoyEnChile();
  // Lo que ya pasó no se confirma.
  const inicio = desde > hoy ? desde : hoy;
  const { data } = useQuery({
    queryKey: [...CONFIRMACIONES, inicio, hasta, persona ?? null],
    queryFn: () => getConfirmaciones(inicio, hasta, persona),
    enabled: hasta >= inicio,
    // Las respuestas llegan de afuera: se mira cada 10 segundos con la
    // pantalla a la vista, y apenas se vuelve a ella (Felipe, 12-12).
    refetchInterval: 10_000,
    refetchOnWindowFocus: "always",
  });

  // Si alguien respondió, la sábana se vuelve a leer: se pone verde sola.
  const clave = `${inicio}|${hasta}|${String(persona ?? "")}`;
  useEffect(() => {
    if (!data) return;
    const firma = firmaDe(data.personas);
    const antes = ultima.get(clave);
    ultima.set(clave, firma);
    if (antes !== undefined && antes !== firma)
      void qc.invalidateQueries({ queryKey: ["people", "staff-semana"] });
  }, [data, clave, qc]);

  const personas = data?.personas ?? [];

  const { mutate: preparar } = useMutation({
    mutationFn: () => prepararEnlaces(inicio, hasta, persona),
    onSuccess: () => qc.invalidateQueries({ queryKey: CONFIRMACIONES }),
    onError: (e: unknown) => toast.error(humanizeApiError(e)),
  });

  return {
    cargado: data !== undefined,
    personas,
    preparar,
    sinLink: personas.filter(
      (p) =>
        !p.enlace &&
        !p.bloqueada &&
        p.turnos.some((t) => t.estado === "pendiente"),
    ).length,
  };
}

/** Deja listos los links que falten apenas se van a usar: nadie tiene que
 *  apretar «preparar». No envía nada. */
export function usePrepararSolo(sinLink: number, preparar: () => void) {
  const falta = sinLink > 0;
  useEffect(() => {
    if (falta) preparar();
  }, [falta, preparar]);
}

export function useEnviado() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: marcarEnviado,
    onSuccess: () => qc.invalidateQueries({ queryKey: CONFIRMACIONES }),
  });
}
