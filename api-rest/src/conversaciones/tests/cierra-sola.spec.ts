import { mockPinoLogger } from '../../testing/mocks';
import { CierraSolaService } from '../cierre/cierra-sola.service';
import {
  cuandoRecordar,
  queToca,
  recordatorio,
  recuerdaQueSigueLibre,
} from '../cierre/que-toca';
import { SigueLibreService } from '../cierre/sigue-libre.service';

/**
 * EL CIERRE SOLO (doc 28 §51). Lo que no puede fallar: cerrar el chat de
 * alguien que espera algo nuestro, y escribirle dos veces o de noche.
 */
const HORA = 3_600_000;
/** 24-12-2026 a las 12:00 de Chile. */
const CLIENTE = Date.parse('2026-12-24T15:00:00Z');
const iso = (horas: number) => new Date(CLIENTE + horas * HORA).toISOString();
const CANAL = {
  id: 1,
  company_id: 1,
  activo: true,
  belia: 'sola',
  cuando: 'siempre',
  cierra_sola: true,
} as const;
const CHAT = {
  id: 7,
  estado: 'nueva',
  ultimo_sentido: 'sale',
  ultimo_mensaje_en: iso(0.01),
  ultimo_del_cliente_en: iso(0),
  espera_equipo_en: null,
  pospuesta_hasta: null,
  recordado_en: null,
  despedida_en: null,
  etiquetas: [],
  algo_pendiente: false,
} as const;
const a = (horas: number, chat: object = {}, canal: object = {}) =>
  queToca(
    { ...CANAL, ...canal } as never,
    { ...CHAT, ...chat } as never,
    CLIENTE + horas * HORA,
  );

describe('qué toca en un chat quieto', () => {
  it('recuerda una vez, y cierra a las 48 horas', () => {
    expect(a(19)).toBeNull();
    expect(a(21.2)).toBe('recordar');
    const recordado = { recordado_en: iso(21.2), ultimo_mensaje_en: iso(21.2) };
    expect(a(23, recordado)).toBeNull();
    expect(a(47.9, recordado)).toBeNull();
    expect(a(48, recordado)).toEqual({ cerrar: 'no_respondio' });
    // Pasada la ventana de Meta ya no se le puede escribir.
    expect(a(23.6)).toBeNull();
  });

  it('lo recordado o despedido antes de su último mensaje no cuenta', () => {
    expect(a(21.2, { recordado_en: iso(-5) })).toBe('recordar');
    expect(a(3, { despedida_en: iso(-5) })).toBeNull();
  });

  it('si se despidió, cierra a las 2 horas y no le recuerda', () => {
    const adios = { despedida_en: iso(0.01) };
    expect(a(1.9, adios)).toBeNull();
    expect(a(2.1, adios)).toEqual({ cerrar: 'consulta' });
    expect(a(2.1, { ...adios, etiquetas: ['reservo_cabana'] })).toEqual({
      cerrar: 'vendido',
    });
  });

  it.each([
    ['espera al equipo', { espera_equipo_en: iso(1) }],
    ['está pospuesto', { pospuesta_hasta: iso(90) }],
    ['tiene una reserva o cotización a medias', { algo_pendiente: true }],
    ['el cliente escribió último', { ultimo_sentido: 'entra' }],
    ['ya está cerrado', { estado: 'cerrada' }],
  ])('no toca el que %s', (_que, chat) => {
    expect(a(21.2, chat)).toBeNull();
    expect(a(100, chat)).toBeNull();
  });

  it('con el interruptor apagado no hace nada', () => {
    expect(a(100, {}, { cierra_sola: false })).toBeNull();
  });

  it('al que lleva una persona no le escribe, pero lo cierra a las 48 horas de su respuesta', () => {
    const suyo = { estado: 'persona', ultimo_mensaje_en: iso(10) };
    expect(a(21.2, suyo)).toBeNull();
    expect(a(50, suyo)).toBeNull();
    expect(a(58, suyo)).toEqual({ cerrar: 'no_respondio' });
  });

  it('a quien ya reservó no le insiste', () => {
    expect(a(21.2, { etiquetas: ['reservo_cabana'] })).toBeNull();
  });
});

