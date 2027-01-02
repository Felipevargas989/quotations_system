import { limpiarBusqueda } from '../libros';

describe('lo que se busca en los libros', () => {
  it('un RUT queda en su número, como está en los libros', () => {
    expect(limpiarBusqueda('76.123.456-K')).toBe('76123456');
    expect(limpiarBusqueda(' 9123456-7 ')).toBe('9123456');
    expect(limpiarBusqueda('76.123.456')).toBe('76123456');
  });

  it('un nombre, sin tildes ni mayúsculas', () => {
    expect(limpiarBusqueda('Viñas Ñuble')).toBe('vinas nuble');
  });

  it('el número de un asiento o de una factura queda igual', () => {
    expect(limpiarBusqueda('2047')).toBe('2047');
    expect(limpiarBusqueda('FACT-2025')).toBe('fact-2025');
    expect(limpiarBusqueda()).toBe('');
  });
});
