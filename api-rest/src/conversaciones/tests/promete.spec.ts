import { prometeQueOtroResponde } from '../promete';
import { SalidaDelChat } from '../salida.service';

/** PROMETER NO ES CONTESTAR (doc 28 §104): frases reales del equipo. */
it.each([
  'Con gusto 💛 Un ejecutivo la atiende por este chat, de 9:00 a 19:00.',
  'Gracias por el video, Emilio. Recepción lo ve junto con tu propuesta y te responde por aquí.',
  'Gracias, recibimos tu comprobante: recepción lo revisa y te confirma por aquí.',
  'El valor con el convenio te lo confirma el ejecutivo que te atiende.',
  'Lamentamos lo que nos muestras. Recepción lo solucionará a la brevedad.',
])('sigue pendiente: %s', (t) => expect(prometeQueOtroResponde(t)).toBe(true));

it.each([
  'Perfecto, Ruth. Cuando mandes el comprobante, recepción lo revisa y te confirma por aquí.',
  'Si lo quieren agregar, recepción lo ve y te confirma por aquí.',
  'Perfecto, Carmen. Recepción los espera para recibir la cabaña 9',
  'Desayuno ejecutivo: palta, bollería dulce.',
  'La entrada se paga en recepción al llegar.',
  '¿Te interesa todavía? Respóndenos por aquí y lo vemos.',
  null,
])('es una respuesta: %s', (t) =>
  expect(prometeQueOtroResponde(t)).toBe(false),
);

describe('al contestar una persona', () => {
  const salir = async (texto: string, espera: string | null) => {
    const cambiar = jest.fn().mockResolvedValue(undefined);
    const repo = {
      anotarSalida: jest.fn().mockResolvedValue(1),
      marcarEnviado: jest.fn().mockResolvedValue(undefined),
      mensajes: jest.fn().mockResolvedValue([]),
      cambiar,
    };
    const nada = {} as never;
    await new SalidaDelChat(nada, repo as never, nada, nada, nada).salir(
      { id: 1, company_id: 1, tipo: 'prueba' } as never,
      { id: 7, estado: 'persona', espera_equipo_en: espera } as never,
      texto,
      { id: 'u', full_name: 'Recepción' } as never,
    );
    return (cambiar.mock.calls[0] as [number, number, object])[2];
  };
  const ANTES = '2026-12-27T18:22:54Z';

  it('si promete a otro, sigue esperando desde la misma hora', async () => {
    expect(await salir('Un ejecutivo la atiende por aquí.', ANTES)).toEqual(
      expect.objectContaining({ espera_equipo_en: ANTES }),
    );
  });
  it('si contesta, deja de esperar', async () => {
    expect(await salir('Son $34.300 por persona.', ANTES)).toEqual(
      expect.objectContaining({ espera_equipo_en: null }),
    );
  });
});
