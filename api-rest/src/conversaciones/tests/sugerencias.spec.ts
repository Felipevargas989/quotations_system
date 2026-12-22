import { cerebroPara } from 'src/cerebro/cerebro';
import type { User } from 'src/users/entities/user.entity';
import { mockPinoLogger } from '../../testing/mocks';
import type { Mensaje } from '../conversaciones.repository';
import {
  comoSalio,
  conversacionParaBelia,
  loQueEspera,
  loQueHayQueRevisar,
} from '../sugerencias/lo-que-sugiere';
import { SugerenciasService } from '../sugerencias/sugerencias.service';

/**
 * LA RESPUESTA SUGERIDA (doc 28 §18). Lo que no puede fallar: que no se
 * gaste dos veces ni sobre el cupo, que un precio inventado se note, y que lo
 * que hizo el equipo quede anotado sin botar un mensaje que ya salió.
 */
const mensaje = (o: Partial<Mensaje> = {}): Mensaje => ({
  id: 10,
  sentido: 'entra',
  autor: 'cliente',
  autor_nombre: null,
  texto: 'Hola, cuánto sale la piscina?',
  adjuntos: [],
  estado: 'recibido',
  error: null,
  enviado_en: new Date(Date.now() - 60_000).toISOString(),
  ...o,
});
const CHAT = { id: 7, estado: 'persona' } as never;
const canal = (o = {}) =>
  ({ id: 5, tipo: 'messenger', activo: true, ...o }) as never;
const USUARIO = { id: 'u1', company_id: 1 } as User;
const ESCRITO = {
  accion: 'responder',
  texto: 'La entrada cuesta $10.000 por persona.',
  nota: '',
  no_supo: '',
  se_apoya_en: 'Piscinas',
};

const armar = (
  o: {
    mensajes?: Mensaje[];
    escrito?: object;
    fin?: string;
    gastado?: number;
    ya?: object | null;
  } = {},
) => {
  let guardada: object | null = o.ya ?? null;
  const repo = {
    deMensaje: jest.fn(() => Promise.resolve(guardada)),
    guardar: jest.fn((_e: number, _c: number, s: object) => {
      guardada = { id: 1, estado: 'propuesta', ...s };
      return Promise.resolve(guardada);
    }),
    pendiente: jest.fn(() => Promise.resolve(guardada)),
    resolver: jest.fn(),
    gastado: jest.fn().mockResolvedValue(o.gastado ?? 0),
  };
  const chats = {
    mensajes: jest.fn().mockResolvedValue(o.mensajes ?? [mensaje()]),
    anotar: jest.fn(),
  };
  const uso = { anotar: jest.fn() };
  const create = jest.fn().mockResolvedValue({
    stop_reason: o.fin ?? 'end_turn',
    usage: { input_tokens: 100, output_tokens: 50 },
    content: [{ type: 'text', text: JSON.stringify(o.escrito ?? ESCRITO) }],
  });
  class DePrueba extends SugerenciasService {
    protected cliente() {
      return { messages: { create } } as never;
    }
  }
  const servicio = new DePrueba(
    repo as never,
    chats as never,
    uso as never,
    mockPinoLogger() as never,
  );
  return { servicio, repo, chats, uso, create };
};

