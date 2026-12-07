// EL DÍA LIBRE DE LA PLANTA (doc 10 §2 y §24)
//
// Gemela de `api-rest/src/people/utils/dia-libre.ts`: si se cambia una,
// se cambia la otra (las dos apps no comparten código). Una sola
// pregunta para toda la pantalla: ¿ese día es libre para esa persona?
// Con el TURNO ROTATIVO vigente (el 4x4 de recepción, 06-12-2026) manda
// el ciclo; fuera de su ventana, los días fijos de la semana.

export interface TurnoRotativo {
  trabaja: number;
  descansa: number;
  /** AAAA-MM-DD: el primer día del ciclo, que trabaja. */
  desde: string;
  /** AAAA-MM-DD o null (sin fin). */
  hasta?: string | null;
}

export interface ConDiasLibres {
  days_off?: number[] | null;
  turno_rotativo?: TurnoRotativo | null;
}

const MS_DIA = 86_400_000;
const aUTC = (dia: string) => Date.parse(`${dia.slice(0, 10)}T00:00:00Z`);

export const rigeElTurno = (
  turno: TurnoRotativo | null | undefined,
  fecha: string,
): turno is TurnoRotativo => {
  if (!turno) return false;
  const d = fecha.slice(0, 10);
  if (d < turno.desde) return false;
  if (turno.hasta && d > turno.hasta) return false;
  return true;
};

export const trabajaEnElTurno = (turno: TurnoRotativo, fecha: string) => {
  const ciclo = turno.trabaja + turno.descansa;
  const n = Math.round((aUTC(fecha) - aUTC(turno.desde)) / MS_DIA);
  return ((n % ciclo) + ciclo) % ciclo < turno.trabaja;
};

export const esDiaLibre = (
  persona: ConDiasLibres | null | undefined,
  fecha: string,
): boolean => {
  if (!persona) return false;
  if (rigeElTurno(persona.turno_rotativo, fecha))
    return !trabajaEnElTurno(persona.turno_rotativo, fecha);
  return (persona.days_off ?? []).includes(new Date(aUTC(fecha)).getUTCDay());
};
