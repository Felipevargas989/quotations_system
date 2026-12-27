import { ConflictException } from '@nestjs/common';
import type { User } from 'src/users/entities/user.entity';
import type { EnvioPreparado } from '../../../envio-belia/envio-con-belia.service';
import {
  porQueNoVaEnLaTanda,
  SeguimientoConBeliaService,
} from '../../../envio-belia/seguimiento-con-belia.service';
import { preguntarALaIA } from '../../../seguimiento/preguntar';

// El seguimiento que envía BelIA (doc 20 §20; Felipe, 28-11-2026: «siempre
// desde contacto@»): el hilo se busca SOLO en contacto@, en la tanda se
// saltan los que van por llamada o WhatsApp, y al enviar queda el próximo
// contacto en la bitácora con la regla de siempre (14 días por correo; con
// dos sin respuesta, una llamada en 7).

jest.mock('../../../seguimiento/preguntar', () => ({
  preguntarALaIA: jest.fn(),
}));

const CONTACTO = 'contacto@valledelsolquillon.cl';
const ENSAYO = 'felipe@valledelsolquillon.cl';
// Quien pide es Camila: felipe@ no es su buzón.
const usuario = {
  id: 'u1',
  company_id: 7,
  full_name: 'Camila',
  email: 'camila@valledelsolquillon.cl',
} as User;

const nota = (tipo: string, proximo: string | null, creada = '2026-11-01') => ({
  created_at: `${creada}T12:00:00Z`,
  tipo,
  note: 'x',
  next_contact_date: proximo,
  next_contact_done_at: null,
});

describe('porQueNoVaEnLaTanda', () => {
  it('deja fuera lo que no está enviado ni en negociación', () => {
    expect(porQueNoVaEnLaTanda('aceptada', [])).toMatch(/aceptada/);
  });
  it('salta lo que tiene el próximo contacto por WhatsApp o llamada', () => {
    expect(
      porQueNoVaEnLaTanda('enviada', [nota('whatsapp', '2026-11-20')]),
    ).toMatch(/por whatsapp, no por correo/);
    expect(
      porQueNoVaEnLaTanda('en_negociacion', [nota('llamada', '2026-11-20')]),
    ).toMatch(/por llamada/);
  });
  it('entra con próximo contacto por correo o sin compromiso', () => {
    expect(
      porQueNoVaEnLaTanda('enviada', [nota('correo', '2026-11-20')]),
    ).toBeNull();
    expect(porQueNoVaEnLaTanda('enviada', [])).toBeNull();
  });
});

const FELIPE = 'felipe@valledelsolquillon.cl';
const RESERVAS = 'reservas@valledelsolquillon.cl';

const armar = (
  o: { estado?: string; borrador?: string; ensayo?: boolean } = {},
) => {
  const outlook = {
    buzones: [
      CONTACTO,
      FELIPE,
      'camila@valledelsolquillon.cl',
      RESERVAS,
      'recepcion@valledelsolquillon.cl',
    ],
    esDeLaCasa: (c: string) => c.endsWith('@valledelsolquillon.cl'),
    esDeEventia: (c: string) => c.endsWith('@eventi-app.com'),
    buscar: jest.fn().mockResolvedValue([]),
    leerTexto: jest.fn().mockResolvedValue('texto'),
    borradorParaEnviar: jest
      .fn()
      .mockResolvedValue({ id: 'b1', enlace: 'https://x' }),
    borradorDeSeguimiento: jest
      .fn()
      .mockResolvedValue({ id: 'b2', enlace: 'https://y', hilo: 'h612' }),
    idInmutable: jest.fn().mockResolvedValue({ id: 'inm1', hilo: null }),
    estadoDelBorrador: jest
      .fn()
      .mockResolvedValue({ estado: o.borrador ?? 'borrador' }),
    enviar: jest.fn().mockResolvedValue(undefined),
    botarBorrador: jest.fn().mockResolvedValue(undefined),
  };
  const q = {
    id: 'q1',
    quotation_number: 612,
    quotation_status: o.estado ?? 'enviada',
    event_type: 'Almuerzo',
    event_date: '2099-12-12',
    event_end_date: null,
    people_count: 80,
    children_count: 0,
    total_amount: 2_800_000,
    sent_at: '2026-11-10T12:00:00Z',
    created_at: '2026-11-05T12:00:00Z',
    contact_name: 'Ana',
    client_contact_id: null,
    observations: null,
    comentario_interno: null,
    clients: {
      name: 'Ecofor',
      client_type: 'empresa',
      email: 'ana@ecofor.cl',
      client_contacts: [],
    },
  };
  const lecturas = {
    cotizacion: jest.fn().mockResolvedValue(q),
    bitacora: jest.fn().mockResolvedValue([]),
    borradoresEnEspera: jest.fn().mockResolvedValue([]),
    registrarBorrador: jest.fn().mockResolvedValue(undefined),
  };
  const seguimiento = {
    llaveDeOutlook: () => outlook,
    outlookQueSoloLee: () => outlook,
  };
  const envio = {
    buzon: () =>
      o.ensayo === false
        ? { buzon: CONTACTO, ensayo: false }
        : { buzon: ENSAYO, ensayo: true },
  };
  const bitacora = { crearComoBeliaAPedidoDe: jest.fn().mockResolvedValue({}) };
  const choques = {
    cotizacionesConTope: jest.fn().mockResolvedValue(new Set()),
  };
  const logger = {
    setContext: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  };
  const s = new SeguimientoConBeliaService(
    lecturas as never,
    seguimiento as never,
    envio as never,
    bitacora as never,
    choques as never,
    logger as never,
  );
  return { s, outlook, lecturas, bitacora };
};

