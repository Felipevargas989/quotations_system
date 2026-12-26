import { enOrden } from '../en-orden';

const m = (id: number, sentido: string, enviado_en: string, autor?: string) =>
  ({
    id,
    sentido,
    enviado_en: `2026-12-26T${enviado_en}Z`,
    autor: autor ?? (sentido === 'entra' ? 'cliente' : 'belia'),
  }) as never;
const orden = (...lista: never[]) =>
  enOrden(lista as { id: number }[] as never[]).map(
    (x) => (x as { id: number }).id,
  );

describe('el orden del chat (doc 28 §83)', () => {
  it('lo que llegó mientras Bela contestaba queda después de su respuesta', () => {
    expect(
      orden(
        m(1187, 'entra', '14:46:08.000'),
        m(1186, 'sale', '14:46:08.518'),
        m(1180, 'entra', '14:45:50.000'),
      ),
    ).toEqual([1180, 1186, 1187]);
  });

  it('dos del cliente que llegan cruzados siguen por su hora', () => {
    expect(
      orden(m(2, 'entra', '10:00:01.000'), m(1, 'entra', '10:00:05.000')),
    ).toEqual([2, 1]);
  });

  it('lo contestado desde el teléfono conserva su hora', () => {
    expect(
      orden(
        m(1, 'sale', '10:00:09.000', 'afuera'),
        m(2, 'entra', '10:00:05.000'),
      ),
    ).toEqual([2, 1]);
  });
});
