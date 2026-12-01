import { cerebroPara, VALLE_DEL_SOL } from '../cerebro';

// EL CEREBRO COMÚN (doc 20 §15, etapa 2; Felipe, 04-11-2026: «una sola IA
// que conoce todo el sistema de operación del complejo»). Cada IA lee lo
// que le toca, y una empresa nunca lee lo de otra.

const CASA = '# Lo que sabe toda la IA de Eventia';
const COMPLEJO = '# Valle del Sol Quillón';
const ARMA = '# Cómo se arma una cotización en Valle del Sol';
const ESCRIBE = '# Cómo se escribe un correo de seguimiento en Valle del Sol';

describe('cerebroPara', () => {
  it('«Crear con IA»: lo común, lo de Valle del Sol y cómo se arma', () => {
    const t = cerebroPara(VALLE_DEL_SOL, 'armar');
    expect(t.indexOf(CASA)).toBe(0);
    expect(t.indexOf(COMPLEJO)).toBeGreaterThan(0);
    expect(t.indexOf(ARMA)).toBeGreaterThan(t.indexOf(COMPLEJO));
    expect(t).not.toContain(ESCRIBE);
  });

  it('«Generar seguimiento»: lo común, lo de Valle del Sol y cómo se escribe', () => {
    const t = cerebroPara(VALLE_DEL_SOL, 'escribir');
    expect(t).toContain(CASA);
    expect(t).toContain(COMPLEJO);
    expect(t).toContain(ESCRIBE);
    expect(t).not.toContain(ARMA);
  });

  it('BelIA lo lee todo', () => {
    const t = cerebroPara(VALLE_DEL_SOL, 'conversar');
    for (const parte of [CASA, COMPLEJO, ARMA, ESCRIBE]) {
      expect(t).toContain(parte);
    }
  });

  it('otra empresa lee solo lo común: nada de las reglas de Valle del Sol', () => {
    const t = cerebroPara(52, 'conversar');
    expect(t).toContain(CASA);
    expect(t).not.toContain('Valle del Sol Quillón:');
    expect(t).not.toContain(ARMA);
    expect(t).not.toContain('Tour operadores: 15%');
    expect(cerebroPara(null, 'armar')).toBe(cerebroPara(52, 'armar'));
  });

  it('las reglas que repetía cada IA están una sola vez', () => {
    const t = cerebroPara(VALLE_DEL_SOL, 'conversar');
    const veces = (frase: string) => t.split(frase).length - 1;
    expect(veces('Los precios del catálogo ya traen IVA.')).toBe(1);
    expect(veces('El precio no se mueve')).toBe(1);
    expect(veces('No inventes hechos.')).toBe(1);
    expect(veces('Tour operadores: 15%.')).toBe(1);
    expect(veces('Sernatur no se ofrece: va por contrato.')).toBe(1);
  });
});

describe('postular (Oportunidades, doc 20 §17)', () => {
  it('lee lo común y lo del complejo, sin las guías de armar ni de escribir', () => {
    const t = cerebroPara(VALLE_DEL_SOL, 'postular');
    expect(t).toContain('# Lo que sabe toda la IA de Eventia');
    expect(t).toContain('# Valle del Sol Quillón');
    expect(t).not.toContain('# Cómo se arma una cotización en Valle del Sol');
    expect(t).not.toContain(
      '# Cómo se escribe un correo de seguimiento en Valle del Sol',
    );
  });

  it('lee las directrices de Felipe para postular (01-12): datos siempre, criterio y [COMPLETAR] solo para decidir', () => {
    const t = cerebroPara(VALLE_DEL_SOL, 'postular');
    expect(t).toContain('# Cómo se postula (Valle del Sol)');
    expect(t).toContain('contacto@valledelsolquillon.cl');
    expect(t).toContain('30 días hábiles');
    expect(t).toContain('[COMPLETAR: propongo X, porque …]');
    expect(t).toContain('nunca son una');
    // Los valores que Felipe usó en sus 20 postulaciones firmadas.
    expect(t).toContain(
      'Contacto de facturación: Camila Carvajal, Administradora',
    );
    expect(t).toContain('«Gerente General y Representante Legal»');
    expect(t).toContain(
      'Correo del representante: felipe@valledelsolquillon.cl',
    );
    expect(t).toContain('Neto = total / 1,19');
    expect(t).toContain('«en Los Guindos 467, Quillón»');
    // Las respuestas tipo de las postulaciones de 2026.
    expect(t).toContain('«NO he sido condenado»');
    expect(t).toContain('E109.036/2025');
    expect(t).toContain('denuncias@valledelsolquillon.cl');
    expect(t).toContain('4352-103-SE23');
    expect(t).toContain('son de la competencia');
    // El recinto, medido (01-12).
    expect(t).toContain('| Salón Cúpula | 300 m² | 220 / 200 | 250 / 300 |');
    expect(t).toContain('| Terraza del restaurante | 180 m² | 120 / 120 | — |');
    expect(t).toContain('el MENOR de los dos (real o norma)');
    expect(t).toContain('Nunca declares más personas que ese aforo');
    expect(t).toContain('5 baños, 2 urinales y 5 duchas');
  });

  it('las directrices de postular no van a cotizar, a los correos ni a otra empresa', () => {
    for (const tarea of ['armar', 'escribir', 'conversar'] as const) {
      expect(cerebroPara(VALLE_DEL_SOL, tarea)).not.toContain(
        '# Cómo se postula',
      );
    }
    expect(cerebroPara(51, 'postular')).not.toContain('# Cómo se postula');
  });
});
