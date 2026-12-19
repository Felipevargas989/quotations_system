import type { Company } from "../types/companies.types";

/** El mínimo de personas del formulario público (migración 255, Felipe,
 *  19-12-2026: «el piso es 10 (...) menos de 10, nada»). Cuenta adultos
 *  y niños, como el total que se guarda. Sin mínimo, nunca hay aviso. */
export const bajoElMinimo = (
  minimo: number | null | undefined,
  adultos: number,
  ninos: number,
): boolean => !!minimo && minimo > 1 && adultos + ninos < minimo;

/** Lo que edita Mi empresa: el mínimo y los dos enlaces, como texto. */
export interface GruposChicos {
  minimo: string;
  reservas: string;
  carta: string;
}

export const gruposChicosDe = (
  c?: Pick<
    Company,
    "minimo_personas_formulario" | "enlace_reservas" | "enlace_carta"
  > | null,
): GruposChicos => ({
  minimo: c?.minimo_personas_formulario
    ? String(c.minimo_personas_formulario)
    : "",
  reservas: c?.enlace_reservas || "",
  carta: c?.enlace_carta || "",
});
