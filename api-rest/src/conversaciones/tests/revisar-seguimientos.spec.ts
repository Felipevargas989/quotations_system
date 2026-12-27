import { HiloAlChat } from '../correo/hilo-al-chat.service';
import { RevisarSeguimientosService } from '../seguimiento/revisar-seguimientos.service';
import { USUARIO } from './piezas';

const CORREO = {
  texto: 'Hola Ana,\n\n¿Sigue en pie la fecha?',
  asunto: 'Cotización',
  sobre: 'm1',
  nota: '',
  resumen: '',
};

describe('enviar lo revisado', () => {
  const armar = (o: { email?: string | null; envio?: object } = {}) => {
    const q = {
      id: 'q1',
      quotation_number: 517,
      quotation_status: 'enviada',
      event_type: 'Paseo',
      event_date: '2099-01-17',
      event_end_date: null,
      people_count: 30,
      client_id: 'c1',
      client_contact_id: null,
      contact_name: 'Ana Soto',
      clients: {
        name: 'Ana',
        email: o.email === undefined ? 'ana@example.com' : o.email,
        phone: '9 1234 5678',
        client_contacts: [],
      },
    };
    const notas = [
      {
        id: 1,
        quotation_id: 'q1',
        created_at: '2026-11-01T12:00:00Z',
        tipo: 'correo',
        note: 'Cotización enviada.',
        next_contact_date: '2026-11-10',
        next_contact_done_at: null,
      },
    ];
    const repo = {
      vivas: () => Promise.resolve([q]),
      cotizacion: () => Promise.resolve(q),
      notas: () => Promise.resolve(notas),
      escribieron: () => Promise.resolve([]),
      borradores: () => Promise.resolve(new Map()),
    };
    const chats = { anotar: jest.fn(), cambiar: jest.fn() };
    const whatsapp = {
      enviar: jest.fn().mockResolvedValue({ accion: 'enviado', chat: 9 }),
    };
    const correos = {
      escribir: jest.fn().mockResolvedValue({
        decision: { modo: 'nuevo' },
        hilo: [],
        html: '<p>Hola Ana,</p><p>¿Sigue en pie?</p>',
      }),
      enviarRevisado: jest.fn().mockResolvedValue({
        buzon: 'contacto@x.cl',
        borrador_id: 'm2',
        hilo_id: 'h1',
        para: 'ana@example.com',
        cc: [],
        asunto: 'Cotización',
        ...o.envio,
      }),
    };
    const alChat = { abrir: jest.fn().mockResolvedValue(33) };
    const s = new RevisarSeguimientosService(
      repo as never,
      chats as never,
      {
        opciones: () => Promise.resolve({ canales: [{ id: 4 }] }),
      } as never,
      whatsapp as never,
      correos as never,
      alChat as never,
      {
        exigirElTipo: () => Promise.resolve(),
        tiposDelCargo: () => Promise.resolve(null),
      } as never,
      { cotizacionesConTope: () => Promise.resolve(new Set()) } as never,
      { setContext: jest.fn(), error: jest.fn() } as never,
    );
    return { s, notas, chats, whatsapp, correos, alChat };
  };

  it('lo que se muestra vuelve a ser los mismos párrafos', async () => {
    const { s } = armar();
    const { correo } = await s.escribir(USUARIO, 'q1');
    expect(correo?.texto).toBe('Hola Ana,\n\n¿Sigue en pie?');
  });

  it('sale lo que quedó escrito y abre su chat con el cliente', async () => {
    const { s, correos, alChat, chats } = armar();
    expect(await s.porCorreo(USUARIO, 'q1', CORREO)).toMatchObject({
      accion: 'enviado',
      chat: 33,
    });
    const [, , p] = correos.enviarRevisado.mock.calls[0] as [
      string,
      object,
      { html: string; deVerdad: boolean },
    ];
    expect(p.html).toContain('<p>Hola Ana,</p><p>&#191;Sigue');
    // Fuera de producción nunca sale de verdad.
    expect(p.deVerdad).toBe(false);
    expect(alChat.abrir).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ hilo: 'h1', id: 'm2', texto: CORREO.texto }),
    );
    expect(chats.cambiar).toHaveBeenCalledWith(33, 1, { client_id: 'c1' });
  });

  it('en el buzón personal de otra persona queda de borrador, sin chat', async () => {
    const { s, alChat } = armar({ envio: { solo_borrador: true } });
    expect(await s.porCorreo(USUARIO, 'q1', CORREO)).toMatchObject({
      accion: 'borrador',
      chat: null,
    });
    expect(alChat.abrir).not.toHaveBeenCalled();
  });

  it('si el chat falla, el correo ya salió y no se devuelve error', async () => {
    const { s, alChat } = armar();
    alChat.abrir.mockRejectedValue(new Error('sin red'));
    expect((await s.porCorreo(USUARIO, 'q1', CORREO)).accion).toBe('enviado');
  });

  it('con correo no sale por WhatsApp; sin correo, sí', async () => {
    const con = armar();
    await expect(con.s.porWhatsapp(USUARIO, 'q1')).rejects.toThrow('No salió');
    expect(con.whatsapp.enviar).not.toHaveBeenCalled();
    const sin = armar({ email: null });
    await sin.s.porWhatsapp(USUARIO, 'q1');
    expect(sin.whatsapp.enviar).toHaveBeenCalledTimes(1);
  });

  it('si alguien le escribió mientras se revisaba, no sale', async () => {
    const { s, notas, correos } = armar();
    notas.push({
      ...notas[0],
      id: 2,
      created_at: new Date().toISOString(),
      note: 'Se realiza seguimiento.',
    });
    await expect(s.porCorreo(USUARIO, 'q1', CORREO)).rejects.toThrow(
      'Se le escribió',
    );
    expect(correos.enviarRevisado).not.toHaveBeenCalled();
  });

  it('dos clics a la vez mandan uno', async () => {
    const { s, correos } = armar();
    const r = await Promise.allSettled([
      s.porCorreo(USUARIO, 'q1', CORREO),
      s.porCorreo(USUARIO, 'q1', CORREO),
    ]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(correos.enviarRevisado).toHaveBeenCalledTimes(1);
  });
});

