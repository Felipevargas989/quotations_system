import { cerebroPara } from 'src/cerebro/cerebro';
import {
  loQueHayQueRevisar,
  prometeRespuesta,
} from '../sugerencias/lo-que-sugiere';

/** Lo que el motor revisa antes de mandar lo que escribió Bela. */
describe('la red de precios y enlaces', () => {
  const sabe = cerebroPara(1, 'atender');

  it('deja pasar lo que está escrito', () => {
    expect(
      loQueHayQueRevisar(
        'Son $10.000, o 10 mil, y $7.500 desde las 16:00. La carta: https://menu.fu.do/entrepinosquillon/qr-menu.',
        sabe,
      ),
    ).toEqual([]);
  });

  it.each(['$130.000', '5.000 pesos', '25 mil', 'www.otra-pagina.cl'])(
    'avisa por %s',
    (texto) => {
      expect(loQueHayQueRevisar(`Cuesta ${texto}`, sabe)).toHaveLength(1);
    },
  );
});

describe('la entrada multiplicada', () => {
  const sabe = cerebroPara(1, 'atender');

  it.each([
    'Cuesta $10.000 por persona. Serían 4 entradas, $40.000 en total.',
    'La entrada es de $10.000. Por cuatro, $40.000.',
  ])('deja pasar la cuenta clara: %s', (texto) => {
    expect(loQueHayQueRevisar(texto, sabe)).toEqual([]);
  });

  it.each([
    'Son $40.000 por las 4 personas.',
    'La entrada es de $10.000 y la cabaña cuesta $130.000.',
    'La entrada es de $10.000, de 13:00 a 19:00, y la cabaña $130.000.',
  ])('avisa si no se ve de dónde sale: %s', (texto) => {
    expect(loQueHayQueRevisar(texto, sabe)).toHaveLength(1);
  });
});

describe('la cuenta con un precio ya dicho en el chat (§83)', () => {
  const sabe = cerebroPara(1, 'atender');
  const texto =
    'Para los 2 serían $20.000 si llegan antes de las 16:00, o $15.000 desde las 16:00.';

  it('pasa si ya se le dijo el precio por persona', () => {
    expect(loQueHayQueRevisar(texto, sabe, [], [], [10_000, 7_500])).toEqual(
      [],
    );
  });

  it('un precio dicho que no está aprobado no sirve de base', () => {
    expect(
      loQueHayQueRevisar('Para los 2, $26.000.', sabe, [], [], [13_000]),
    ).toHaveLength(1);
  });
});

describe('si promete una respuesta (§83)', () => {
  it.each([
    ['Eso lo revisamos y te lo confirmamos por aquí.', true],
    ['Eso lo ve recepción y te responde por aquí.', true],
    ['Recepción te confirma el valor.', true],
    ['La entrada cuesta $10.000 por persona.', false],
    ['Se paga en recepción al llegar.', false],
  ])('%s: %s', (texto, si) => {
    expect(prometeRespuesta(texto)).toBe(si);
  });
});
