import { OutlookDeLaCasa } from 'src/quotations/seguimiento/outlook';
import { AvisosService, PLANTILLAS } from '../avisos/avisos.service';
import { esCompartido } from '../avisos/por-resolver.service';
import {
  avisoDeChat,
  avisoDelDia,
  avisoDePendientes,
  enUnaLinea,
  queAvisoPide,
  sinPlata,
  type Estadia,
  type EventoDelDia,
} from '../avisos/textos';
import { ErrorDeMeta } from '../meta/meta.client';

/**
 * LOS AVISOS AL EQUIPO (doc 28 §46). Lo que no puede fallar: que un monto
 * llegue a un grupo, que se diga «no llega nadie» sin haberlo podido leer,
 * que salga dos veces lo mismo y que BelIA atienda al teléfono del equipo.
 */
const HOY = '2026-12-24';
const estadia = (o: Partial<Estadia> = {}): Estadia => ({
  estado: 'confirmed',
  numero: '1',
  huesped: 'Claudia Aguayo',
  llegada: HOY,
  salida: '2026-12-27',
  adultos: 3,
  saldo: 0,
  moneda: 'CLP',
  ...o,
});
const evento = (o: Partial<EventoDelDia> = {}): EventoDelDia => ({
  quotation_number: 481,
  event_date: '2026-12-26T00:00:00+00:00',
  event_end_date: null,
  people_count: 169,
  children_count: 54,
  observations:
    'Punto de hidratación toda la jornada. Se aplica descuento de $200.000.',
  clients: { name: 'Santo Tomás' },
  ...o,
});

describe('el aviso del día', () => {
  const texto = avisoDelDia({
    empresa: 'Valle del Sol',
    hoy: HOY,
    estadias: [
      estadia(),
      estadia({ numero: '10', huesped: 'Joaquín Ferguson', adultos: 6 }),
      estadia({ numero: '5', huesped: 'Joaquín Ferguson', adultos: 2 }),
      estadia({ numero: '9', huesped: 'Anulada', estado: 'cancelled' }),
      estadia({
        numero: '3',
        huesped: 'Se Va',
        llegada: '2026-12-22',
        salida: HOY,
        saldo: 78000,
      }),
    ],
    eventos: [evento()],
    tinajas: ['• Cabaña 5, Ana: 20:00 a 22:00'],
    notas: ['Cortar el pasto antes de las 10', 'Cobrar el saldo a Pedro'],
  });

  it('dice quién llega, quién sale y lo que viene', () => {
    expect(texto).toContain('Valle del Sol · jueves 24 de diciembre');
    expect(texto).toContain('Llegan hoy: 3 cabañas, 11 personas');
    expect(texto).toContain(
      '• Cabañas 5, 10: Joaquín Ferguson, 8 personas, hasta el domingo 27',
    );
    expect(texto).toContain('• Cabaña 3: Se Va');
    expect(texto).toContain('No hay eventos.');
    expect(texto).toContain('sábado 26 de diciembre: Santo Tomás');
    expect(texto).not.toContain('Anulada');
  });

  it('no lleva montos ni nada de cobros', () => {
    expect(texto).toContain('Punto de hidratación');
    expect(texto).toContain('Cortar el pasto');
    expect(texto).not.toMatch(/\$|descuento|78\.000|Cobrar/);
    expect(sinPlata('Pago pendiente')).toBe('');
    expect(sinPlata('[Desde formulario publico] --- Con piscina')).toBe(
      'Con piscina',
    );
  });

  it('dice que el recinto está cerrado solo si el evento de hoy es exclusivo', () => {
    const con = (o: Partial<EventoDelDia>) =>
      avisoDelDia({
        empresa: 'V',
        hoy: '2026-12-26',
        estadias: [],
        tinajas: [],
        notas: [],
        eventos: [evento(o)],
      });
    expect(con({ exclusividad: true })).toContain(
      '*Recinto cerrado al público*\nHoy es solo para Santo Tomás.',
    );
    expect(con({})).not.toContain('cerrado al público');
    expect(
      con({ exclusividad: true, event_date: '2026-12-28T00:00:00+00:00' }),
    ).not.toContain('cerrado al público');
  });

  it('un evento de varios días es de hoy mientras dura', () => {
    expect(
      avisoDelDia({
        empresa: 'V',
        hoy: '2027-01-07',
        estadias: [],
        tinajas: [],
        notas: [],
        eventos: [
          evento({ event_date: '2027-01-06', event_end_date: '2027-01-09' }),
        ],
      }),
    ).toMatch(/\*Eventos de hoy\*\n• Santo Tomás/);
  });

  it('si no se pudo leer Aloha lo dice, no que no llega nadie', () => {
    const sin = avisoDelDia({
      empresa: 'V',
      hoy: HOY,
      estadias: null,
      tinajas: null,
      eventos: [],
      notas: [],
    });
    expect(sin.match(/No se pudieron leer/g)).toHaveLength(2);
    expect(sin).not.toContain('No llegan');
  });
});

