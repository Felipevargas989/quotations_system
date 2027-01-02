import Anthropic from '@anthropic-ai/sdk';
import { mockPinoLogger } from '../../testing/mocks';
import { AUTOMATICA } from '../respuestas-automaticas';
import { AtiendeSolaService } from '../sola/atiende-sola.service';
import {
  elCaso,
  MOTIVOS,
  SigueLaPersona,
  VOLVIO,
} from '../sola/sigue-la-persona.service';
import { volvioTrasElSilencio } from '../sola/tras-el-silencio';
import type { Canal, Conversacion, Mensaje } from '../tipos';

jest.mock('@anthropic-ai/sdk');

/**
 * EL CLIENTE VUELVE TRAS UN DÍA CALLADO (doc 28 §103). Lo que no puede fallar:
 * que Bela tome un chat con un reclamo, o que le quite el chat a alguien que
 * lo está atendiendo.
 */
const AHORA = Date.parse('2027-01-05T15:00:00Z');
const hace = (horas: number) =>
  new Date(AHORA - horas * 3_600_000).toISOString();
let id = 0;
const m = (
  sentido: 'entra' | 'sale',
  horas: number,
  o: Partial<Mensaje> = {},
) =>
  ({
    id: ++id,
    sentido,
    autor: sentido === 'entra' ? 'cliente' : 'persona',
    autor_nombre: null,
    texto: 'hola',
    estado: sentido === 'entra' ? 'recibido' : 'enviado',
    enviado_en: hace(horas),
    ...o,
  }) as Mensaje;
const CANAL = {
  id: 1,
  tipo: 'whatsapp',
  activo: true,
  belia: 'sola',
  cuando: 'siempre',
} as Canal;
const chat = (o: Partial<Conversacion> = {}) =>
  ({
    id: 7,
    canal_id: 1,
    estado: 'persona',
    espera_equipo_en: null,
    vuelve_a: null,
    asignada_a: 'u1',
    asignada_nombre: 'Camila',
    ...o,
  }) as Conversacion;
const VUELVE = [m('entra', 31), m('sale', 30), m('entra', 0)];

describe('cuándo hay que mirarlo', () => {
  const mira = (
    c: Conversacion,
    mensajes: Mensaje[],
    canal: Partial<Canal> = {},
  ) =>
    volvioTrasElSilencio(
      { ...CANAL, ...canal } as Canal,
      c,
      mensajes,
      new Date(AHORA),
    );

  it.each([
    ['30 horas después', chat(), VUELVE, true],
    ['justo a las 24', chat(), [m('sale', 24), m('entra', 0)], true],
    ['a las 23', chat(), [m('sale', 23), m('entra', 0)], false],
    [
      'escribe dos mensajes seguidos',
      chat(),
      [m('sale', 30), m('entra', 0.1), m('entra', 0)],
      true,
    ],
    [
      'escribió a las 2 horas y nadie le contestó: se lo debemos',
      chat(),
      [m('sale', 40), m('entra', 38), m('entra', 0)],
      false,
    ],
    [
      'espera algo del equipo',
      chat({ espera_equipo_en: hace(29) }),
      VUELVE,
      false,
    ],
    ['se cerró solo y se reabrió', chat({ estado: 'nueva' }), VUELVE, true],
    [
      'ya era de Bela',
      chat({ estado: 'nueva' }),
      [m('sale', 30, { autor: 'belia' }), m('entra', 0)],
      false,
    ],
    ['nunca se le contestó', chat(), [m('entra', 30), m('entra', 0)], false],
    ['lo último es nuestro', chat(), [m('entra', 30), m('sale', 29)], false],
    [
      'lo que falló no cuenta como contestado',
      chat(),
      [
        m('sale', 40),
        m('entra', 38),
        m('sale', 30, { estado: 'fallo' }),
        m('entra', 0),
      ],
      false,
    ],
    [
      'el saludo de Meta no corta el silencio',
      chat(),
      [
        m('sale', 30),
        m('sale', 0.01, { autor: 'afuera', autor_nombre: AUTOMATICA }),
        m('entra', 0),
      ],
      true,
    ],
  ])('%s', (_q, c, mensajes, si) => {
    expect(mira(c, mensajes)).toBe(si);
  });

  it('solo donde Bela contesta sola, y nunca por correo', () => {
    expect(mira(chat(), VUELVE, { belia: 'sugiere' })).toBe(false);
    expect(mira(chat(), VUELVE, { belia: 'apagada' })).toBe(false);
    expect(mira(chat(), VUELVE, { activo: false })).toBe(false);
    expect(mira(chat(), VUELVE, { tipo: 'correo' })).toBe(false);
  });
});

