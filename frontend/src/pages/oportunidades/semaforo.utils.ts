import type { SemanaMedida } from "../../services/semaforo.service";

// Lo que la pestaña Semáforo calcula sin llamar a nadie (decisión 161).

/** «2026-11-30» → «30-11». */
export const diaCorto = (dia: string) =>
  `${dia.slice(8, 10)}-${dia.slice(5, 7)}`;

/** De las verdes tocadas, cuántas se descartaron: el color del chip dice
 *  si el verde acierta (rojo: la mayoría se descarta). */
export const aciertoDelVerde = (
  s: Pick<SemanaMedida, "verdes_tocadas" | "verdes_descartadas">,
): { texto: string; clase: string; parte: number } | null => {
  if (s.verdes_tocadas === 0) return null;
  const parte = s.verdes_descartadas / s.verdes_tocadas;
  const clase =
    parte >= 0.75
      ? "bg-red-100 text-red-700"
      : parte >= 0.5
        ? "bg-amber-100 text-amber-700"
        : "bg-emerald-100 text-emerald-700";
  return {
    texto: `${s.verdes_descartadas} de ${s.verdes_tocadas}`,
    clase,
    parte,
  };
};