describe('los pendientes', () => {
  const viva = (n: number, estado = 'enviada') => ({
    id: `q${n}`,
    quotation_number: n,
    quotation_status: estado,
    event_date: `2027-01-${String(n).padStart(2, '0')}`,
    clients: { name: `Cliente ${n}` },
  });
  const nota = (n: number, fecha: string, hecho: string | null = null) => ({
    quotation_id: `q${n}`,
    created_at: '2026-12-01',
    tipo: 'correo',
    note: '',
    next_contact_date: fecha,
    next_contact_done_at: hecho,
  });
  const base = {
    hoy: HOY,
    estadias: [estadia({ saldo: 78000 })],
    vivas: [],
    notas: [],
    comprobantes: 0,
    chats: [],
    correos: [],
  };

  it('junta lo que hay que resolver y deja fuera lo que está al día', () => {
    const texto = avisoDePendientes({
      ...base,
      vivas: [viva(1), viva(2), viva(3), viva(4, 'solicitada')],
      notas: [
        nota(1, '2026-12-20'),
        nota(2, '2026-12-30'),
        nota(3, '2026-12-20', '2026-12-21'),
      ],
      chats: [{ nombre: 'Gladis', que: 'cotización' }],
      correos: [{ de: 'CCU', que: 'enviar la factura' }],
    });
    expect(texto).toContain('Claudia Aguayo: $78.000');
    expect(texto).toContain('Seguimientos atrasados: 1');
    expect(texto).toContain('N° 1, Cliente 1, 01-01');
    expect(texto).toContain('Cotizaciones sin enviar: 1');
    expect(texto).toContain('Chats por atender: 1');
    expect(texto).toContain('• CCU: enviar la factura');
  });

  it('sin nada lo dice, y los correos que fallan se avisan', () => {
    const nada = { ...base, estadias: [] };
    expect(avisoDePendientes(nada)).toContain('No hay nada pendiente.');
    expect(avisoDePendientes({ ...nada, correos: null })).toContain(
      'No se pudieron leer.',
    );
  });
});

it('el chat, la línea de la plantilla y lo que pide el teléfono', () => {
  expect(
    avisoDeChat({ nombre: 'Gladis', canal: 'messenger', que: 'cotizar' }),
  ).toContain('Gladis, por Messenger');
  expect(enUnaLinea('a\n\nb    c')).toBe('a b c');
  expect(enUnaLinea('x'.repeat(300))).toHaveLength(200);
  expect(queAvisoPide('Ver aviso')).toBe('todo');
  expect(queAvisoPide('Ver pendientes')).toBe('pendientes');
  expect(queAvisoPide('Restaurante')).toBe('restaurante');
  expect(queAvisoPide('contingencias')).toBe('contingencias');
  expect(queAvisoPide('gracias')).toBeNull();
  expect(queAvisoPide(null)).toBeNull();
});

it('solo lee los buzones compartidos y descarta lo ya contestado', async () => {
  const pedidos: string[] = [];
  const correo = (hilo: string, de: string, fecha: string) => ({
    id: `${hilo}-${fecha}`,
    conversationId: hilo,
    from: { emailAddress: { address: de } },
    receivedDateTime: fecha,
  });
  const outlook = new OutlookDeLaCasa({
    secreto: 's',
    inquilino: 'i',
    aplicacion: 'a',
    empresa: 'V',
    buzones: ['contacto@casa.cl', 'felipe@casa.cl'],
    fetch: ((url: string) => {
      pedidos.push(decodeURIComponent(url));
      const cuerpo = url.includes('oauth2')
        ? { access_token: 't' }
        : url.includes('sentitems') && url.includes('felipe')
          ? { value: [correo('h1', 'felipe@casa.cl', '2026-12-24T10:00:00Z')] }
          : url.includes('inbox')
            ? {
                value: [
                  correo('h1', 'ana@cliente.cl', '2026-12-24T09:00:00Z'),
                  correo('h2', 'eva@cliente.cl', '2026-12-24T08:00:00Z'),
                ],
              }
            : { value: [] };
      return Promise.resolve(new Response(JSON.stringify(cuerpo)));
    }) as never,
  });
  const quedan = await outlook.sinContestar(3, esCompartido);
  expect(quedan.map((m) => m.de)).toEqual(['eva@cliente.cl']);
  expect(
    pedidos.filter((u) => u.includes('felipe') && u.includes('inbox')),
  ).toEqual([]);
});

