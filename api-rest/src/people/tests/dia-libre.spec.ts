import { esJornadaExtra } from '../people.service';
import { esDiaLibre, rigeElTurno } from '../utils/dia-libre';
import { leTocaPlanta } from '../utils/tipo-vigente';

// El turno rotativo (doc 10 §24): el 4x4 de recepción que «se va
// corriendo» — Scarlette trabaja del 9 al 12 de diciembre y descansa del
// 13 al 16, y así hasta febrero.
const turno = {
  trabaja: 4,
  descansa: 4,
  desde: '2026-12-09',
  hasta: '2027-02-28',
};
// Días fijos: libra jueves, viernes y sábado.
const scarlette = { days_off: [4, 5, 6], turno_rotativo: turno };

describe('esDiaLibre — el turno rotativo', () => {
  it('cuenta el ciclo desde «desde», que trabaja', () => {
    const trabaja = ['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12'];
    const descansa = ['2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16'];
    for (const d of trabaja) expect(esDiaLibre(scarlette, d)).toBe(false);
    for (const d of descansa) expect(esDiaLibre(scarlette, d)).toBe(true);
    // El ciclo vuelve a partir el 17, y sigue corriéndose en enero.
    expect(esDiaLibre(scarlette, '2026-12-17')).toBe(false);
    expect(esDiaLibre(scarlette, '2027-01-02')).toBe(false); // día 24: trabaja
    expect(esDiaLibre(scarlette, '2027-01-06')).toBe(true); // día 28: descansa
  });

  it('dentro del turno no mira los días fijos', () => {
    // Jueves 10: día libre fijo, pero en el turno trabaja.
    expect(esDiaLibre(scarlette, '2026-12-10')).toBe(false);
    // Domingo 13: día laboral fijo, pero en el turno descansa.
    expect(esDiaLibre(scarlette, '2026-12-13')).toBe(true);
  });

  it('fuera de la ventana rigen los días fijos', () => {
    expect(rigeElTurno(turno, '2026-12-08')).toBe(false);
    expect(esDiaLibre(scarlette, '2026-12-05')).toBe(true); // sábado
    expect(esDiaLibre(scarlette, '2026-12-06')).toBe(false); // domingo
    expect(rigeElTurno(turno, '2027-02-28')).toBe(true);
    expect(esDiaLibre(scarlette, '2027-03-04')).toBe(true); // jueves
    expect(esDiaLibre(scarlette, '2027-03-07')).toBe(false); // domingo
  });

  it('sin «hasta» el turno no termina', () => {
    const sinFin = { ...scarlette, turno_rotativo: { ...turno, hasta: null } };
    expect(rigeElTurno(sinFin.turno_rotativo, '2030-01-01')).toBe(true);
  });

  it('sin turno, todo como antes', () => {
    expect(esDiaLibre({ days_off: [0] }, '2026-12-06')).toBe(true);
    expect(esDiaLibre({ days_off: null }, '2026-12-06')).toBe(false);
  });

  it('la proyección y la pregunta del día extra usan el turno', () => {
    const persona = {
      ...scarlette,
      status: 'activa',
      default_kind: 'planta',
      default_role_id: 32,
      historial_tipo: [],
    };
    expect(leTocaPlanta(persona, '2026-12-10')).toBe(true);
    expect(leTocaPlanta(persona, '2026-12-13')).toBe(false);
    // En su descanso del turno, venir es día extra (freelance)…
    expect(esJornadaExtra(persona, { day: '2026-12-13', role_id: 32 })).toBe(
      true,
    );
    // …y en su día de turno, no.
    expect(esJornadaExtra(persona, { day: '2026-12-10', role_id: 32 })).toBe(
      false,
    );
  });
});