const preparado = (o: Partial<EnvioPreparado> = {}): EnvioPreparado => ({
  clase: 'seguimiento',
  sin_respuesta: 0,
  quotation_id: 'q1',
  numero: 612,
  cliente: 'Ecofor',
  para: 'ana@ecofor.cl',
  cc: [],
  para_real: null,
  buzon: CONTACTO,
  en_hilo: true,
  asunto: 'Cotización',
  borrador_id: 'inm1',
  enlace: null,
  texto: 'Hola Ana',
  resumen: 'pregunta si sigue la fecha',
  nota: 'Recibió la cotización y no ha respondido.',
  total: '$2.800.000',
  costo_usd: 0.01,
  ...o,
});

describe('SeguimientoConBeliaService.preparar', () => {
  const OLD = process.env.ANTHROPIC_API_KEY;
  beforeAll(() => {
    process.env.ANTHROPIC_API_KEY = 'k';
  });
  afterAll(() => {
    process.env.ANTHROPIC_API_KEY = OLD;
  });

  it('sin hilo en contacto@ va como correo nuevo, con la voz de contacto@ y al buzón de ensayo en el laboratorio', async () => {
    (preguntarALaIA as jest.Mock).mockResolvedValue({
      accion: 'borrador',
      motivo: '',
      asunto: 'Seguimiento cotización Ecofor',
      cuerpo_html: '<p>Hola Ana, ¿cómo está?</p>',
      angulo: 'pregunta si sigue la fecha',
      nota: 'Sin conversación previa por correo.',
    });
    const { s, outlook } = armar();
    const r = (await s.preparar('q1', usuario, true)) as EnvioPreparado;
    // Busca solo en el buzón de este motor, nunca en los otros de la casa.
    expect(outlook.buscar).toHaveBeenCalledWith(ENSAYO, 'ana@ecofor.cl');
    expect(
      outlook.buscar.mock.calls.every(([b]: [string]) => b === ENSAYO),
    ).toBe(true);
    const llamadas = (preguntarALaIA as jest.Mock).mock.calls as unknown[][];
    const mensaje = llamadas[0][3] as string;
    expect(mensaje).toContain(CONTACTO);
    const borrador = (
      outlook.borradorParaEnviar.mock.calls as unknown[][]
    )[0][0];
    expect(borrador).toMatchObject({
      buzon: ENSAYO,
      idMensaje: null,
      para: ENSAYO,
      ensayo: true,
      asunto: 'Seguimiento cotización Ecofor',
    });
    expect(r).toMatchObject({
      clase: 'seguimiento',
      en_hilo: false,
      para_real: 'ana@ecofor.cl',
      nota: 'Sin conversación previa por correo.',
    });
  });

  const conHiloEn = (buzon: string) => (b: string) =>
    Promise.resolve(
      b === buzon
        ? [
            {
              id: 'm1',
              hilo: 'h612',
              de: CONTACTO,
              para: ['ana@ecofor.cl'],
              cc: [],
              asunto: 'Cotización N° 612',
              fecha: '2026-11-15T12:00:00Z',
              adelanto: 'Le enviamos la cotización',
              borrador: false,
            },
          ]
        : [],
    );
  const escribe = () =>
    (preguntarALaIA as jest.Mock).mockResolvedValue({
      accion: 'borrador',
      motivo: '',
      asunto: '',
      cuerpo_html: '<p>Hola Ana</p>',
      angulo: 'pregunta si sigue la fecha',
      nota: 'Recibió la cotización.',
    });

  it('con el hilo en reservas@ sale desde ahí, en el hilo y listo para enviar', async () => {
    escribe();
    const { s, outlook } = armar({ ensayo: false });
    outlook.buscar.mockImplementation(conHiloEn(RESERVAS));
    const r = (await s.preparar('q1', usuario, true)) as EnvioPreparado;
    expect(r).toMatchObject({ buzon: RESERVAS, en_hilo: true });
    expect(r.solo_borrador).toBeUndefined();
    expect(outlook.borradorParaEnviar).toHaveBeenCalledWith(
      expect.objectContaining({ buzon: RESERVAS, idMensaje: 'm1' }),
    );
  });

  it('con el hilo en felipe@ queda como borrador para su dueño', async () => {
    escribe();
    const { s, outlook } = armar({ ensayo: false });
    outlook.buscar.mockImplementation(conHiloEn(FELIPE));
    const r = (await s.preparar('q1', usuario, true)) as EnvioPreparado;
    expect(r).toMatchObject({
      buzon: FELIPE,
      solo_borrador: true,
      modo: 'seguimiento',
    });
    expect(outlook.borradorDeSeguimiento).toHaveBeenCalled();
    expect(outlook.borradorParaEnviar).not.toHaveBeenCalled();
  });

  it('en la tanda salta sin llamar a la IA lo que va por WhatsApp', async () => {
    (preguntarALaIA as jest.Mock).mockClear();
    const { s, lecturas } = armar();
    lecturas.bitacora.mockResolvedValue([nota('whatsapp', '2026-11-20')]);
    const r = await s.preparar('q1', usuario, false);
    expect(r).toMatchObject({ motivo: expect.stringMatching(/whatsapp/) });
    expect(preguntarALaIA).not.toHaveBeenCalled();
  });
});

