import {
  elQueFalta,
  plazo,
  proximaFecha,
  trasEnviarla,
} from '../../../seguimiento/proximo';

// Cuándo toca el próximo, según cuánto falta (doc 18 §13).
describe('el próximo seguimiento', () => {
  const HOY = '2026-12-27';
  it.each([
    ['2027-01-05', 3],
    ['2027-01-15', 5],
    ['2027-02-15', 7],
    ['2027-04-10', 14],
    ['2027-06-01', 21],
  ])('evento el %s: en %i días', (evento, dias) =>
    expect(plazo(evento, HOY)).toBe(dias),
  );
  it('nunca después de dos días antes del evento', () => {
    expect(proximaFecha('2026-12-31', HOY)).toBe('2026-12-29');
    expect(proximaFecha('2026-12-29', HOY)).toBe(HOY);
    expect(proximaFecha('2026-12-28', HOY)).toBeNull();
  });
  it('sin fecha de evento, a la semana', () =>
    expect(proximaFecha(null, HOY)).toBe('2027-01-03'));
  it('el primero, a la semana aunque falten meses', () =>
    expect(elQueFalta('2027-11-27', ['2026-12-25T15:00:00Z', null])).toBe(
      '2027-01-01',
    ));
  it('una vendida no agenda seguimiento', () => {
    const q = { event_date: '2099-01-01' };
    expect(trasEnviarla({ ...q, quotation_status: 'aceptada' })).toBeNull();
    expect(trasEnviarla({ ...q, quotation_status: 'enviada' })).toMatch(/^20/);
  });
});
