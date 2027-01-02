import { mockPinoLogger } from '../../testing/mocks';
import type { ReservaDelChat } from '../reservas/reservas.repository';
import { AtiendeSolaService } from '../sola/atiende-sola.service';
import { EnsayoService } from '../sola/ensayo.service';
import {
  atiendeBelia,
  loLlevaBelia,
  puedeDejarselo,
  puedeRetomar,
} from '../sola/quien-atiende';
import { SIN_COTIZACION, SIN_GUARDADAS } from './piezas';

/**
 * BELIA ATIENDE SOLA (doc 28 §26). Lo que no puede fallar: contestar un chat
 * que no es suyo, y crear algo de verdad en Aloha desde un ensayo.
 */
const LISTA = {
  id: 3,
  mensaje_id: 50,
  estado: 'preparada',
  cabana: 'Cabaña para 2 Personas',
  tarifa: 'Cabaña con desayuno',
  llegada: '2099-01-05',
  salida: '2099-01-07',
  personas: 2,
  total: 156000,
  nombre: 'Ana',
  vence_en: null,
  link_pago: null,
  link_monto: null,
  pagado: null,
  aloha_reserva_id: null,
} as unknown as ReservaDelChat;
const HECHA = {
  ...LISTA,
  estado: 'reservada',
  link_pago: 'https://pago-simulado.invalid/3',
  link_monto: 78000,
} as ReservaDelChat;
const SUGERENCIA = {
  id: 9,
  mensaje_id: 50,
  accion: 'responder',
  texto: 'Hola, ¿qué fechas buscas?',
  nota: null,
  avisos: [] as string[],
};
const viejo = () => new Date(Date.now() - 60_000).toISOString();

class SinEspera extends AtiendeSolaService {
  readonly esperas: number[] = [];
  protected esperar(ms: number) {
    this.esperas.push(ms);
    return Promise.resolve();
  }
}

/** Solo el reloj: lo demás corre de verdad. En verano Chile es UTC-3. */
const sonLas = (hora: string) =>
  jest.useFakeTimers({
    now: new Date(`2027-01-05T${hora}:00-03:00`),
    doNotFake: [
      'nextTick',
      'setImmediate',
      'clearImmediate',
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'queueMicrotask',
    ],
  });
afterEach(() => jest.useRealTimers());

const armar = (
  o: {
    estado?: string;
    tipo?: string;
    canal?: object;
    sugerencia?: object;
    respuesta?: object;
    guardadas?: (ReservaDelChat | null)[];
    alReservar?: () => Promise<void>;
    sale?: boolean;
    ultimo?: number;
    respuestas?: object;
  } = {},
) => {
  const chat = { id: 7, canal_id: 1, estado: o.estado ?? 'belia' };
  let contestado = false;
  const chats = {
    una: jest.fn(() => Promise.resolve(chat)),
    canales: jest.fn().mockResolvedValue([
      {
        id: 1,
        tipo: o.tipo ?? 'prueba',
        activo: true,
        belia: 'sugiere',
        cuando: 'siempre',
        reserva_sola: true,
        ...o.canal,
      },
    ]),
    mensajes: jest.fn(() =>
      Promise.resolve(
        contestado
          ? [{ id: 51, sentido: 'sale', estado: 'enviado' }]
          : [
              {
                id: o.ultimo ?? 50,
                sentido: 'entra',
                estado: 'recibido',
                enviado_en: viejo(),
              },
            ],
      ),
    ),
    anotar: jest.fn().mockResolvedValue(undefined),
    anotarCierre: jest.fn().mockResolvedValue(undefined),
    cambiar: jest.fn((_i: number, _e: number, c: object) => {
      Object.assign(chat, c);
      return Promise.resolve();
    }),
  };
  const guardadas = [...(o.guardadas ?? [null])];
  const pagos = {
    alCambiar: undefined as unknown as (...a: unknown[]) => Promise<boolean>,
    guardada: jest.fn(() =>
      Promise.resolve(guardadas.length > 1 ? guardadas.shift() : guardadas[0]),
    ),
    crearLink: jest.fn().mockResolvedValue(undefined),
    liberar: jest.fn().mockResolvedValue(undefined),
  };
  const reservas = {
    reservar: jest.fn(o.alReservar ?? (() => Promise.resolve())),
  };
  const sugerencias = {
    para: jest.fn().mockResolvedValue(
      o.respuesta ?? {
        estado: 'lista',
        sugerencia: { ...SUGERENCIA, ...o.sugerencia },
      },
    ),
    alResponder: jest.fn().mockResolvedValue(undefined),
  };
  const enviar = jest.fn<Promise<boolean>, [unknown, unknown, string]>(() => {
    contestado = true;
    return Promise.resolve(o.sale ?? true);
  });
  const encargado = {
    asignar: jest.fn().mockResolvedValue(undefined),
    asignarEmpresa: jest.fn().mockResolvedValue(undefined),
  };
  const servicio = new SinEspera(
    chats as never,
    sugerencias as never,
    reservas as never,
    pagos as never,
    SIN_COTIZACION,
    (o.respuestas ?? SIN_GUARDADAS) as never,
    encargado as never,
    mockPinoLogger() as never,
    {} as never,
    {} as never,
  );
  servicio.conectar(enviar);
  const notas = () =>
    (chats.anotar.mock.calls as unknown[][]).map((c) => String(c[2]));
  /** El cliente manda otro mensaje. */
  const escribe = () => {
    contestado = false;
  };
  return {
    servicio,
    chats,
    chat,
    pagos,
    reservas,
    sugerencias,
    encargado,
    enviar,
    notas,
    escribe,
  };
};
const dicho = (e: jest.Mock) => String((e.mock.calls[0] as unknown[])[2]);