describe('la hora del recordatorio', () => {
  it('nunca cae de noche ni fuera de la ventana de Meta', () => {
    for (let h = 0; h < 24; h += 0.25) {
      const cliente = CLIENTE + h * HORA;
      const cuando = cuandoRecordar(cliente);
      const hora = Number(
        new Date(cuando).toLocaleString('en-GB', {
          timeZone: 'America/Santiago',
          hour: '2-digit',
        }),
      );
      expect(hora).toBeGreaterThanOrEqual(9);
      expect(hora).toBeLessThan(21);
      expect(cuando).toBeLessThan(cliente + 23.5 * HORA);
      expect(cuando).toBeGreaterThan(cliente + 3 * HORA);
    }
  });
});

describe('lo que se le escribe', () => {
  const nuestro = (texto: string, autor_nombre = 'Bela') => ({
    sentido: 'sale' as const,
    autor: autor_nombre === 'Bela' ? ('belia' as const) : ('afuera' as const),
    autor_nombre,
    estado: 'enviado' as const,
    texto,
  });
  it('depende de en qué quedó', () => {
    expect(
      recordatorio([nuestro('Nos queda la cabaña de 4. ¿Te sirve?')], []),
    ).toContain('cabaña');
    expect(recordatorio([nuestro('¿Para cuántos?')], [])).not.toContain(
      'cabaña',
    );
    expect(recordatorio([], ['cotizacion_enviada'])).toContain('cotización');
    expect(
      recordatorio(
        [
          nuestro(
            'Cuéntanos cuántas personas son',
            'Respuesta automática de Meta',
          ),
        ],
        [],
      ),
    ).not.toBeNull();
  });
  it.each([
    'Hola 💛 ¿Qué te gustaría saber: alojar en cabaña, venir por el día o hacer un evento?',
    'Desde mañana atendemos normal. ¿Querían venir por el día o alojar en cabaña?',
  ])('ofrecerle la cabaña entre otras cosas no es que la busque', (t) => {
    expect(recordatorio([nuestro(t)], [])).toContain('algo más de su consulta');
    expect(
      recordatorio([nuestro(t), nuestro('¿Para qué fecha la cabaña?')], []),
    ).toContain('¿Siguen buscando cabaña?');
  });
  const DIA = 'Por el día la entrada vale $10.000. ¿Para qué día vendrían?';
  it.each([
    [
      'ya vio el valor: no le pide de nuevo los días',
      ['Nos queda la cabaña de 4: $130.000 la noche. ¿Te acomoda?'],
      '¿Les acomoda la cabaña',
    ],
    [
      'le ofreció una fecha y no la contestó',
      ['Queda la cabaña de 6: $182.000. ¿Te sirve alguna de esas fechas?'],
      '¿Les acomoda la cabaña',
    ],
    [
      'el valor se dijo un mensaje antes',
      ['La cabaña de 4 vale $130.000.', '¿Te la dejamos 2 noches o 3?'],
      '¿Les acomoda la cabaña',
    ],
    [
      'solo falta la fecha',
      ['Sí, hay cabañas para 4. ¿Para qué fechas la buscas?'],
      'qué días les acomodan y les decimos',
    ],
    [
      'solo falta cuántos son',
      ['Del 8 al 10 nos quedan cabañas. ¿Cuántos serían?'],
      'Cuéntennos cuántos serían',
    ],
    [
      'faltan las dos',
      ['¿Para qué fechas buscas la cabaña y cuántos serían?'],
      'qué días les acomodan y cuántos son',
    ],
    [
      'terminó preguntando por el día',
      ['La cabaña de 4 vale $130.000. ¿Te sirve?', DIA],
      'algo más de su consulta',
    ],
  ])('pide solo lo que falta: %s', (_que, textos, dice) => {
    expect(
      recordatorio(
        textos.map((t) => nuestro(t)),
        [],
      ),
    ).toContain(dice);
  });
  it('el saludo de Meta que nombra la cabaña no cuenta', () => {
    expect(
      recordatorio(
        [
          nuestro(
            'La piscina va incluida con tu cabaña.',
            'Respuesta automática de Meta',
          ),
          nuestro('¿Para qué día vendrían?'),
        ],
        [],
      ),
    ).toContain('algo más de su consulta');
  });
  it('si no le preguntamos nada, no se le escribe', () => {
    expect(recordatorio([nuestro('Estamos en Quillón.')], [])).toBeNull();
  });
});