describe('cuándo piensa', () => {
  it('escribe la sugerencia y anota el gasto', async () => {
    const { servicio, uso } = armar();
    const r = await servicio.para(1, CHAT, canal());
    expect(r).toMatchObject({
      estado: 'lista',
      sugerencia: { texto: ESCRITO.texto, avisos: [], nota: null },
    });
    expect(uso.anotar).toHaveBeenCalledWith(
      expect.objectContaining({ funcion: 'atender_cliente', companyId: 1 }),
    );
  });

  it('dos pantallas a la vez pagan una sola', async () => {
    const { servicio, create } = armar();
    await Promise.all([
      servicio.para(1, CHAT, canal()),
      servicio.para(1, CHAT, canal()),
    ]);
    await servicio.para(1, CHAT, canal());
    expect(create).toHaveBeenCalledTimes(1);
  });

  it.each([
    [
      'lo último fue nuestro',
      { mensajes: [mensaje({ sentido: 'sale' })] },
      {},
      'nada',
    ],
    [
      'el cliente recién escribió',
      { mensajes: [mensaje({ enviado_en: new Date().toISOString() })] },
      {},
      'espera',
    ],
    [
      'pasaron las 24 horas',
      { mensajes: [mensaje({ enviado_en: '2026-01-01T12:00:00Z' })] },
      {},
      'nada',
    ],
    ['se acabó el cupo', { gastado: 50 }, {}, 'sin_cupo'],
    ['el canal está desconectado', {}, { activo: false }, 'nada'],
    ['ya se descartó', { ya: { id: 1, estado: 'descartada' } }, {}, 'nada'],
  ])('no gasta si %s', async (_que, o, c, estado) => {
    const { servicio, create } = armar(o);
    expect(await servicio.para(1, CHAT, canal(c))).toEqual({ estado });
    expect(create).not.toHaveBeenCalled();
  });

  it('una empresa sin su guía de atención no recibe sugerencias', async () => {
    const { servicio, create } = armar();
    expect(await servicio.para(51, CHAT, canal())).toEqual({ estado: 'nada' });
    expect(create).not.toHaveBeenCalled();
  });

  it.each(['max_tokens', 'refusal'])(
    'si termina con %s no muestra nada, pero lo gastado queda anotado',
    async (fin) => {
      const { servicio, repo, uso } = armar({ fin });
      expect(await servicio.para(1, CHAT, canal())).toEqual({
        estado: 'no_pudo',
      });
      expect(repo.guardar).not.toHaveBeenCalled();
      expect(uso.anotar).toHaveBeenCalled();
    },
  );
});

describe('lo que lee', () => {
  it('no lleva lo que no salió, lo borrado ni el nombre del equipo', () => {
    const leido = conversacionParaBelia([
      mensaje({
        sentido: 'sale',
        autor_nombre: 'Persona Equis',
        texto: 'Hola',
      }),
      mensaje({ texto: 'borrado', estado: 'borrado' }),
      mensaje({ sentido: 'sale', texto: 'no salió', estado: 'fallo' }),
      mensaje({ texto: null, adjuntos: [{ tipo: 'image' }] as never }),
    ]);
    expect(leido).toContain('[mandó: foto]');
    for (const no of ['Persona Equis', 'borrado', 'no salió'])
      expect(leido).not.toContain(no);
  });

  it('una respuesta que no salió no cuenta como respondida', () => {
    const entra = mensaje();
    expect(
      loQueEspera([
        entra,
        mensaje({ id: 11, sentido: 'sale', estado: 'fallo' }),
      ]),
    ).toBe(entra);
  });
});

describe('la red de precios y enlaces', () => {
  const sabe = cerebroPara(1, 'atender');

  it('deja pasar lo que está escrito', () => {
    expect(
      loQueHayQueRevisar(
        'Son $10.000, o 10 mil. La carta: https://menu.fu.do/entrepinosquillon/qr-menu.',
        sabe,
      ),
    ).toEqual([]);
  });

  it.each(['$130.000', '7.500 pesos', '25 mil', 'www.otra-pagina.cl'])(
    'avisa por %s',
    (texto) => {
      expect(loQueHayQueRevisar(`Cuesta ${texto}`, sabe)).toHaveLength(1);
    },
  );
});

describe('qué se hizo con ella', () => {
  it.each([
    ['Hola,  son $10.000', true, 'tal_cual'],
    ['Hola, son $10.000 por persona', true, 'corregida'],
    ['Otra cosa', false, 'no_usada'],
  ])('«%s» queda como %s · %s', (enviado, partio, estado) => {
    expect(comoSalio('Hola, son $10.000', enviado, partio)).toBe(estado);
  });

  const PASA = {
    id: 1,
    texto: 'Te responderá el equipo.',
    nota: 'Quiere rebaja.',
  };

  it('al pasar el chat deja la nota firmada por BelIA', async () => {
    const { servicio, chats } = armar({ ya: PASA });
    await servicio.alResponder(USUARIO, 7, PASA.texto, 1);
    expect(chats.anotar).toHaveBeenCalledWith(7, 1, PASA.nota, {
      id: null,
      nombre: 'BelIA',
    });
  });

  it('si la persona contestó otra cosa, no deja la nota', async () => {
    const { servicio, chats } = armar({ ya: PASA });
    await servicio.alResponder(USUARIO, 7, 'Lo vemos ahora');
    expect(chats.anotar).not.toHaveBeenCalled();
  });

  it('si no se puede anotar, no bota el mensaje que ya salió', async () => {
    const { servicio, repo } = armar({ ya: PASA });
    repo.resolver.mockRejectedValue(new Error('sin base'));
    await expect(
      servicio.alResponder(USUARIO, 7, 'x'),
    ).resolves.toBeUndefined();
  });
});
