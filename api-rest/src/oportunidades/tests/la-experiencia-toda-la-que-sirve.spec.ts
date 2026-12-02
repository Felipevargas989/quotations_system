import {
  instruccionesDeLaExperiencia,
  MAX_ELEGIDAS,
} from '../postulacion/la-experiencia';

// Decisión 156 (01-12). Felipe, cuando «Validar todo» le aconsejó sumar más
// órdenes al Formulario N°3 que había armado la misma IA: "lo que tiene que
// hacer es ver cómo hacer el formulario para sacar el máximo puntaje, sumar
// la mayor cantidad de experiencia y si no pedirme más".

describe('la experiencia: toda la que sirve (decisión 156)', () => {
  const t = instruccionesDeLaExperiencia();

  it('elige todas las parecidas del período, no solo las justas para el máximo', () => {
    expect(t).toContain(
      'Elige TODAS las parecidas que caen en el período, hasta 15',
    );
    expect(t).not.toContain('más DOS de reserva');
    expect(MAX_ELEGIDAS).toBe(15);
  });

  it('si no alcanzan con holgura, pide más', () => {
    expect(t).toContain('PIDE MÁS: dilo en nota');
  });

  it('sigue valiendo solo lo parecido y con respaldo', () => {
    expect(t).toContain('Solo contratos PARECIDOS a lo que se licita');
    expect(t).toContain('Solo puedes elegir experiencias CON respaldo');
  });
});
