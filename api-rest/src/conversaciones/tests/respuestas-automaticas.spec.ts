import { esDeMeta } from '../archivos.service';
import type { Canal, Conversacion } from '../conversaciones.repository';
import {
  AUTOMATICA,
  automaticas,
  deQuienEs,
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

  it('los avisos del agente de Meta no son una respuesta (§70)', () => {
    const avisos = [
      m('c', 0, '¿En qué consiste?', true),
      m('a', 1, 'Tu agente de IA responderá.'),
      m('b', 3, 'Tu agente de IA te ha transferido este chat.'),
    ];
    expect(automaticas(avisos, [])).toEqual([]);
    const eco = { texto: avisos[2].texto, adjuntos: [], enviadoEn: 'x' };
    expect(deQuienEs(eco, [])).toBe('nadie');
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

describe('lo que sale por Instagram (§69)', () => {
  const a = (seg: number) => new Date(T + seg * 1000).toISOString();
  const fila = (seg: number, o: object) =>
    ({
      sentido: 'sale',
      autor: 'belia',
      autor_nombre: 'Bela',
      texto: null,
      adjuntos: [],
      enviado_en: a(seg),
      ...o,
    }) as never;
  const cliente = (seg: number) =>
    fila(seg, { sentido: 'entra', autor: 'cliente', texto: '¿Cuánto cuesta?' });
  const sale = (seg: number, texto: string | null, tipo?: string) => ({
    texto,
    adjuntos: tipo ? [{ tipo, url: null }] : [],
    enviadoEn: a(seg),
  });

  it('la que contesta Meta al tiro, con texto o tarjeta', () => {
    expect(deQuienEs(sale(1, 'Con gusto'), [cliente(0)])).toBe('meta');
    expect(deQuienEs(sale(2, null, 'template'), [cliente(0)])).toBe('meta');
  });

  it('del equipo: más tarde, sin cliente, con foto o si ya atiende alguien', () => {
    expect(deQuienEs(sale(47, 'Hola'), [cliente(0)])).toBe('equipo');
    expect(deQuienEs(sale(1, 'Seguimiento'), [])).toBe('equipo');
    expect(deQuienEs(sale(3, null, 'image'), [cliente(0)])).toBe('equipo');
    const alguien = fila(-60, { autor: 'persona', autor_nombre: 'Ana' });
    expect(deQuienEs(sale(3, 'Ya'), [alguien, cliente(0)])).toBe('equipo');
  });

  it('el eco de una foto nuestra es de Eventia; el de otra cosa, no', () => {
    const foto = fila(15, { texto: null, adjuntos: [{ tipo: 'image' }] });
    expect(deQuienEs(sale(20, null, 'image'), [cliente(0), foto])).toBe(
      'eventia',
    );
    expect(deQuienEs(sale(20, null, 'video'), [cliente(0), foto])).toBe(
      'equipo',
    );
  });

  it('el eco del PDF y de las partes de un texto largo es de Eventia', () => {
    const pdf = fila(15, { texto: 'Va', adjuntos: [{ tipo: 'file' }] });
    expect(deQuienEs(sale(20, null, 'file'), [cliente(0), pdf])).toBe(
      'eventia',
    );
    const larga = fila(15, { texto: `${'a'.repeat(1100)} chao` });
    expect(deQuienEs(sale(17, 'chao'), [larga])).toBe('eventia');
    // Una persona que repite una palabra de un mensaje corto sigue siendo ella.
    const corta = fila(15, { texto: 'Hola, buenas' });
    expect(deQuienEs(sale(30, 'Hola'), [corta])).toBe('equipo');
  });

  it('espera al mensaje del cliente que viene guardándose, y la firma', async () => {
    jest.useFakeTimers();
    try {
      const repo = {
        recientesDe: jest
          .fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValue({ id: 7, mensajes: [cliente(0)] }),
        anotarAutomatica: jest.fn(),
      };
      const r = new RespuestasAutomaticas(
        repo as never,
        {} as never,
        {} as never,
      );
      const eco = { ...sale(1, 'Con gusto'), id: 'e', sentido: 'sale' };
      const canal = (tipo: string) => ({ tipo, company_id: 1 }) as Canal;
      expect(await r.esDeNadie(canal('whatsapp'), eco as never)).toBe(false);
      expect(repo.recientesDe).not.toHaveBeenCalled();
      const espera = r.esDeNadie(canal('instagram'), eco as never);
      await jest.advanceTimersByTimeAsync(2000);
      expect(await espera).toBe(true);
      expect(repo.anotarAutomatica).toHaveBeenCalledWith(
        1,
        7,
        expect.objectContaining({ id_externo: 'e', autor_nombre: AUTOMATICA }),
      );
    } finally {
      jest.useRealTimers();
    }
  });
});