describe('el correo que salió, en Comunicaciones', () => {
  const armar = (estaba: number | null = null) => {
    const repo = {
      canales: () =>
        Promise.resolve([
          { id: 9, company_id: 1, id_externo: 'contacto@x.cl' },
        ]),
      chatDelHilo: () => Promise.resolve(estaba),
      ponerSobre: jest.fn(),
      ponerAutor: jest.fn(),
    };
    const chats = {
      recibir: jest.fn().mockResolvedValue({ conversacion_id: 33 }),
    };
    const hilo = jest.fn().mockResolvedValue([
      {
        id: 'm1',
        sentido: 'entra',
        texto: 'Quiero cotizar',
        archivos: [],
        para: ['contacto@x.cl'],
        fecha: '2026-11-01T12:00:00Z',
      },
    ]);
    const s = new HiloAlChat(
      repo as never,
      chats as never,
      { buzon: () => ({ hilo }) } as never,
    );
    return { s, repo, chats, hilo };
  };
  const SALIO = {
    buzon: 'contacto@x.cl',
    hilo: 'h1',
    id: 'm2',
    asunto: 'RE: Cotización',
    texto: 'Hola',
    para: 'ana@example.com',
    copia: [],
    nombre: 'Ana',
    autor: { id: 'u1', nombre: 'Felipe' },
  };

  it('trae el hilo entero y lo que salió, con su asunto', async () => {
    const { s, repo, chats } = armar();
    expect(await s.abrir(1, SALIO)).toBe(33);
    const ids = (chats.recibir.mock.calls as [object, { id: string }][]).map(
      ([, m]) => m.id,
    );
    expect(ids).toEqual(['m1', 'm2']);
    expect(repo.ponerAutor).toHaveBeenCalledWith(
      expect.anything(),
      33,
      'm2',
      SALIO.autor,
    );
    expect(repo.ponerSobre).toHaveBeenCalledWith(
      expect.anything(),
      33,
      expect.objectContaining({
        asunto: 'Cotización',
        contacto_correo: 'ana@example.com',
      }),
    );
  });
  it('si el hilo ya tenía chat, solo se suma', async () => {
    const { s, hilo } = armar(33);
    await s.abrir(1, SALIO);
    expect(hilo).not.toHaveBeenCalled();
  });
  it('un buzón que no se atiende ahí no abre chat', async () => {
    const { s } = armar();
    expect(await s.abrir(1, { ...SALIO, buzon: 'felipe@x.cl' })).toBeNull();
  });
});