describe('«sigue libre» (§85)', () => {
  const ESTADIA = { llegada: '2099-01-15', salida: '2099-01-18', personas: 4 };
  const LIBRE = {
    cabanas: [
      {
        cabana: 'Cabaña para 4 personas',
        opciones: [
          { tarifa: 'Cabaña con desayuno y almuerzo', total: 520800 },
          { tarifa: 'Cabaña con desayuno', total: 390000 },
        ],
      },
    ],
  };
  const texto = (estadia: object | null, ver: () => unknown) =>
    new SigueLibreService(
      { estadiaDe: () => Promise.resolve(estadia) } as never,
      { ver: () => Promise.resolve().then(ver) } as never,
      mockPinoLogger() as never,
    ).texto(1, 7);

  it('con la suya libre, la nombra con sus fechas y su valor', async () => {
    expect(await texto(ESTADIA, () => LIBRE)).toBe(
      'Hola 💛 La cabaña para 4 personas del 15 al 18 de enero sigue libre: $390.000 las tres noches, con desayuno. ¿Se la dejamos lista?',
    );
    expect(
      recuerdaQueSigueLibre('Cabaña', '2027-01-30', '2027-01-31', 78000),
    ).toContain('$78.000 la noche,');
    expect(
      recuerdaQueSigueLibre('Cabaña', '2027-01-30', '2027-02-08', 702000),
    ).toContain('del 30 de enero al 8 de febrero sigue libre: $702.000 las 9');
  });

  it.each<[string, object | null, () => unknown]>([
    ['no quedó en unas fechas', null, () => LIBRE],
    ['la llegada ya pasó', { ...ESTADIA, llegada: '2020-01-01' }, () => LIBRE],
    ['ya no queda', ESTADIA, () => ({ cabanas: [], aviso: 'No queda' })],
    [
      'solo queda una más grande',
      ESTADIA,
      () => ({ ...LIBRE, aviso: 'es más grande' }),
    ],
    [
      'no se puede vender',
      ESTADIA,
      () => ({ cabanas: [{ cabana: 'x', opciones: [{ no_se_vende: 'x' }] }] }),
    ],
    [
      'no trae el valor con solo desayuno',
      ESTADIA,
      () => ({
        cabanas: [
          { cabana: 'x', opciones: [{ tarifa: 'con almuerzo', total: 9 }] },
        ],
      }),
    ],
    [
      'Aloha no responde',
      ESTADIA,
      () => {
        throw new Error('caído');
      },
    ],
  ])('no lo dice si %s', async (_que, estadia, ver) => {
    expect(await texto(estadia, ver)).toBeNull();
  });
});