describe('quién lo sigue', () => {
  beforeEach(() =>
    jest.useFakeTimers({ now: AHORA, doNotFake: ['setImmediate', 'nextTick'] }),
  );
  afterEach(() => jest.useRealTimers());

  const armar = (
    o: {
      chat?: Partial<Conversacion>;
      porQue?: string | null;
      mientras?: (c: Conversacion) => void;
    } = {},
  ) => {
    const c = chat(o.chat);
    const chats = {
      una: jest.fn(() => Promise.resolve({ ...c })),
      canales: jest.fn().mockResolvedValue([CANAL]),
      mensajes: jest.fn().mockResolvedValue(VUELVE),
      anotar: jest.fn().mockResolvedValue(undefined),
      cambiar: jest.fn((_i: number, _e: number, x: object) => {
        Object.assign(c, x);
        return Promise.resolve();
      }),
    };
    const sigue = {
      porQue: jest.fn(() => {
        o.mientras?.(c);
        return Promise.resolve(o.porQue ?? null);
      }),
    };
    const sugerencias = {
      para: jest.fn().mockResolvedValue({ estado: 'nada' }),
    };
    const encargado = { asignar: jest.fn().mockResolvedValue(undefined) };
    const nada = {} as never;
    const servicio = new AtiendeSolaService(
      chats as never,
      sugerencias as never,
      nada,
      nada,
      nada,
      nada,
      encargado as never,
      mockPinoLogger() as never,
      nada,
      sigue as never,
    );
    // El silencio de siempre antes de contestar ya pasó.
    jest
      .spyOn(servicio as unknown as { esperar: () => Promise<void> }, 'esperar')
      .mockImplementation(() => {
        jest.setSystemTime(Date.now() + 60_000);
        return Promise.resolve();
      });
    return { servicio, c, chats, sigue, sugerencias, encargado };
  };
  const nota = (x: ReturnType<typeof armar>) =>
    String((x.chats.anotar.mock.calls as unknown[][])[0]?.[2]);

  it('sin nada pendiente lo retoma Bela y queda sin encargado', async () => {
    const x = armar();
    await x.servicio.alLlegar(1, 7);
    expect(x.c).toMatchObject({ estado: 'nueva', asignada_a: null });
    expect(x.sugerencias.para).toHaveBeenCalled();
    expect(x.encargado.asignar).not.toHaveBeenCalled();
    expect(nota(x)).toContain('lo retoma Bela. Lo llevaba Camila.');
  });

  it('con un reclamo sigue la misma persona, en «Por atender»', async () => {
    const x = armar({ porQue: MOTIVOS.reclamo });
    await x.servicio.alLlegar(1, 7);
    expect(x.c).toMatchObject({ estado: 'persona', asignada_a: 'u1' });
    expect(x.c.espera_equipo_en).toBeTruthy();
    expect(x.sugerencias.para).not.toHaveBeenCalled();
    expect(nota(x)).toContain('reclamo');
    await x.servicio.alLlegar(1, 7);
    expect(x.sigue.porQue).toHaveBeenCalledTimes(1);
  });

  it('un reclamo que se había cerrado solo vuelve a una persona', async () => {
    const x = armar({
      chat: { estado: 'nueva', asignada_a: null },
      porQue: MOTIVOS.reclamo,
    });
    await x.servicio.alLlegar(1, 7);
    expect(x.c.estado).toBe('persona');
    expect(x.encargado.asignar).toHaveBeenCalled();
    expect(x.sugerencias.para).not.toHaveBeenCalled();
  });

  it('si alguien lo toma mientras lo lee, no se lo quita', async () => {
    const x = armar({
      mientras: (c) => Object.assign(c, { asignada_a: 'u2' }),
    });
    await x.servicio.alLlegar(1, 7);
    expect(x.c).toMatchObject({ estado: 'persona', asignada_a: 'u2' });
    expect(x.chats.anotar).not.toHaveBeenCalled();
    expect(x.sugerencias.para).not.toHaveBeenCalled();
  });
});