describe('qué chats contesta sola', () => {
  it('uno de ensayo, con lo que habría sugerido', async () => {
    const x = armar();
    await x.servicio.turno(1, 7);
    expect(dicho(x.enviar)).toBe(SUGERENCIA.texto);
    expect(x.enviar).toHaveBeenCalledTimes(1);
    expect(x.chat.estado).toBe('belia');
  });

  it('una empresa queda a cargo de quien las ve; los demás no', async () => {
    const x = armar({ sugerencia: { accion: 'pasar', es_empresa: true } });
    await x.servicio.turno(1, 7);
    expect(x.chat.estado).toBe('persona');
    expect(x.encargado.asignarEmpresa).toHaveBeenCalledWith(
      1,
      expect.anything(),
      7,
    );
    const familia = armar({ sugerencia: { accion: 'pasar' } });
    await familia.servicio.turno(1, 7);
    expect(familia.encargado.asignarEmpresa).not.toHaveBeenCalled();
  });

  it('por correo, lo de una persona o una empresa queda sin mandar', async () => {
    const canal = { belia: 'atiende' };
    for (const sugerencia of [
      { accion: 'pasar' },
      { accion: 'responder', es_empresa: true },
    ]) {
      const x = armar({ tipo: 'correo', canal, sugerencia });
      await x.servicio.turno(1, 7);
      expect(x.enviar).not.toHaveBeenCalled();
      expect(x.chat.estado).toBe('persona');
    }
  });

  it('por correo, a un «recibido» no se le contesta: se cierra', async () => {
    const x = armar({
      tipo: 'correo',
      canal: { belia: 'atiende' },
      sugerencia: { se_despide: true },
    });
    await x.servicio.turno(1, 7);
    expect(x.enviar).not.toHaveBeenCalled();
    expect(x.chat.estado).toBe('cerrada');
    expect(x.chats.anotarCierre).toHaveBeenCalledTimes(1);
  });

  it('nunca uno de una persona', async () => {
    const x = armar({ estado: 'persona' });
    await x.servicio.turno(1, 7);
    expect(x.sugerencias.para).not.toHaveBeenCalled();
    expect(x.enviar).not.toHaveBeenCalled();
  });

  it('uno nuevo, solo si su canal responde solo', async () => {
    const sugiere = armar({ tipo: 'whatsapp', estado: 'nueva' });
    await sugiere.servicio.turno(1, 7);
    expect(sugiere.enviar).not.toHaveBeenCalled();
    const sola = armar({
      tipo: 'whatsapp',
      estado: 'nueva',
      canal: { belia: 'sola' },
    });
    await sola.servicio.turno(1, 7);
    expect(sola.enviar).toHaveBeenCalledTimes(1);
  });

  it('si una persona lo toma mientras piensa, no contesta', async () => {
    const x = armar();
    x.sugerencias.para.mockImplementation(() => {
      x.chat.estado = 'persona';
      return Promise.resolve({ estado: 'lista', sugerencia: SUGERENCIA });
    });
    await x.servicio.turno(1, 7);
    expect(x.enviar).not.toHaveBeenCalled();
  });

  it('dos avisos a la vez contestan una sola vez', async () => {
    const x = armar();
    await Promise.all([x.servicio.turno(1, 7), x.servicio.turno(1, 7)]);
    expect(x.enviar).toHaveBeenCalledTimes(1);
  });
});