describe('el reloj', () => {
  const armar = (
    chat: object,
    igual = true,
    libre: string | null = null,
    cotizaciones: object[] = [],
  ) => {
    const bitacora = { crearComoBelia: jest.fn().mockResolvedValue({}) };
    const repo = {
      canales: jest.fn().mockResolvedValue([CANAL]),
      quietas: jest.fn().mockResolvedValue([{ ...CHAT, ...chat }]),
      siSigueIgual: jest.fn().mockResolvedValue(igual),
      una: jest.fn().mockResolvedValue({ ...CHAT, canal_id: 1, ...chat }),
    };
    const chats = {
      canales: jest
        .fn()
        .mockResolvedValue([{ ...CANAL, tipo: 'prueba', cierra_sola: false }]),
      anotarCierre: jest.fn().mockResolvedValue(undefined),
      mensajes: jest.fn().mockResolvedValue([
        {
          sentido: 'sale',
          autor: 'belia',
          estado: 'enviado',
          texto: libre ? 'La cabaña vale $9. ¿Les sirve?' : '¿Cuándo?',
        },
      ]),
    };
    const sola = { escribir: jest.fn().mockResolvedValue(true) };
    const servicio = new CierraSolaService(
      repo as never,
      chats as never,
      sola as never,
      mockPinoLogger() as never,
      { texto: () => Promise.resolve(libre) } as never,
      { enviadasDelChat: () => Promise.resolve(cotizaciones) } as never,
      bitacora as never,
    );
    return { repo, chats, sola, servicio, bitacora };
  };
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('cierra y deja escrito el motivo', async () => {
    jest.setSystemTime(CLIENTE + 60 * HORA);
    const { servicio, chats, repo } = armar({});
    await servicio.revisar();
    expect(repo.siSigueIgual).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ id: 7 }),
      { estado: 'cerrada', sin_leer: 0, vuelve_a: null },
    );
    expect(chats.anotarCierre).toHaveBeenCalledWith(7, 1, 'no_respondio', {
      id: null,
      nombre: 'Bela',
    });
  });

  it('si el cliente escribió justo antes, no cierra ni le escribe', async () => {
    jest.setSystemTime(CLIENTE + 60 * HORA);
    const uno = armar({}, false);
    await uno.servicio.revisar();
    expect(uno.chats.anotarCierre).not.toHaveBeenCalled();
    jest.setSystemTime(CLIENTE + 21.2 * HORA);
    const otro = armar({}, false);
    await otro.servicio.revisar();
    expect(otro.sola.escribir).not.toHaveBeenCalled();
  });

  it('marca el recordatorio antes de mandarlo', async () => {
    jest.setSystemTime(CLIENTE + 21.2 * HORA);
    const { servicio, repo, sola } = armar({});
    await servicio.revisar();
    expect(sola.escribir).toHaveBeenCalledTimes(1);
    expect(repo.siSigueIgual.mock.invocationCallOrder[0]).toBeLessThan(
      sola.escribir.mock.invocationCallOrder[0],
    );
  });

  it('si la cabaña sigue libre, manda ese recordatorio', async () => {
    jest.setSystemTime(CLIENTE + 21.2 * HORA);
    const { servicio, sola } = armar({}, true, 'sigue libre');
    await servicio.revisar();
    expect(sola.escribir).toHaveBeenCalledWith(1, 7, 'sigue libre');
  });

  const COTIZACION = {
    id: 'q1',
    quotation_number: 900,
    quotation_status: 'enviada',
    event_date: '2099-02-08T00:00:00+00:00',
  };
  it('nombra su cotización y lo deja en su seguimiento, sin fecha', async () => {
    jest.setSystemTime(CLIENTE + 21.2 * HORA);
    const enviada = { etiquetas: ['cotizacion_enviada'] };
    const una = armar(enviada, true, null, [COTIZACION]);
    await una.servicio.revisar();
    expect(una.sola.escribir).toHaveBeenCalledWith(
      1,
      7,
      expect.stringContaining('la cotización N° 900 para el 8 de febrero?'),
    );
    expect(una.bitacora.crearComoBelia).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ quotation_id: 'q1', next_contact_date: null }),
    );
    const dos = armar(enviada, true, null, [COTIZACION, COTIZACION]);
    await dos.servicio.revisar();
    expect(dos.sola.escribir).toHaveBeenCalledWith(
      1,
      7,
      expect.stringContaining('ver la cotización?'),
    );
    expect(dos.bitacora.crearComoBelia).not.toHaveBeenCalled();
  });

  it('en un ensayo adelanta el tiempo: primero recuerda y después cierra', async () => {
    jest.setSystemTime(CLIENTE + 0.1 * HORA);
    const uno = armar({});
    await expect(uno.servicio.simular(1, 7)).resolves.toBe('recordado');
    const dos = armar({ recordado_en: iso(0.05) });
    await expect(dos.servicio.simular(1, 7)).resolves.toBe('cerrado');
    const espera = armar({ espera_equipo_en: iso(0.05) });
    await expect(espera.servicio.simular(1, 7)).resolves.toBeNull();
  });
});
