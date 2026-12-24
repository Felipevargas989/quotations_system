import { esDeMeta } from '../archivos.service';
import type { Canal, Conversacion } from '../conversaciones.repository';
import {
  AUTOMATICA,
  automaticas,
  RespuestasAutomaticas,
  type DeLaPagina,
} from '../respuestas-automaticas';
import { puedeRetomar } from '../sola/quien-atiende';

const T = Date.parse('2026-12-24T04:11:26Z');
const m = (id: string, seg: number, texto: string, delCliente = false) => ({
  id,
  texto,
  delCliente,
  enviadoEn: new Date(T + seg * 1000).toISOString(),
});
const CHAT: DeLaPagina[] = [
  m('clic', -1, 'Ana Soto respondió un anuncio.'),
  m('saludo', -1, 'Hola, bienvenidos'),
  m('c', 0, '¿La tinaja viene incluida?', true),
  m('auto', 2, 'La tinaja va aparte'),
  m('persona', 240, 'Hola, ¿para qué fechas?'),
];

describe('lo que Meta contesta sola', () => {
  it('el saludo y la respuesta; no el clic ni lo de una persona', () => {
    expect(automaticas(CHAT, []).map((x) => x.id)).toEqual(['saludo', 'auto']);
  });

  it('lo que ya está no se repite, ni lo nuestro que va saliendo', () => {
    const ya = [
      { id_externo: 'saludo', texto: 'Hola, bienvenidos' },
      { id_externo: null, texto: 'La tinaja va aparte' },
    ];
    expect(automaticas(CHAT, ya)).toEqual([]);
  });

  it('se guardan firmadas, y al abrir se busca una vez por mensaje', async () => {
    const repo = {
      loQueSalio: jest.fn().mockResolvedValue([]),
      anotarAutomatica: jest.fn(),
    };
    const meta = { mensajesDe: jest.fn().mockResolvedValue(CHAT) };
    const r = new RespuestasAutomaticas(
      repo as never,
      meta as never,
      { llaveDe: () => 'k' } as never,
    );
    const abrir = (en: string, tipo = 'messenger') =>
      r.alAbrir(
        { tipo, activo: true, company_id: 1 } as Canal,
        {
          id: 7,
          contacto_id_externo: 'CLI',
          ultimo_del_cliente_en: en,
        } as Conversacion,
      );
    await abrir('a', 'whatsapp');
    expect(meta.mensajesDe).not.toHaveBeenCalled();
    await abrir('a');
    await abrir('a');
    expect(meta.mensajesDe).toHaveBeenCalledTimes(1);
    expect(repo.anotarAutomatica).toHaveBeenCalledTimes(2);
    expect(repo.anotarAutomatica).toHaveBeenLastCalledWith(
      1,
      7,
      expect.objectContaining({ id_externo: 'auto', autor_nombre: AUTOMATICA }),
    );
    meta.mensajesDe.mockRejectedValue(new Error('no'));
    await expect(abrir('b')).resolves.toBeUndefined();
  });

  it('no cuenta como que el equipo tomó el chat', () => {
    const chat = {
      estado: 'persona',
      asignada_a: null,
      vuelve_a: 'nueva',
    } as never;
    const sale = (autor_nombre: string | null) =>
      [
        { sentido: 'sale', autor: 'afuera', autor_nombre, estado: 'enviado' },
      ] as never;
    expect(puedeRetomar(chat, sale(AUTOMATICA))).toBe(true);
    expect(puedeRetomar(chat, sale(null))).toBe(false);
  });

  it('la foto de un anuncio se puede copiar; otra dirección, no', () => {
    expect(esDeMeta('https://www.facebook.com/ads/image/?d=A')).toBe(true);
    expect(esDeMeta('https://www.facebook.com/l.php?u=x')).toBe(false);
    expect(esDeMeta('http://www.facebook.com/ads/image/?d=A')).toBe(false);
  });
});