describe('cuando el cliente se despide', () => {
  it('le contesta y lo deja anotado para cerrarlo', async () => {
    const x = armar({ sugerencia: { se_despide: true } });
    await x.servicio.turno(1, 7);
    expect(x.enviar).toHaveBeenCalledTimes(1);
    expect(x.chat).toHaveProperty('despedida_en');
    const no = armar();
    await no.servicio.turno(1, 7);
    expect(no.chat).not.toHaveProperty('despedida_en');
  });
});

describe('cuándo se lo deja a una persona', () => {
  it('al pasar el chat, lo dice y deja de contestar', async () => {
    const x = armar({ sugerencia: { accion: 'pasar', nota: 'Quiere X' } });
    await x.servicio.turno(1, 7);
    expect(x.enviar).toHaveBeenCalledTimes(1);
    expect(x.chat.estado).toBe('persona');
  });

  it('un precio sin aprobar no sale', async () => {
    const x = armar({ sugerencia: { avisos: ['$1 no está'] } });
    await x.servicio.turno(1, 7);
    expect(x.enviar).not.toHaveBeenCalled();
    expect(x.chat.estado).toBe('persona');
    expect(x.notas()[0]).toContain('$1 no está');
  });

  it.each(['sin_cupo', 'no_pudo'])('si queda %s', async (estado) => {
    const x = armar({ respuesta: { estado } });
    await x.servicio.turno(1, 7);
    expect(x.chat.estado).toBe('persona');
    expect(x.notas()).toHaveLength(1);
  });
});

describe('retoma sola lo que pasó (§33)', () => {
  const PASO = { accion: 'pasar', nota: 'Falta un valor', puede_seguir: true };

  beforeEach(() => sonLas('22:40'));

  it('de día no: el chat ya es de Recepción (§97)', async () => {
    sonLas('11:00');
    const x = armar({ estado: 'nueva', canal: { belia: 'sola' } });
    x.sugerencias.para.mockResolvedValueOnce({
      estado: 'lista',
      sugerencia: { ...SUGERENCIA, ...PASO },
    });
    await x.servicio.alLlegar(1, 7);
    x.escribe();
    await x.servicio.alLlegar(1, 7);
    expect(x.enviar).toHaveBeenCalledTimes(1);
    expect(x.chat).toMatchObject({ estado: 'persona', vuelve_a: 'nueva' });
  });

  it('lo que siguió de noche lo entrega a las 9:00, y a la noche lo retoma', async () => {
    sonLas('09:00');
    const x = armar({ estado: 'nueva', canal: { belia: 'sola' } });
    Object.assign(x.chat, {
      vuelve_a: 'nueva',
      espera_equipo_en: '2027-01-05T01:40:00Z',
      asignada_a: 'r',
    });
    await x.servicio.alLlegar(1, 7);
    expect(x.enviar).not.toHaveBeenCalled();
    expect(x.chat).toMatchObject({ estado: 'persona', vuelve_a: 'nueva' });
    sonLas('19:00');
    await x.servicio.alLlegar(1, 7);
    expect(x.enviar).toHaveBeenCalledTimes(1);
  });

  it('el cliente vuelve a escribir y ella sigue, con lo pendiente a la vista', async () => {
    const x = armar({ estado: 'nueva', canal: { belia: 'sola' } });
    x.sugerencias.para.mockResolvedValueOnce({
      estado: 'lista',
      sugerencia: { ...SUGERENCIA, ...PASO },
    });
    await x.servicio.alLlegar(1, 7);
    expect(x.chat).toMatchObject({ estado: 'persona', vuelve_a: 'nueva' });
    x.escribe();
    await x.servicio.alLlegar(1, 7);
    expect(x.enviar).toHaveBeenCalledTimes(2);
    expect(x.chat).toMatchObject({ estado: 'nueva', sin_leer: 1 });
  });

  it('si lo tiene que ver una persona, no', async () => {
    const x = armar({ sugerencia: { ...PASO, puede_seguir: false } });
    await x.servicio.alLlegar(1, 7);
    x.escribe();
    await x.servicio.alLlegar(1, 7);
    expect(x.enviar).toHaveBeenCalledTimes(1);
    expect(x.chat.estado).toBe('persona');
  });

  it('una reserva por aprobar no la retoma', async () => {
    const x = armar({ guardadas: [LISTA], canal: { reserva_sola: false } });
    await x.servicio.alLlegar(1, 7);
    expect(x.chat).toMatchObject({ estado: 'persona', vuelve_a: null });
  });

  const chat = (o = {}) =>
    ({ estado: 'persona', asignada_a: null, vuelve_a: 'nueva', ...o }) as never;
  const dijo = (autor: string, estado = 'enviado') =>
    ({ sentido: 'sale', autor, estado }) as never;

  it.each([
    ['nadie contestó', chat(), [dijo('belia')], true],
    ['contestó una persona', chat(), [dijo('belia'), dijo('persona')], false],
    ['contestó el teléfono', chat(), [dijo('belia'), dijo('afuera')], false],
    ['Bela se lo dejó a Recepción', chat({ asignada_a: 'r' }), [], true],
    ['alguien lo tomó', chat({ asignada_a: 'u1', vuelve_a: null }), [], false],
    ['se cerró', chat({ estado: 'cerrada' }), [], false],
    ['lo que mandó no salió', chat(), [dijo('persona', 'fallo')], true],
  ])('%s: %s', (_q, c, mensajes, si) => {
    expect(puedeRetomar(c, mensajes)).toBe(si);
  });
});

