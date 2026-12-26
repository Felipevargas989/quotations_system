import { cerebroPara } from 'src/cerebro/cerebro';
import type { User } from 'src/users/entities/user.entity';
import { mockPinoLogger } from '../../testing/mocks';
import type { Mensaje } from '../conversaciones.repository';
import {
  comoSalio,
  conversacionParaBelia,
  loQueEspera,
  loQueHayQueRevisar,
  prometeRespuesta,
} from '../sugerencias/lo-que-sugiere';
import { SugerenciasService } from '../sugerencias/sugerencias.service';
import { SIN_COTIZACION, SIN_GUARDADAS } from './piezas';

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
    aloha?: jest.Mock;
    pide?: number;
    prepara?: object;
    late?: object;
    suya?: object | null;
    guardada?: object | null;
    cotizaciones?: object;
    guardadas?: object;
    cerrados?: string[];
  } = {},
) => {
  let guardada: object | null = o.ya ?? null;
  const repo = {
    deMensaje: jest.fn(() => Promise.resolve(guardada)),
    guardar: jest.fn((_e: number, _c: number, s: object) => {
      guardada = { id: 1, estado: 'propuesta', ...s };
      return Promise.resolve(guardada);
    }),
    rehacer: jest.fn((_e: number, _c: number, id: number, s: object) => {
      guardada = { id, estado: 'propuesta', ...s };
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
  const estadias = { ver: o.aloha ?? jest.fn() };
  const usage = { input_tokens: 100, output_tokens: 50 };
  const create = jest.fn().mockResolvedValue({
    stop_reason: o.fin ?? 'end_turn',
    usage,
    content: [{ type: 'text', text: JSON.stringify(o.escrito ?? ESCRITO) }],
  });
  // Las primeras veces pide mirar las cabañas.
  for (let i = 0; i < (o.pide ?? 0); i++)
    create.mockResolvedValueOnce({
      stop_reason: 'tool_use',
      usage,
      content: [
        {
          type: 'tool_use',
          id: `t${i}`,
          name: 'consultar_cabanas',
          input: { llegada: '2027-01-05', salida: '2027-01-07', personas: 2 },
        },
      ],
    });
  const reservas = {
    preparar: jest.fn().mockResolvedValue(o.prepara),
    guardar: jest.fn(),
  };
  const pagos = {
    paraBelia: jest.fn().mockResolvedValue(o.suya ?? null),
    guardada: jest.fn().mockResolvedValue(o.guardada ?? null),
  };
  const lates = {
    ver: jest.fn().mockResolvedValue(o.late),
    guardar: jest.fn(),
  };
  if (o.late)
    create.mockResolvedValueOnce({
      stop_reason: 'tool_use',
      usage,
      content: [
        {
          type: 'tool_use',
          id: 'l',
          name: 'late_checkout',
          input: { lo_quiere: true },
        },
      ],
    });
  if (o.prepara)
    create.mockResolvedValueOnce({
      stop_reason: 'tool_use',
      usage,
      content: [
        { type: 'tool_use', id: 'r', name: 'preparar_reserva', input: {} },
      ],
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
    estadias as never,
    reservas as never,
    pagos as never,
    (o.cotizaciones ?? SIN_COTIZACION) as never,
    (o.guardadas ?? SIN_GUARDADAS) as never,
    mockPinoLogger() as never,
    lates as never,
    { diasCerrados: () => Promise.resolve(o.cerrados ?? []) } as never,
  );
  return { servicio, repo, chats, uso, create, estadias, reservas, lates };
};

describe('el recinto cerrado por un evento exclusivo (§82)', () => {
  const loQueLee = async (cerrados: string[]) => {
    const { servicio, create } = armar({ cerrados });
    await servicio.para(1, CHAT, canal());
    return (create.mock.calls as [{ messages: { content: string }[] }][])[0][0]
      .messages[0].content;
  };

  it('le llegan los días, con su nombre', async () => {
    expect(await loQueLee(['2026-12-26'])).toContain(
      '"cerrado_al_publico":["sábado 2026-12-26"]',
    );
  });

  it('sin ninguno, no se nombra', async () => {
    expect(await loQueLee([])).not.toContain('cerrado_al_publico');
  });
});

describe('el late check-out (§79)', () => {
  const PEDIDO = { reserva_id: 3, monto: 39000 };

  it('lo quiere: deja el pedido y pasa el chat, aunque ella diga responder', async () => {
    const { servicio, lates } = armar({
      late: { valor: 39000, hasta: '18:00', pedido: PEDIDO },
    });
    const r = await servicio.para(1, CHAT, canal());
    expect(lates.guardar).toHaveBeenCalledWith(1, 7, PEDIDO);
    expect(r).toMatchObject({
      sugerencia: { accion: 'pasar', puede_seguir: true },
    });
    expect(JSON.stringify(r)).toContain('$39.000');
  });

  it('si solo pregunta el valor, no deja nada', async () => {
    const { servicio, lates } = armar({
      late: { valor: 39000, hasta: '18:00' },
      escrito: { ...ESCRITO, texto: 'Son $39.000, hasta las 18:00.' },
    });
    const r = await servicio.para(1, CHAT, canal());
    expect(lates.guardar).not.toHaveBeenCalled();
    expect(r).toMatchObject({ sugerencia: { avisos: [] } });
  });
});

describe('la estadía en que quedó la conversación (§85)', () => {
  const E = { llegada: '2027-01-15', salida: '2027-01-18', personas: 4 };
  it.each([
    ['completa', E, E],
    ['sin saber cuántos son', { ...E, personas: 0 }, null],
    ['sin fechas', { llegada: '', salida: '', personas: 4 }, null],
    ['que no viene', undefined, null],
  ])('%s', async (_que, estadia, queda) => {
    const { servicio, repo } = armar({ escrito: { ...ESCRITO, estadia } });
    await servicio.para(1, CHAT, canal());
    expect(repo.guardar).toHaveBeenCalledWith(
      1,
      7,
      expect.objectContaining({ estadia: queda }),
    );
  });
});

describe('una empresa', () => {
  it.each([
    [true, 'pasar'],
    [false, 'responder'],
  ])('es_empresa %s: %s, aunque Bela quiera seguir', async (es, accion) => {
    const { servicio } = armar({ escrito: { ...ESCRITO, es_empresa: es } });
    const r = await servicio.para(1, CHAT, canal());
    expect(r).toMatchObject({ estado: 'lista', sugerencia: { accion } });
    expect(JSON.stringify(r).includes('la toma un ejecutivo')).toBe(es);
  });
});

describe('si puede seguir después de pasar (§33)', () => {
  it.each([
    [{ accion: 'pasar', puede_seguir: true }, true],
    [{ accion: 'pasar', puede_seguir: true, es_empresa: true }, false],
    [{ accion: 'pasar', puede_seguir: false }, false],
    [{ accion: 'pasar' }, false],
  ])('%j: %s', async (escrito, puede_seguir) => {
    const { servicio } = armar({ escrito: { ...ESCRITO, ...escrito } });
    expect(await servicio.para(1, CHAT, canal())).toMatchObject({
      sugerencia: { puede_seguir },
    });
  });
});

describe('los datos de un evento (doc 28 §32)', () => {
  const pedir = async (o: { escrito?: object; hecha?: boolean } = {}) => {
    const cotizaciones = {
      guardada: () => Promise.resolve(null),
      paraBelia: () =>
        Promise.resolve(
          o.hecha ? { datos: {}, montos: [], hecha: true } : null,
        ),
      seCotiza: () =>
        Promise.resolve({
          tiposDeEvento: ['Matrimonios'],
          tiposDeCliente: ['Particulares'],
          minimo: 10,
        }),
      telefonoDe: () => '+56911112222',
      preparar: jest.fn(() => ({ datos: { nombre: 'Ana' } })),
      guardar: jest.fn(),
    };
    const x = armar({ cotizaciones, escrito: { ...ESCRITO, ...o.escrito } });
    x.create.mockResolvedValueOnce({
      stop_reason: 'tool_use',
      usage: { input_tokens: 1, output_tokens: 1 },
      content: [
        { type: 'tool_use', id: 'c', name: 'preparar_cotizacion', input: {} },
      ],
    });
    await x.servicio.para(1, CHAT, canal());
    return { ...cotizaciones, create: x.create };
  };

  it('los guarda, y nunca manda el teléfono a la IA', async () => {
    const x = await pedir();
    expect(x.guardar).toHaveBeenCalledWith(1, 7, 10, { nombre: 'Ana' });
    expect(JSON.stringify(x.create.mock.calls)).not.toContain('911112222');
  });

  it('de una empresa no guarda nada', async () => {
    const x = await pedir({ escrito: { es_empresa: true } });
    expect(x.guardar).not.toHaveBeenCalled();
  });

  it('con una ya hecha no prepara otra encima', async () => {
    const x = await pedir({ hecha: true });
    expect(x.preparar).not.toHaveBeenCalled();
    expect(x.guardar).not.toHaveBeenCalled();
  });
});

describe('cuándo piensa', () => {
  it('en un canal apagado no gasta', async () => {
    const { servicio, create } = armar();
    expect(await servicio.para(1, CHAT, canal({ belia: 'apagada' }))).toEqual({
      estado: 'nada',
    });
    expect(create).not.toHaveBeenCalled();
  });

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

describe('las cabañas, desde Aloha', () => {
  const CON_PRECIO = {
    ...ESCRITO,
    texto: 'En este momento queda una: $156.000 en total.',
  };
  const VISTO = {
    cabanas: [{ opciones: [{ total: 156000, por_noche: [] }] }],
  };

  it('el precio que dio Aloha sale sin aviso y cada vuelta se paga', async () => {
    const { servicio, uso, estadias } = armar({
      pide: 1,
      escrito: CON_PRECIO,
      aloha: jest.fn().mockResolvedValue(VISTO),
    });
    expect(await servicio.para(1, CHAT, canal())).toMatchObject({
      sugerencia: { avisos: [] },
    });
    expect(estadias.ver).toHaveBeenCalledWith(
      1,
      '2027-01-05',
      '2027-01-07',
      2,
      expect.any(String),
      false,
    );
    expect(uso.anotar).toHaveBeenCalledTimes(2);
  });

  it('el precio de una fecha vecina también vale', async () => {
    const { servicio } = armar({
      pide: 1,
      escrito: CON_PRECIO,
      aloha: jest
        .fn()
        .mockResolvedValue({ cabanas: [], otras_fechas: [VISTO] }),
    });
    expect(await servicio.para(1, CHAT, canal())).toMatchObject({
      sugerencia: { avisos: [] },
    });
  });

  it('un precio que Aloha no dio sale con aviso', async () => {
    const { servicio } = armar({ escrito: CON_PRECIO });
    const r = await servicio.para(1, CHAT, canal());
    expect(r).toMatchObject({
      sugerencia: { avisos: [expect.stringContaining('156.000')] },
    });
  });

  it('si Aloha no responde, igual hay respuesta', async () => {
    const { servicio, create } = armar({
      pide: 1,
      aloha: jest.fn().mockRejectedValue(new Error('Aloha respondió 500')),
    });
    expect(await servicio.para(1, CHAT, canal())).toMatchObject({
      estado: 'lista',
    });
    expect(JSON.stringify(create.mock.calls[1])).toContain('no respondió');
  });

  it('no consulta sin fin', async () => {
    const { servicio, create, estadias } = armar({
      pide: 10,
      aloha: jest.fn().mockResolvedValue(VISTO),
    });
    expect(await servicio.para(1, CHAT, canal())).toEqual({
      estado: 'no_pudo',
    });
    expect(estadias.ver).toHaveBeenCalledTimes(3);
    expect(create).toHaveBeenLastCalledWith(
      expect.objectContaining({ tool_choice: { type: 'none' } }),
    );
    expect(JSON.stringify(create.mock.lastCall)).toContain(
      'texto nunca va vacío',
    );
  });
});

describe('la reserva que deja lista', () => {
  it('la guarda para que la apruebe una persona', async () => {
    const datos = { cabana: 'Cabaña para 2', total: 156000 };
    const { servicio, reservas } = armar({ prepara: { datos } });
    await servicio.para(1, CHAT, canal());
    expect(reservas.guardar).toHaveBeenCalledWith(1, 7, 10, datos);
  });

  it('con un dato que falta no guarda nada', async () => {
    const { servicio, reservas, create } = armar({
      prepara: { problema: 'Falta el correo' },
    });
    await servicio.para(1, CHAT, canal());
    expect(reservas.guardar).not.toHaveBeenCalled();
    expect(JSON.stringify(create.mock.calls[1])).toContain('Falta el correo');
  });
});

describe('la reserva de este chat (doc 28 §24)', () => {
  const LINK = 'https://checkout.aloha.co/s/abc';
  const SUYA = {
    datos: { situacion: 'Tomada a nombre del cliente.', como_pagar: LINK },
    montos: [156000, 78000],
    enlaces: [LINK],
    hecha: true,
  };
  const VIEJA = {
    id: 9,
    estado: 'propuesta',
    texto: 'El equipo te confirma.',
    created_at: '2026-12-22T21:00:00Z',
  };

  it('la lee, y puede repetir su monto y su link', async () => {
    const { servicio, create } = armar({
      suya: SUYA,
      escrito: { ...ESCRITO, texto: `Se confirma con $78.000: ${LINK}` },
    });
    expect(await servicio.para(1, CHAT, canal())).toMatchObject({
      sugerencia: { avisos: [] },
    });
    expect(JSON.stringify(create.mock.calls[0])).toContain('Tomada a nombre');
  });

  it('no prepara otra encima', async () => {
    const { servicio, reservas, create } = armar({
      suya: SUYA,
      prepara: { datos: { total: 1 } },
    });
    await servicio.para(1, CHAT, canal());
    expect(reservas.preparar).not.toHaveBeenCalled();
    expect(reservas.guardar).not.toHaveBeenCalled();
    expect(JSON.stringify(create.mock.calls[1])).toContain('Ya tiene una');
  });

  it('si cambió después de la sugerencia, la rehace una vez', async () => {
    const { servicio, repo, create } = armar({
      ya: VIEJA,
      guardada: { resuelta_en: '2026-12-22T21:05:00Z' },
    });
    await servicio.para(1, CHAT, canal());
    await servicio.para(1, CHAT, canal());
    expect(repo.rehacer).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['no ha cambiado', VIEJA, '2026-12-22T20:00:00Z'],
    [
      'la persona ya la usó',
      { ...VIEJA, estado: 'tal_cual' },
      '2026-12-22T21:05:00Z',
    ],
  ])('no gasta de nuevo si %s', async (_q, ya, resuelta_en) => {
    const { servicio, create } = armar({ ya, guardada: { resuelta_en } });
    await servicio.para(1, CHAT, canal());
    expect(create).not.toHaveBeenCalled();
  });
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

  it('lleva los días que vienen con su nombre, en hora de Chile', () => {
    const { calendario } = JSON.parse(
      conversacionParaBelia([], undefined, new Date('2026-12-24T02:00:00Z')),
    ) as { calendario: string[] };
    expect(calendario.slice(0, 3)).toEqual([
      'miércoles 2026-12-23',
      'jueves 2026-12-24',
      'viernes 2026-12-25',
    ]);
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

  it('al pasar el chat deja la nota firmada por Bela', async () => {
    const { servicio, chats } = armar({ ya: PASA });
    await servicio.alResponder(USUARIO, 7, PASA.texto, 1);
    expect(chats.anotar).toHaveBeenCalledWith(7, 1, PASA.nota, {
      id: null,
      nombre: 'Bela',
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

describe('las respuestas guardadas (doc 28 §41)', () => {
  let yaSalio = false;
  const guardadas = {
    paraBelia: () =>
      Promise.resolve([
        {
          ya_salio: yaSalio,
          id: 4,
          atajo: 'adultos',
          texto: 'El día completo vale $34.300 por persona.',
          cuando: 'Un club de adulto mayor pregunta por venir por el día',
          belia: true,
          pdf: { nombre: 'a.pdf', ruta: 'c1/respuestas-guardadas/a.pdf' },
        },
      ]),
  };
  const texto = 'Hola, el día completo vale $34.300 por persona.';

  it('ve la aprobada, y su monto no se avisa', async () => {
    const x = armar({
      guardadas,
      escrito: { ...ESCRITO, texto, respuesta: 4 },
    });
    expect(await x.servicio.para(1, CHAT, canal())).toMatchObject({
      sugerencia: { respuesta_id: 4, avisos: [] },
    });
    const pedido = JSON.stringify(x.create.mock.calls[0]);
    expect(pedido).toContain('Un club de adulto mayor pregunta');
    expect(pedido).not.toContain('respuestas-guardadas/a.pdf');
    // Van en la parte que se guarda en la caché, no en lo de cada chat.
    const { system, messages } = (x.create.mock.calls as unknown[][])[0][0] as {
      system: { text: string; cache_control?: object }[];
      messages: unknown;
    };
    expect(system.at(-1)?.text).toContain('respuestas_guardadas');
    expect(system.at(-1)?.cache_control).toBeDefined();
    expect(JSON.stringify(messages)).not.toContain('respuestas_guardadas');
  });

  it('con el PDF ya mandado, su monto vale y el archivo no se repite', async () => {
    yaSalio = true;
    const x = armar({
      guardadas,
      escrito: { ...ESCRITO, texto, respuesta: 4 },
    });
    expect(await x.servicio.para(1, CHAT, canal())).toMatchObject({
      sugerencia: { respuesta_id: null, avisos: [] },
    });
    expect(JSON.stringify(x.create.mock.calls[0])).toContain('pdf_ya_enviado');
    yaSalio = false;
  });

  it('una que no se le mostró no se adjunta', async () => {
    const x = armar({ guardadas, escrito: { ...ESCRITO, respuesta: 99 } });
    expect(await x.servicio.para(1, CHAT, canal())).toMatchObject({
      sugerencia: { respuesta_id: null },
    });
  });

  it('sin ella, ese monto sí se avisa', async () => {
    const x = armar({ escrito: { ...ESCRITO, texto } });
    const r = await x.servicio.para(1, CHAT, canal());
    expect(JSON.stringify(r)).toContain('34.300');
    expect(r).not.toMatchObject({ sugerencia: { avisos: [] } });
  });
});

// §84. «¿Cuánta gente hay hoy?» no se enseña: mañana es otra la respuesta.
describe('lo que se enseña y lo que es solo de este caso', () => {
  const con = async (se_ensena?: boolean) => {
    const x = armar({
      escrito: { ...ESCRITO, no_supo: 'Cuánta gente hay hoy', se_ensena },
    });
    const r = await x.servicio.para(1, CHAT, canal());
    return (r as { sugerencia: { no_supo_visto_en?: string } }).sugerencia;
  };

  it('lo de este caso no va a la lista por enseñar', async () => {
    expect(await con(false)).toMatchObject({
      no_supo: 'Cuánta gente hay hoy',
      no_supo_visto_en: expect.any(String) as string,
    });
  });

  it('lo del negocio sí, y si no lo dice también', async () => {
    expect(await con(true)).not.toHaveProperty('no_supo_visto_en');
    expect(await con()).not.toHaveProperty('no_supo_visto_en');
  });
});