describe('el envío', () => {
  const CONFIG = {
    company_id: 1,
    canal_id: 7,
    hora: 8,
    activo: true,
    dia: true,
    pendientes: true,
    chats: true,
    restaurante: true,
    contingencias: true,
    hora_restaurante: 18,
  };
  const FELIPE = {
    id: 1,
    nombre: 'Felipe',
    telefono: '56911111111',
    escribio_en: null as string | null,
  };
  const CANAL = { id: 7, company_id: 1, tipo: 'whatsapp', id_externo: 'N' };
  const A_LAS_8 = new Date('2026-12-24T11:05:00Z');

  const armar = (
    {
      escribio_en = null,
      ...config
    }: Partial<typeof CONFIG & typeof FELIPE> = {},
    otros: object[] = [],
  ) => {
    const c = { ...CONFIG, ...config };
    const telefonos = [{ ...FELIPE, escribio_en }, ...otros];
    const claves = new Set<string>();
    const repo = {
      encendidas: () => Promise.resolve([c]),
      de: () => Promise.resolve(c),
      telefonos: () => Promise.resolve(telefonos),
      canal: () => Promise.resolve(CANAL),
      apartar: jest.fn((_e: number, k: string) =>
        Promise.resolve(!claves.has(k) && !!claves.add(k)),
      ),
      anotar: jest.fn().mockResolvedValue(undefined),
      escribio: jest.fn().mockResolvedValue(undefined),
      chats: jest.fn().mockResolvedValue([]),
      empresa: () => Promise.resolve('V'),
      eventos: () => Promise.resolve([]),
      notasDelDia: () => Promise.resolve([]),
      vivas: () => Promise.resolve([]),
      compromisos: () => Promise.resolve([]),
      comprobantes: () => Promise.resolve(0),
    };
    const meta = {
      enviarWhatsapp: jest.fn().mockResolvedValue('m1'),
      enviarPlantilla: jest.fn().mockResolvedValue('m2'),
    };
    const correos = {
      leer: jest.fn().mockResolvedValue({ chats: [], correos: [] }),
    };
    const servicio = new AvisosService(
      repo as never,
      {} as never,
      {} as never,
      meta as never,
      { llaveDe: () => 'llave' } as never,
      { conectado: true, llegadas: () => Promise.resolve([]) } as never,
      { usaAloha: () => true, conAloha: () => Promise.resolve([]) } as never,
      {} as never,
      correos as never,
      { setContext: jest.fn(), warn: jest.fn() } as never,
    );
    return { servicio, repo, meta, correos };
  };
  const plantilla = (m: { enviarPlantilla: jest.Mock }) =>
    (m.enviarPlantilla.mock.calls as string[][])[0][3];
  const textos = (m: { enviarWhatsapp: jest.Mock }) =>
    (m.enviarWhatsapp.mock.calls as string[][]).map((c) => c[3]);
  const reciente = () => new Date(Date.now() - 3_600_000).toISOString();

  it('sin la ventana abierta manda una sola plantilla, una vez al día', async () => {
    const { servicio, meta, correos } = armar();
    await servicio.revisar(A_LAS_8);
    await servicio.revisar(A_LAS_8);
    expect(meta.enviarPlantilla).toHaveBeenCalledTimes(1);
    expect(plantilla(meta)).toBe(PLANTILLAS.dia);
    expect(meta.enviarWhatsapp).not.toHaveBeenCalled();
    expect(correos.leer).not.toHaveBeenCalled();
  });

  it('con la ventana abierta manda los dos textos enteros y pide un «ok» aparte', async () => {
    const { servicio, meta } = armar({ escribio_en: reciente() });
    await servicio.revisar(A_LAS_8);
    expect(meta.enviarWhatsapp).toHaveBeenCalledTimes(3);
    expect(textos(meta)[2]).toContain('«ok»');
    expect(meta.enviarPlantilla).not.toHaveBeenCalled();
  });

  it('una contingencia va en su aviso y no se repite en pendientes', async () => {
    const { servicio, meta, correos } = armar({ escribio_en: reciente() });
    correos.leer.mockResolvedValue({
      chats: [
        {
          nombre: 'Eva',
          que: 'quiere venir el jueves',
          contingencia: 'Visita',
        },
        { nombre: 'Gladis', que: 'cotizar', contingencia: null },
      ],
      correos: null,
    });
    await servicio.revisar(A_LAS_8);
    const [, contingencias, pendientes] = textos(meta);
    expect(contingencias).toContain('*Visita*\n• Eva, por chat: quiere venir');
    expect(contingencias).not.toContain('Gladis');
    expect(contingencias).toContain('No se pudieron leer');
    expect(pendientes).toContain('Gladis');
    expect(pendientes).not.toContain('Eva');
  });

  it('a las 18:00 salen el del restaurante y los pendientes al día, una vez', async () => {
    const { servicio, meta } = armar({ escribio_en: reciente() });
    const a_las_18 = new Date('2026-12-24T21:05:00Z');
    await servicio.revisar(a_las_18);
    await servicio.revisar(a_las_18);
    // Sin contingencias, ese no sale.
    expect(meta.enviarWhatsapp).toHaveBeenCalledTimes(2);
    expect(textos(meta)[0]).toContain('Restaurante · mañana');
    expect(textos(meta)[1]).toMatch(/Pendientes del equipo · .*, 18:00\*/);
  });

  it('con «Cada chat, al momento» apagado, un chat no manda nada suelto', async () => {
    const { servicio, repo, meta } = armar({
      escribio_en: reciente(),
      chats: false,
    });
    repo.chats.mockResolvedValue([
      { id: 5, nombre: 'Gladis', canal: 'messenger', desde: 'x', que: 'y' },
    ]);
    await servicio.revisar(new Date('2026-12-24T20:00:00Z'));
    expect(meta.enviarWhatsapp).not.toHaveBeenCalled();
  });

  it('quien contestó a las 8:02 recibe el de mañana a las 8:00', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-25T11:00:20Z'));
    const { servicio, meta } = armar({ escribio_en: '2026-12-24T11:02:00Z' });
    await servicio.revisar(new Date());
    jest.useRealTimers();
    expect(meta.enviarWhatsapp).toHaveBeenCalledTimes(3);
  });

  it.each([
    // Escribió a las 15:00 y ya son las 14:10 del otro día.
    ['2026-12-23T18:00:00Z', '2026-12-24T17:10:00Z', 1],
    // A las 20:00: se cierra a las 3 de la mañana.
    ['2026-12-23T06:00:00Z', '2026-12-23T23:00:00Z', 1],
    // A las 20:00, pero alcanza al de las 8:00.
    ['2026-12-23T11:05:00Z', '2026-12-23T23:00:00Z', 0],
    // De madrugada no molesta.
    ['2026-12-23T08:00:00Z', '2026-12-24T07:30:00Z', 0],
    // Ya se cerró.
    ['2026-12-22T18:00:00Z', '2026-12-24T17:10:00Z', 0],
  ])(
    'escribió %s, son %s: recuerda el «ok» %i vez',
    async (escribio_en, son, veces) => {
      jest.useFakeTimers().setSystemTime(new Date(son));
      const { servicio, meta } = armar({ escribio_en });
      await servicio.revisar(new Date());
      await servicio.revisar(new Date());
      jest.useRealTimers();
      expect(meta.enviarWhatsapp).toHaveBeenCalledTimes(veces);
      expect(meta.enviarPlantilla).not.toHaveBeenCalled();
    },
  );

  it('a otra hora solo avisa los chats, uno por chat', async () => {
    const { servicio, repo, meta } = armar({ escribio_en: reciente() });
    repo.chats.mockResolvedValue([
      { id: 5, nombre: 'Gladis', canal: 'messenger', desde: 'x', que: 'y' },
    ]);
    const tarde = new Date('2026-12-24T20:00:00Z');
    await servicio.revisar(tarde);
    await servicio.revisar(tarde);
    expect(meta.enviarWhatsapp).toHaveBeenCalledTimes(1);
  });

  it('si Meta dice que pasó el plazo, sale la plantilla', async () => {
    const { servicio, repo, meta } = armar({
      escribio_en: reciente(),
      dia: false,
      pendientes: false,
      contingencias: false,
    });
    repo.chats.mockResolvedValue([
      { id: 5, nombre: 'Gladis', canal: 'messenger', desde: 'x', que: 'y' },
    ]);
    meta.enviarWhatsapp.mockRejectedValue(new ErrorDeMeta('plazo', 131047));
    await servicio.revisar(A_LAS_8);
    expect(plantilla(meta)).toBe(PLANTILLAS.chat);
  });

  it('el fallo queda anotado y no se repite', async () => {
    const { servicio, repo, meta } = armar();
    meta.enviarPlantilla.mockRejectedValue(new ErrorDeMeta('sin plantilla'));
    await servicio.revisar(A_LAS_8);
    await servicio.revisar(A_LAS_8);
    expect(meta.enviarPlantilla).toHaveBeenCalledTimes(1);
    expect(repo.anotar).toHaveBeenCalledWith(1, `dia:${HOY}#1`, {
      error: 'sin plantilla',
    });
  });

  const llega = (o: object = {}) =>
    ({
      canal: 'whatsapp',
      cuenta: 'N',
      contacto: FELIPE.telefono,
      id: 'w1',
      sentido: 'entra',
      texto: 'Ver aviso',
      enviadoEn: new Date().toISOString(),
      ...o,
    }) as never;
  const despues = () => new Promise((r) => setTimeout(r, 20));

  it('«Ver aviso» trae los tres, aunque Meta lo mande repetido', async () => {
    const { servicio, meta } = armar();
    expect(await servicio.esElEquipo(CANAL as never, llega())).toBe(true);
    expect(await servicio.esElEquipo(CANAL as never, llega())).toBe(true);
    await despues();
    expect(meta.enviarWhatsapp).toHaveBeenCalledTimes(3);
  });

  // Más de una persona (§81).
  const CAMILA = {
    id: 4,
    nombre: 'Camila',
    telefono: '56922222222',
    escribio_en: null as string | null,
  };
  const paraQuien = (m: jest.Mock) =>
    (m.mock.calls as string[][]).map((c) => c[2]);

  it('a otra persona le llega lo mismo, y los textos se arman una vez', async () => {
    const { servicio, repo, meta, correos } = armar(
      { escribio_en: reciente() },
      [{ ...CAMILA, escribio_en: reciente() }],
    );
    await servicio.revisar(A_LAS_8);
    await servicio.revisar(A_LAS_8);
    const a = FELIPE.telefono;
    const b = CAMILA.telefono;
    expect(paraQuien(meta.enviarWhatsapp)).toEqual([a, a, a, b, b, b]);
    expect(textos(meta).slice(0, 3)).toEqual(textos(meta).slice(3));
    expect(correos.leer).toHaveBeenCalledTimes(1);
    expect(repo.apartar).toHaveBeenCalledWith(1, `dia:${HOY}#4`);
  });

  it('las 24 horas de cada uno van aparte, y un fallo no frena al otro', async () => {
    const { servicio, repo, meta } = armar({ escribio_en: reciente() }, [
      CAMILA,
    ]);
    meta.enviarWhatsapp.mockRejectedValue(new ErrorDeMeta('no salió'));
    await servicio.revisar(A_LAS_8);
    expect(paraQuien(meta.enviarPlantilla)).toEqual([CAMILA.telefono]);
    expect(repo.anotar).toHaveBeenCalledWith(1, `dia:${HOY}#1`, {
      error: 'no salió',
    });
    expect(repo.anotar).toHaveBeenCalledWith(1, `dia:${HOY}#4`, {
      id_externo: 'm2',
    });
  });

  it('su «aviso» abre su propia ventana y le contesta a esa persona', async () => {
    const { servicio, repo, meta } = armar({}, [CAMILA]);
    const suyo = llega({ contacto: CAMILA.telefono, texto: 'aviso' });
    expect(await servicio.esElEquipo(CANAL as never, suyo)).toBe(true);
    await despues();
    expect(repo.escribio).toHaveBeenCalledWith(1, 4, expect.any(String));
    expect(new Set(paraQuien(meta.enviarWhatsapp))).toEqual(
      new Set([CAMILA.telefono]),
    );
  });

  it('otro número sigue siendo un cliente, y apagado también', async () => {
    const { servicio, meta } = armar();
    expect(
      await servicio.esElEquipo(CANAL as never, llega({ contacto: '569' })),
    ).toBe(false);
    expect(
      await armar({ activo: false }).servicio.esElEquipo(
        CANAL as never,
        llega(),
      ),
    ).toBe(false);
    await despues();
    expect(meta.enviarWhatsapp).not.toHaveBeenCalled();
  });
});