describe('al llegar un mensaje (§83)', () => {
  it('si la base lo dio por contestado, vuelve a esperar respuesta', async () => {
    const x = armar({ estado: 'persona' });
    Object.assign(x.chat, { ultimo_sentido: 'sale', sin_leer: 0 });
    await x.servicio.alLlegar(1, 7);
    expect(x.chats.cambiar).toHaveBeenCalledWith(
      7,
      1,
      expect.objectContaining({ ultimo_sentido: 'entra', sin_leer: 1 }),
    );
  });

  it('lo que no contesta Bela queda a cargo de Recepción', async () => {
    const x = armar({ estado: 'persona' });
    await x.servicio.alLlegar(1, 7);
    expect(x.enviar).not.toHaveBeenCalled();
    expect(x.encargado.asignar).toHaveBeenCalledWith(1, expect.anything(), 7);
  });

  it('de noche, aunque lo tenga Recepción, Bela sigue con lo demás', async () => {
    sonLas('22:40');
    const x = armar({ estado: 'persona' });
    Object.assign(x.chat, { vuelve_a: 'belia', asignada_a: 'r' });
    await x.servicio.alLlegar(1, 7);
    expect(x.enviar).toHaveBeenCalledTimes(1);
  });
});

describe('un solo responsable por chat (§97)', () => {
  const canal = { activo: true, belia: 'sola', cuando: 'siempre' } as never;
  const a = (hora: string) => new Date(`2027-01-05T${hora}:00-03:00`);
  const pasado = (o = {}) =>
    ({
      estado: 'persona',
      vuelve_a: 'nueva',
      espera_equipo_en: '2027-01-05T01:40:00Z',
      ultimo_sentido: 'sale',
      ...o,
    }) as never;

  it.each([
    ['recién pasado, de noche', pasado(), '22:40', true],
    ['recién pasado, de día', pasado(), '11:00', false],
    ['lo siguió de noche', pasado({ estado: 'nueva' }), '08:59', true],
    ['llegaron las 9:00', pasado({ estado: 'nueva' }), '09:00', false],
    ['un reclamo, de noche', pasado({ vuelve_a: null }), '22:40', false],
    ['no pudo contestar', pasado({ ultimo_sentido: 'entra' }), '22:40', false],
    ['ya contestó alguien', pasado({ espera_equipo_en: null }), '22:40', false],
    [
      'nada pendiente, de día',
      pasado({ estado: 'nueva', espera_equipo_en: null }),
      '11:00',
      true,
    ],
  ])('%s', (_que, chat, hora, si) => {
    expect(loLlevaBelia(canal, chat, a(hora))).toBe(si);
  });
});