describe('lo que lee antes de retomarlo', () => {
  const leer = (parse: jest.Mock) => {
    (Anthropic as unknown as jest.Mock).mockImplementation(() => ({
      messages: { parse },
    }));
    const uso = { anotar: jest.fn().mockResolvedValue(undefined) };
    const s = new SigueLaPersona(
      {
        notas: jest
          .fn()
          .mockResolvedValue([{ texto: 'Pide plata', created_at: hace(30) }]),
      } as never,
      uso as never,
      mockPinoLogger() as never,
    );
    return { uso, porQue: () => s.porQue(1, 7, VUELVE) };
  };
  const LIMPIO = {
    reclamo: 'no_hubo',
    deuda: 'no_hay',
    es_empresa: false,
    se_entiende: true,
  };
  const dice = (leyo: object | null) =>
    jest.fn().mockResolvedValue({
      usage: { input_tokens: 10, output_tokens: 2 },
      parsed_output: leyo && { ...LIMPIO, ...leyo },
    });

  it('libre: Bela; lo demás dice por qué', async () => {
    expect(await leer(dice({})).porQue()).toBeNull();
    expect(await leer(dice({ reclamo: 'abierto' })).porQue()).toBe(
      MOTIVOS.reclamo,
    );
  });

  it.each([
    [{ reclamo: 'cliente_conforme', deuda: 'cumplida' }, 'libre'],
    [{ reclamo: 'abierto', es_empresa: true }, 'reclamo'],
    [{ deuda: 'pendiente' }, 'le_debemos'],
    [{ es_empresa: true }, 'empresa'],
    [{ se_entiende: false }, 'duda'],
    [{ reclamo: 'otra cosa' }, 'duda'],
  ])('%j es %s', (leyo, caso) => {
    expect(elCaso({ ...LIMPIO, ...leyo })).toBe(caso);
  });

  it('si la IA falla o no contesta, sigue la persona', async () => {
    expect(
      await leer(jest.fn().mockRejectedValue(new Error('caída'))).porQue(),
    ).toBe(MOTIVOS.duda);
    expect(await leer(dice(null)).porQue()).toBe(MOTIVOS.duda);
  });

  it('le marca dónde empieza lo nuevo', async () => {
    const parse = dice({});
    await leer(parse).porQue();
    const [pedido] = parse.mock.calls[0] as [
      { messages: { content: string }[] },
    ];
    const [antes, despues] = pedido.messages[0].content.split(VOLVIO);
    expect(antes).toContain('EQUIPO: hola');
    expect(despues.match(/CLIENTE/g)).toHaveLength(1);
  });

  it('lee las notas del equipo y anota lo que gastó', async () => {
    const parse = dice({});
    const x = leer(parse);
    await x.porQue();
    expect(JSON.stringify(parse.mock.calls[0])).toContain('Pide plata');
    expect(x.uso.anotar).toHaveBeenCalledWith(
      expect.objectContaining({ funcion: 'retomar_chat' }),
    );
  });
});