type FilaDeBitacora = { tipo: string; next_contact_date: string; note: string };
const filaAnotada = (b: { crearComoBeliaAPedidoDe: jest.Mock }) =>
  (b.crearComoBeliaAPedidoDe.mock.calls as unknown[][])[0][1] as FilaDeBitacora;

describe('SeguimientoConBeliaService.enviar', () => {
  it('envía y anota el próximo correo en 14 días con lo hablado', async () => {
    const { s, outlook, bitacora } = armar();
    const r = await s.enviar(preparado(), usuario);
    expect(outlook.enviar).toHaveBeenCalledWith(CONTACTO, 'inm1');
    const fila = filaAnotada(bitacora);
    expect(fila.tipo).toBe('correo');
    expect(fila.next_contact_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(fila.note).toMatch(/Seguimiento con IA enviado desde contacto@/);
    expect(fila.note).toMatch(/Lo hablado: Recibió la cotización/);
    expect(r.aviso).toMatch(/en su hilo/);
  });

  it('con tres sin respuesta, lo que sigue es llamar', async () => {
    const { s, bitacora } = armar();
    await s.enviar(preparado({ sin_respuesta: 2 }), usuario);
    const fila = filaAnotada(bitacora);
    expect(fila.tipo).toBe('llamada');
    expect(fila.note).toMatch(/toca llamar/);
  });

  it('no envía si la cotización ya no está enviada ni en negociación', async () => {
    const { s, outlook } = armar({ estado: 'aceptada' });
    await expect(s.enviar(preparado(), usuario)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(outlook.enviar).not.toHaveBeenCalled();
  });

  it('un buzón personal nunca envía: deja el borrador y lo registra para ver cuándo sale', async () => {
    const { s, outlook, lecturas, bitacora } = armar();
    const r = await s.enviar(
      preparado({ buzon: FELIPE, solo_borrador: true, modo: 'seguimiento' }),
      usuario,
    );
    expect(outlook.enviar).not.toHaveBeenCalled();
    expect(r.aviso).toMatch(/No lo envié/);
    expect(lecturas.registrarBorrador).toHaveBeenCalledWith(
      expect.objectContaining({ buzon: FELIPE, borrador_id: 'inm1' }),
    );
    expect(bitacora.crearComoBeliaAPedidoDe).toHaveBeenCalledWith(
      usuario,
      expect.objectContaining({
        note: expect.stringMatching(/buzón personal/),
      }),
    );
  });

  it('no envía si el borrador ya no está en Outlook', async () => {
    const { s, outlook } = armar({ borrador: 'no_esta' });
    await expect(s.enviar(preparado(), usuario)).rejects.toThrow(/Pídemelo/);
    expect(outlook.enviar).not.toHaveBeenCalled();
  });
});

describe('SeguimientoConBeliaService.enviarRevisado', () => {
  const correo = (id: string, de: string, fecha: string) => ({
    id,
    hilo: 'h612',
    de,
    para: [CONTACTO],
    cc: [],
    asunto: 'Cotización N° 612',
    fecha,
    borrador: false,
    adelanto: '',
    adjuntos: false,
  });
  const NUESTRO = correo('m1', CONTACTO, '2026-11-20T12:00:00Z');
  const p = {
    sobre: 'm1',
    html: '<p>Hola Ana</p>',
    asunto: '',
    nota: '',
    resumen: '',
    deVerdad: true,
  };

  it('con tres sin respuesta en el hilo, no se escribe otro', async () => {
    const { s, outlook } = armar({ ensayo: false });
    outlook.buscar.mockResolvedValue([
      NUESTRO,
      correo('m2', CONTACTO, '2026-11-27T12:00:00Z'),
      correo('m3', CONTACTO, '2026-12-04T12:00:00Z'),
    ]);
    const r = await s.escribir('q1', usuario, {
      aPedido: true,
      soloLeer: true,
    });
    expect(r).toMatchObject({
      motivo: expect.stringContaining('toca llamar: lleva 3') as string,
    });
    expect(outlook.leerTexto).not.toHaveBeenCalled();
  });

  it('sale sobre el último correo del hilo y queda anotado', async () => {
    const { s, outlook, bitacora } = armar({ ensayo: false });
    outlook.buscar.mockResolvedValue([NUESTRO]);
    const r = await s.enviarRevisado('q1', usuario, p);
    expect(outlook.borradorParaEnviar).toHaveBeenCalledWith(
      expect.objectContaining({ idMensaje: 'm1', para: 'ana@ecofor.cl' }),
    );
    expect(outlook.enviar).toHaveBeenCalledWith(CONTACTO, 'inm1');
    expect(bitacora.crearComoBeliaAPedidoDe).toHaveBeenCalledTimes(1);
    expect(r.solo_borrador).toBeUndefined();
  });

  it('si salió o llegó otro después, no sale', async () => {
    const { s, outlook } = armar({ ensayo: false });
    outlook.buscar.mockResolvedValue([
      NUESTRO,
      correo('m2', CONTACTO, '2026-12-01T12:00:00Z'),
    ]);
    await expect(s.enviarRevisado('q1', usuario, p)).rejects.toThrow(
      'más nuevo',
    );
    expect(outlook.borradorParaEnviar).not.toHaveBeenCalled();
  });

  it('en el laboratorio no se toca ningún buzón, pero se anota', async () => {
    const { s, outlook, bitacora } = armar();
    outlook.buscar.mockResolvedValue([NUESTRO]);
    const r = await s.enviarRevisado('q1', usuario, { ...p, deVerdad: false });
    expect(outlook.borradorParaEnviar).not.toHaveBeenCalled();
    expect(outlook.enviar).not.toHaveBeenCalled();
    expect(r).toMatchObject({ buzon: CONTACTO, hilo_id: 'h612' });
    expect(bitacora.crearComoBeliaAPedidoDe).toHaveBeenCalledTimes(1);
  });

  it('si no se pudo enviar, no deja el borrador botado', async () => {
    const { s, outlook } = armar({ ensayo: false });
    outlook.buscar.mockResolvedValue([NUESTRO]);
    outlook.enviar.mockRejectedValue(new Error('sin red'));
    await expect(s.enviarRevisado('q1', usuario, p)).rejects.toThrow();
    expect(outlook.botarBorrador).toHaveBeenCalledWith(CONTACTO, 'inm1');
  });
});