describe('quién atiende', () => {
  const canal = (o = {}) =>
    ({ activo: true, belia: 'sola', cuando: 'siempre', ...o }) as never;
  const chat = (estado: string) => ({ estado }) as never;
  // Verano en Chile: UTC-3.
  const a = (hora: string) => new Date(`2027-01-05T${hora}:00-03:00`);

  it('el chat que tomó una persona es suyo en cualquier canal', () => {
    expect(atiendeBelia(canal(), chat('persona'))).toBe(false);
    expect(atiendeBelia(canal(), chat('cerrada'))).toBe(false);
  });

  it('apagada o desconectado, no contesta ni el que le dejaron', () => {
    expect(atiendeBelia(canal({ belia: 'apagada' }), chat('belia'))).toBe(
      false,
    );
    expect(atiendeBelia(canal({ activo: false }), chat('belia'))).toBe(false);
  });

  it.each([
    ['18:59', false],
    ['19:00', true],
    ['00:30', true],
    ['08:59', true],
    ['09:00', false],
  ])('solo de noche, a las %s: %s', (hora, si) => {
    const noche = canal({ cuando: 'noche' });
    expect(atiendeBelia(noche, chat('nueva'), a(hora))).toBe(si);
    // El que le dejaron a ella no mira la hora.
    expect(atiendeBelia(noche, chat('belia'), a(hora))).toBe(true);
  });

  it('donde solo sugiere, se lo deja un administrador', () => {
    const sugiere = canal({ belia: 'sugiere' });
    expect(puedeDejarselo(sugiere, 'administrador')).toBe(true);
    expect(puedeDejarselo(sugiere, 'recepcion')).toBe(false);
    expect(puedeDejarselo(canal(), 'recepcion')).toBe(true);
    expect(puedeDejarselo(canal({ belia: 'apagada' }), 'administrador')).toBe(
      false,
    );
  });
});

