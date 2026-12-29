import { loQueQueda } from '../lo-que-queda';
import { AUTOMATICA } from '../respuestas-automaticas';

const m = (o: object = {}) =>
  ({
    sentido: 'entra',
    autor: 'cliente',
    autor_nombre: null,
    texto: null,
    adjuntos: [],
    estado: 'recibido',
    ...o,
  }) as never;
const BORRADO = m({ estado: 'borrado' });

describe('el cliente borró su último mensaje (§99)', () => {
  it('si era el único, nadie tiene que contestar', () => {
    const nada = {
      ultimo_mensaje: 'Mensaje borrado',
      ultimo_sentido: null,
      sin_leer: 0,
    };
    expect(loQueQueda([BORRADO])).toEqual(nada);
    // El saludo automático de Meta no es una conversación.
    expect(
      loQueQueda([
        m({ sentido: 'sale', autor: 'afuera', autor_nombre: AUTOMATICA }),
        BORRADO,
      ]),
    ).toEqual(nada);
  });

  it('si quedó una pregunta antes, sigue esperando respuesta', () => {
    expect(loQueQueda([m({ texto: '¿Valor?' }), BORRADO])).toEqual({
      ultimo_mensaje: '¿Valor?',
      ultimo_sentido: 'entra',
    });
  });

  it('si ya le habíamos contestado, queda lo nuestro', () => {
    expect(
      loQueQueda([
        m({ texto: '¿Valor?' }),
        m({ sentido: 'sale', autor: 'belia', texto: '$78.000' }),
        BORRADO,
      ]),
    ).toEqual({ ultimo_mensaje: '$78.000', ultimo_sentido: 'sale' });
  });
});
