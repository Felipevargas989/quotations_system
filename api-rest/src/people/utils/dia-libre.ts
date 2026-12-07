// EL DÍA LIBRE DE LA PLANTA (doc 10 §2 y §24)
//
// Una sola pregunta para todo el motor: ¿ese día es libre para esa
// persona? Hasta el 06-12-2026 era solo `days_off` (días fijos de la
// semana). Desde ese día existe también el TURNO ROTATIVO (4x4 de
// recepción: «se va corriendo, no es fijo», Felipe): dentro de su
// ventana manda el ciclo; fuera de ella, los días fijos.
//
// La pantalla tiene su gemela en `frontend/src/utils/diaLibre.ts`: si se
// cambia una, se cambia la otra (las dos apps no comparten código).

export interface TurnoRotativo {
  /** Días seguidos que trabaja (el primero es «desde»). */
  trabaja: number;
  /** Días seguidos que descansa después. */
  descansa: number;
  /** AAAA-MM-DD: el primer día del ciclo, que trabaja. */
  desde: string;
  /** AAAA-MM-DD o null (sin fin): el último día que rige el turno. */
  hasta?: string | null;
}

export interface ConDiasLibres {
  days_off?: number[] | null;
  turno_rotativo?: TurnoRotativo | null;
}

const MS_DIA = 86_400_000;
const aUTC = (dia: string) => Date.parse(`${dia.slice(0, 10)}T00:00:00Z`);

/** ¿El turno rotativo rige ese día? */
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

/** Dentro del turno: ¿le toca trabajar ese día? */
export const trabajaEnElTurno = (turno: TurnoRotativo, fecha: string) => {
  const ciclo = turno.trabaja + turno.descansa;
  const n = Math.round((aUTC(fecha) - aUTC(turno.desde)) / MS_DIA);
  return ((n % ciclo) + ciclo) % ciclo < turno.trabaja;
};

/** ¿Ese día es libre? Con el turno vigente manda el ciclo; si no, sus
 *  días fijos de la semana (0=domingo…6=sábado). */
export const esDiaLibre = (persona: ConDiasLibres, fecha: string): boolean => {
  if (rigeElTurno(persona.turno_rotativo, fecha))
    return !trabajaEnElTurno(persona.turno_rotativo, fecha);
  return (persona.days_off ?? []).includes(new Date(aUTC(fecha)).getUTCDay());
};
