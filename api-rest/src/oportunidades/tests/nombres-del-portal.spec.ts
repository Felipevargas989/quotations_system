import {
  conNombresDelPortal,
  nombreParaElPortal,
} from '../postulacion/nombres-del-portal';

const largo = (s: string) => [...s].length;

describe('nombres del portal: 70 caracteres como máximo (decisión 149)', () => {
  it('un nombre corto no cambia', () => {
    expect(nombreParaElPortal('Programa de integridad - firmado.pdf')).toBe(
      'Programa de integridad - firmado.pdf',
    );
  });

  it('la 3567-50-LE26: el formulario técnico queda en 70, cortado en un espacio', () => {
    const n = nombreParaElPortal(
      'Formulario Oferta Técnica - Contratación Suministro de Recreación y Alimentación Para “CIERRE PROGRAMA DE LA MUJER 2026” - firmado.pdf',
    );
    expect(largo(n)).toBeLessThanOrEqual(70);
    expect(n).toBe(
      'Formulario Oferta Técnica - Contratación Suministro de Recreación.pdf',
    );
    expect(n).not.toMatch(/[“”"]/);
  });

  it('saca primero el código de la licitación', () => {
    const n = nombreParaElPortal(
      'Formulario de Identificación del oferente (Carta de presentación) 3567-50-LE26 - firmado.pdf',
    );
    expect(n).not.toContain('3567-50-LE26');
    expect(largo(n)).toBeLessThanOrEqual(70);
    expect(n).toBe(
      'Formulario de Identificación del oferente (Carta de presentación).pdf',
    );
  });

  it('acorta solo el nombre, no las carpetas, y no repite nombres', () => {
    const base = 'A'.repeat(90);
    const r = conNombresDelPortal([
      { nombre: `1. Administrativa/${base}1.pdf` },
      { nombre: `1. Administrativa/${base}2.pdf` },
      { nombre: `2. Técnica/Fotos del recinto/foto.jpg` },
    ]);
    const [a, b, c] = r.map((x) => x.nombre);
    expect(a.startsWith('1. Administrativa/')).toBe(true);
    expect(largo(a.split('/').pop()!)).toBeLessThanOrEqual(70);
    expect(largo(b.split('/').pop()!)).toBeLessThanOrEqual(70);
    expect(a).not.toBe(b);
    expect(b).toMatch(/ \(2\)\.pdf$/);
    expect(c).toBe('2. Técnica/Fotos del recinto/foto.jpg');
  });
});