describe('la reserva sola', () => {
  it('sin el interruptor la deja lista y la aprueba una persona', async () => {
    const x = armar({ guardadas: [LISTA], canal: { reserva_sola: false } });
    await x.servicio.turno(1, 7);
    expect(x.reservas.reservar).not.toHaveBeenCalled();
    expect(x.chat.estado).toBe('persona');
    // La tarjeta ya lo dice: sin nota.
    expect(x.notas()).toHaveLength(0);
    // Tampoco suelta la que tomó una persona.
    x.chat.estado = 'belia';
    expect(await x.pagos.alCambiar(1, 7, HECHA, 'vencida')).toBe(false);
    expect(x.pagos.liberar).not.toHaveBeenCalled();
  });

  it('en un ensayo es simulada, y manda el monto y el link', async () => {
    const x = armar({ guardadas: [LISTA, HECHA] });
    await x.servicio.turno(1, 7);
    const yo = expect.objectContaining({ id: null, full_name: 'Bela' });
    expect(x.reservas.reservar).toHaveBeenCalledWith(yo, 7, 3, true, false);
    expect(x.pagos.crearLink).toHaveBeenCalledWith(yo, 7, 3, true);
    expect(dicho(x.enviar)).toContain('$78.000');
    expect(dicho(x.enviar)).toContain('https://pago-simulado.invalid/3');
  });

  const PASA = {
    accion: 'pasar',
    nota: 'Ver si puede traer su perro.',
    puede_seguir: true,
  };

  it('reserva aunque además pase el chat, y queda la nota (§101)', async () => {
    const x = armar({ sugerencia: PASA, guardadas: [LISTA, HECHA] });
    await x.servicio.turno(1, 7);
    expect(x.reservas.reservar).toHaveBeenCalledTimes(1);
    expect(dicho(x.enviar)).toContain('https://pago-simulado.invalid/3');
    expect(x.chat).toMatchObject({ estado: 'persona', vuelve_a: 'belia' });
    expect(x.notas()).toEqual([
      'Ya la reservé y le mandé el link. Ver si puede traer su perro.',
    ]);
  });

  it('pasarlo no reserva sin el interruptor ni a una empresa', async () => {
    for (const o of [
      { sugerencia: PASA, canal: { reserva_sola: false } },
      { sugerencia: { ...PASA, es_empresa: true } },
    ]) {
      const x = armar({ ...o, guardadas: [LISTA] });
      await x.servicio.turno(1, 7);
      expect(x.reservas.reservar).not.toHaveBeenCalled();
      expect(x.chat.estado).toBe('persona');
    }
  });

  it.each(['responder', 'pasar'])(
    'una que quedó de antes no se reserva al %s',
    async (accion) => {
      const x = armar({ sugerencia: { accion }, guardadas: [LISTA] });
      const nuestra = { id: 55, sentido: 'sale', estado: 'enviado' };
      const mensajes = x.chats.mensajes.getMockImplementation()!;
      x.chats.mensajes.mockImplementation(async () => [
        nuestra,
        ...(await mensajes()),
      ]);
      await x.servicio.turno(1, 7);
      expect(x.reservas.reservar).not.toHaveBeenCalled();
      expect(dicho(x.enviar)).toBe(SUGERENCIA.texto);
    },
  );

  it('si el cliente alcanza a escribir otra cosa, igual se reserva', async () => {
    // Quedó lista con el 50 y contesta al 51, sin nada nuestro entremedio.
    const x = armar({
      ultimo: 51,
      sugerencia: { ...PASA, mensaje_id: 51 },
      guardadas: [LISTA, HECHA],
    });
    await x.servicio.turno(1, 7);
    expect(x.reservas.reservar).toHaveBeenCalledTimes(1);
  });

  it('si no resulta, no dice que quedó y lo ve una persona', async () => {
    const x = armar({
      guardadas: [LISTA],
      alReservar: () => Promise.reject(new Error('Ya no se puede')),
    });
    await x.servicio.turno(1, 7);
    expect(x.pagos.crearLink).not.toHaveBeenCalled();
    expect(dicho(x.enviar)).toBe(SUGERENCIA.texto);
    expect(x.chat.estado).toBe('persona');
    expect(x.notas()[0]).toContain('Ya no se puede');
  });

  it('para hoy, después de las 19:00 no reserva', async () => {
    jest.useFakeTimers({ now: new Date('2027-06-03T23:30:00Z') });
    try {
      const x = armar({ guardadas: [{ ...LISTA, llegada: '2027-06-03' }] });
      await x.servicio.turno(1, 7);
      expect(x.reservas.reservar).not.toHaveBeenCalled();
      expect(x.notas()[0]).toContain('19:00');
    } finally {
      jest.useRealTimers();
    }
  });

  it('si su respuesta vuelve a fallar, es la misma espera: no avisa otra vez', async () => {
    // De día, lo que espera a una persona no lo contesta ella (§97).
    sonLas('23:00');
    const x = armar();
    x.enviar.mockResolvedValue(false);
    const desde = '2026-12-24T22:58:08Z';
    Object.assign(x.chat, { espera_equipo_en: desde });
    await x.servicio.turno(1, 7);
    expect(x.enviar).toHaveBeenCalledTimes(1);
    expect(x.chat).toMatchObject({
      estado: 'persona',
      espera_equipo_en: desde,
    });
  });

  it('al pagar lo confirma, y al vencer suelta la cabaña y avisa', async () => {
    const x = armar();
    const pagada = { ...HECHA, estado: 'confirmada', pagado: 78000 };
    expect(await x.pagos.alCambiar(1, 7, pagada, 'pagada')).toBe(true);
    expect(dicho(x.enviar)).toContain('quedó confirmada');
    expect(x.pagos.liberar).not.toHaveBeenCalled();
    expect(await x.pagos.alCambiar(1, 7, HECHA, 'vencida')).toBe(true);
    expect(x.pagos.liberar).toHaveBeenCalledTimes(1);
  });

  describe('el pago se confirma aunque lo lleve una persona (§48)', () => {
    const pagada = { ...HECHA, estado: 'confirmada', pagado: 78000 };

    it('le avisa, sigue siendo de la persona y lo pendiente queda', async () => {
      const x = armar({ estado: 'persona', canal: { reserva_sola: false } });
      Object.assign(x.chat, { ultimo_sentido: 'entra' });
      expect(await x.pagos.alCambiar(1, 7, pagada, 'pagada')).toBe(true);
      expect(dicho(x.enviar)).toContain('quedó confirmada');
      expect(x.chat).toMatchObject({
        estado: 'persona',
        espera_equipo_en: expect.any(String) as string,
        sin_leer: 1,
      });
    });

    it('si ya contestó una persona, no se lo devuelve a Bela', async () => {
      const x = armar({ estado: 'persona' });
      Object.assign(x.chat, { vuelve_a: 'nueva', ultimo_sentido: 'sale' });
      x.chats.mensajes.mockResolvedValue([
        { sentido: 'sale', autor: 'afuera', estado: 'enviado' },
      ] as never);
      await x.pagos.alCambiar(1, 7, pagada, 'pagada');
      expect(x.chat).toMatchObject({ estado: 'persona', vuelve_a: null });
      expect(x.chat).not.toHaveProperty('espera_equipo_en');
    });

    it('con el canal desconectado no manda nada', async () => {
      const x = armar({ estado: 'persona', canal: { activo: false } });
      expect(await x.pagos.alCambiar(1, 7, pagada, 'pagada')).toBe(false);
      expect(x.enviar).not.toHaveBeenCalled();
    });

    it('el plazo cumplido de un chat de una persona no lo toca', async () => {
      const x = armar({ estado: 'persona' });
      expect(await x.pagos.alCambiar(1, 7, HECHA, 'vencida')).toBe(false);
      expect(x.pagos.liberar).not.toHaveBeenCalled();
    });
  });

  it('si no pudo soltarla, queda el aviso de siempre al equipo', async () => {
    const x = armar();
    x.pagos.liberar.mockRejectedValue(new Error('Aloha no la canceló'));
    expect(await x.pagos.alCambiar(1, 7, HECHA, 'vencida')).toBe(false);
    expect(x.enviar).not.toHaveBeenCalled();
  });
});

it('hacer de cliente solo se puede en un canal de prueba', async () => {
  const chats = {
    una: jest.fn().mockResolvedValue({ id: 7, canal_id: 1 }),
    canales: jest.fn().mockResolvedValue([{ id: 1, tipo: 'messenger' }]),
    recibir: jest.fn(),
  };
  const ensayo = new EnsayoService(
    chats as never,
    { turno: jest.fn() } as never,
    { simular: jest.fn() } as never,
    {} as never,
    {} as never,
  );
  const user = { company_id: 1 } as never;
  await expect(ensayo.escribir(user, 7, 'hola')).rejects.toThrow('no existe');
  await expect(ensayo.simular(user, 7, 'pagar')).rejects.toThrow('no existe');
  expect(chats.recibir).not.toHaveBeenCalled();
});

it('el canal de ensayo se crea solo, a la vista de quien ensaya', async () => {
  const lista: object[] = [
    { id: 1, tipo: 'prueba', activo: true, solo_para: ['otra'] },
  ];
  const chats = {
    canales: jest.fn(() => Promise.resolve(lista)),
    guardarCanal: jest.fn((c: object) => {
      lista.push({ ...c, id: 2, activo: true });
      return Promise.resolve();
    }),
    cambiarCanal: jest.fn().mockResolvedValue(true),
    abrirEnsayo: jest.fn().mockResolvedValue({ id: 9 }),
  };
  const ensayo = new EnsayoService(
    chats as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );
  const user = { id: 'yo', full_name: 'Yo', company_id: 1 } as never;
  await ensayo.nuevo(user);
  await ensayo.nuevo(user);
  expect(chats.guardarCanal).toHaveBeenCalledTimes(1);
  expect(chats.guardarCanal).toHaveBeenCalledWith(
    expect.objectContaining({ tipo: 'prueba', solo_para: ['yo'] }),
  );
  expect(chats.abrirEnsayo).toHaveBeenCalledWith(
    expect.objectContaining({ id: 2 }),
    expect.any(String),
    expect.any(String),
  );
});

describe('la respuesta guardada que eligió (doc 28 §41)', () => {
  const pdf = { nombre: 'a.pdf', contenido: Buffer.from('%PDF') };

  it('sale con su PDF', async () => {
    const documento = jest.fn().mockResolvedValue(pdf);
    const x = armar({
      sugerencia: { respuesta_id: 4 },
      respuestas: { documento },
    });
    await x.servicio.turno(1, 7);
    expect(documento).toHaveBeenCalledWith(1, 4);
    expect((x.enviar.mock.calls[0] as unknown[])[3]).toBe(pdf);
    expect(x.chat.estado).toBe('belia');
  });

  it('si el PDF no se abre, contesta y avisa al equipo', async () => {
    const x = armar({
      sugerencia: { respuesta_id: 4 },
      respuestas: { documento: jest.fn().mockRejectedValue(new Error('no')) },
    });
    await x.servicio.turno(1, 7);
    expect(x.enviar).toHaveBeenCalledTimes(1);
    expect(x.chat.estado).toBe('persona');
    expect(x.notas().join()).toContain('sin el PDF');
  });
});
