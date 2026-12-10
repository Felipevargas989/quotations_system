import { ConflictException } from '@nestjs/common';
import type { User } from 'src/users/entities/user.entity';
import type { EnvioPreparado } from '../../../envio-belia/envio-con-belia.service';
import { RespuestaConBeliaService } from '../../../envio-belia/respuesta-con-belia.service';
import { preguntarALaIA } from '../../../seguimiento/preguntar';

// El correo a pedido que envía BelIA (doc 20 §22; Felipe, 01-12-2026: «que
// BelIA sea capaz de enviar ese correo, una vez que yo le confirme»): vale
// para un evento ya realizado, el hilo se busca SOLO en contacto@, el
// laboratorio nunca le escribe a un cliente, y si un adjunto no se puede
// colgar el correo no sale.

jest.mock('../../../seguimiento/preguntar', () => ({
  preguntarALaIA: jest.fn(),
}));

const CONTACTO = 'contacto@valledelsolquillon.cl';
const FELIPE = 'felipe@valledelsolquillon.cl';
const RESERVAS = 'reservas@valledelsolquillon.cl';
const BUZONES = [
  CONTACTO,
  FELIPE,
  'camila@valledelsolquillon.cl',
  RESERVAS,
  'recepcion@valledelsolquillon.cl',
];
/** El hilo de la 481 en un buzón: el asunto nombra su N°. */
const hiloEn = (buzon: string) => (b: string) =>
  Promise.resolve(
    b === buzon
      ? [
          {
            id: 'm1',
            hilo: 'h481',
            de: 'ana@santotomas.cl',
            para: [buzon],
            cc: [],
            asunto: 'Cotización N° 481',
            fecha: '2026-11-20T12:00:00Z',
            adelanto: 'Hola',
            borrador: false,
          },
        ]
      : [],
  );
const ENSAYO = 'felipe@valledelsolquillon.cl';
// Quien pide es Camila: felipe@ no es su buzón.
const usuario = {
  id: 'u1',
  company_id: 7,
  full_name: 'Camila',
  email: 'camila@valledelsolquillon.cl',
} as User;
const felipe = {
  id: 'u2',
  company_id: 7,
  full_name: 'Felipe',
  email: 'felipe@valledelsolquillon.cl',
} as User;
const PDF = {
  name: 'F386_Santo Tomás_481.pdf',
  contentType: 'application/pdf',
  contentBytes: 'JVBERg==',
};

const armar = (o: { ensayo?: boolean; borrador?: string } = {}) => {
  const outlook = {
    buzones: BUZONES,
    esDeLaCasa: (c: string) => c.endsWith('@valledelsolquillon.cl'),
    esDeEventia: (c: string) => c.endsWith('@eventi-app.com'),
    buscar: jest.fn().mockResolvedValue([]),
    leerTexto: jest.fn().mockResolvedValue('texto'),
    borradorParaEnviar: jest
      .fn()
      .mockResolvedValue({ id: 'b1', enlace: 'https://x' }),
    borradorDeSeguimiento: jest
      .fn()
      .mockResolvedValue({ id: 'b2', enlace: 'https://y' }),
    idInmutable: jest.fn().mockResolvedValue({ id: 'inm1', hilo: null }),
    estadoDelBorrador: jest
      .fn()
      .mockResolvedValue({ estado: o.borrador ?? 'borrador' }),
    adjuntar: jest.fn().mockResolvedValue(undefined),
    enviar: jest.fn().mockResolvedValue(undefined),
  };
  const q = {
    id: 'q481',
    quotation_number: 481,
    quotation_status: 'realizada',
    event_type: 'Seminario',
    event_date: '2026-11-05',
    event_end_date: null,
    people_count: 80,
    children_count: 0,
    total_amount: 5_611_600,
    sent_at: null,
    created_at: '2026-10-05T12:00:00Z',
    contact_name: 'Ana',
    client_contact_id: null,
    observations: null,
    comentario_interno: null,
    clients: {
      name: 'Santo Tomás',
      client_type: 'empresa',
      email: 'ana@santotomas.cl',
      client_contacts: [],
    },
  };
  const lecturas = {
    cotizacion: jest.fn((_id: string, empresa: number) =>
      Promise.resolve(empresa === 7 ? q : null),
    ),
    bitacora: jest.fn().mockResolvedValue([]),
  };
  const bitacora = { crearComoBeliaAPedidoDe: jest.fn().mockResolvedValue({}) };
  const s = new RespuestaConBeliaService(
    lecturas as never,
    { llaveDeOutlook: () => outlook } as never,
    {
      buzon: () =>
        o.ensayo
          ? { buzon: ENSAYO, ensayo: true }
          : { buzon: CONTACTO, ensayo: false },
    } as never,
    bitacora as never,
    {
      setContext: jest.fn(),
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    } as never,
  );
  return { s, outlook, bitacora };
};

const preparado = (o: Partial<EnvioPreparado> = {}): EnvioPreparado => ({
  clase: 'respuesta',
  adjuntos: ['Factura N° 386 ($2.805.800)'],
  folios: [386],
  quotation_id: 'q481',
  numero: 481,
  cliente: 'Santo Tomás',
  para: 'ana@santotomas.cl',
  cc: [],
  para_real: null,
  buzon: CONTACTO,
  en_hilo: false,
  asunto: 'Sus facturas',
  borrador_id: 'inm1',
  enlace: null,
  texto: 'Le enviamos…',
  resumen: 'le manda la factura N° 386',
  nota: 'Se le mandó la factura N° 386.',
  total: '$5.611.600',
  costo_usd: 0.03,
  ...o,
});

describe('el correo a pedido: preparar', () => {
  beforeAll(() => {
    process.env.ANTHROPIC_API_KEY = 'x';
  });
  beforeEach(() => {
    (preguntarALaIA as jest.Mock).mockReset().mockResolvedValue({
      accion: 'borrador',
      motivo: '',
      asunto: 'Facturas de su evento',
      cuerpo_html: '<p>Le enviamos la factura N° 386.</p>',
      angulo: 'le manda la factura N° 386',
      nota: 'Se le mandó la factura N° 386.',
    });
  });

  it('entra un evento realizado, sin hilo va desde contacto@, y le pasa a la IA el pedido y los folios', async () => {
    const { s, outlook } = armar();
    const r = (await s.preparar('q481', usuario, 'que van sus facturas', {
      lineas: ['Factura N° 386, del 08-11-2026, por $2.805.800'],
      rotulos: ['Factura N° 386 ($2.805.800)'],
      folios: [386],
    })) as EnvioPreparado;
    // Busca el hilo en los cinco buzones; sin hilo, sale de contacto@.
    expect(outlook.buscar).toHaveBeenCalledTimes(5);
    const [, , , mensaje] = (preguntarALaIA as jest.Mock).mock.calls[0] as [
      unknown,
      unknown,
      unknown,
      string,
    ];
    expect(mensaje).toContain('que van sus facturas');
    expect(mensaje).toContain('- Factura N° 386, del 08-11-2026');
    expect(r).toMatchObject({
      clase: 'respuesta',
      para: 'ana@santotomas.cl',
      buzon: CONTACTO,
      adjuntos: ['Factura N° 386 ($2.805.800)'],
      folios: [386],
      borrador_id: 'inm1',
    });
    // Todavía nada sale ni lleva adjuntos: eso es del «Sí».
    expect(outlook.adjuntar).not.toHaveBeenCalled();
    expect(outlook.enviar).not.toHaveBeenCalled();
  });

  it('sin el hilo propio de la cotización va como correo nuevo, nunca en otro hilo del cliente', async () => {
    const { s, outlook } = armar();
    outlook.buscar.mockResolvedValue([
      {
        id: 'm1',
        hilo: 'h-otro',
        de: 'ana@santotomas.cl',
        para: [CONTACTO],
        cc: [],
        asunto: 'Consulta por las cabañas',
        fecha: '2026-11-20T12:00:00Z',
        adelanto: 'Hola',
        borrador: false,
      },
    ]);
    const r = (await s.preparar(
      'q481',
      usuario,
      'hola',
      null,
    )) as EnvioPreparado;
    expect(r.en_hilo).toBe(false);
    expect(outlook.borradorParaEnviar).toHaveBeenCalledWith(
      expect.objectContaining({ idMensaje: null, para: 'ana@santotomas.cl' }),
    );
  });

  it('con el hilo en reservas@ (compartido) sale desde ahí, en el hilo y con su firma', async () => {
    const { s, outlook } = armar();
    outlook.buscar.mockImplementation(hiloEn(RESERVAS));
    const r = (await s.preparar(
      'q481',
      usuario,
      'hola',
      null,
    )) as EnvioPreparado;
    expect(r).toMatchObject({ buzon: RESERVAS, en_hilo: true });
    expect(r.solo_borrador).toBeUndefined();
    const [p] = outlook.borradorParaEnviar.mock.calls[0] as [
      { buzon: string; idMensaje: string; firma: { html: string } },
    ];
    expect(p).toMatchObject({ buzon: RESERVAS, idMensaje: 'm1' });
    expect(p.firma.html).toContain('ALOJAMIENTOS');
    const [, , , mensaje] = (preguntarALaIA as jest.Mock).mock.calls[0] as [
      unknown,
      unknown,
      unknown,
      string,
    ];
    expect(mensaje).toContain(`Buzón: ${RESERVAS}`);
  });

  it('con el hilo en felipe@ (personal) queda como borrador con el aviso ámbar, y no para enviar', async () => {
    const { s, outlook } = armar();
    outlook.buscar.mockImplementation(hiloEn(FELIPE));
    const r = (await s.preparar(
      'q481',
      usuario,
      'hola',
      null,
    )) as EnvioPreparado;
    expect(r).toMatchObject({
      buzon: FELIPE,
      en_hilo: true,
      solo_borrador: true,
    });
    // Con la firma de Felipe (§24).
    expect(outlook.borradorDeSeguimiento).toHaveBeenCalledWith(
      FELIPE,
      'm1',
      expect.any(String),
      'ana@santotomas.cl',
      [],
      expect.objectContaining({ html: expect.stringContaining('Con afecto') }),
    );
    expect(outlook.borradorParaEnviar).not.toHaveBeenCalled();
  });

  it('si lo pide el dueño del buzón personal, sale desde ahí y listo para enviar, con su firma (§24)', async () => {
    const { s, outlook } = armar();
    outlook.buscar.mockImplementation(hiloEn(FELIPE));
    const r = (await s.preparar(
      'q481',
      felipe,
      'hola',
      null,
    )) as EnvioPreparado;
    expect(r).toMatchObject({ buzon: FELIPE, en_hilo: true });
    expect(r.solo_borrador).toBeUndefined();
    const [p] = outlook.borradorParaEnviar.mock.calls[0] as [
      { buzon: string; firma: { html: string } },
    ];
    expect(p.buzon).toBe(FELIPE);
    expect(p.firma.html).toContain('Con afecto');
    expect(outlook.borradorDeSeguimiento).not.toHaveBeenCalled();
  });

  describe('«en el hilo» (doc 20 §28: la factura 416 de la 500, 10-12-2026)', () => {
    /** El hilo real: en un buzón, con un asunto que no nombra la cotización,
     *  y uno más viejo del cliente en contacto@. */
    const hilosDelCliente = (buzonDelHilo: string) => (b: string) =>
      Promise.resolve(
        b === buzonDelHilo
          ? [
              {
                id: 'pgp-1',
                hilo: 'h-pgp',
                de: 'ana@santotomas.cl',
                para: [b],
                cc: [],
                asunto: 'Detalle PGP 2026 OT Caldera, hospedajes y colaciones',
                fecha: '2026-12-05T12:00:00Z',
                adelanto: 'Hola',
                borrador: false,
              },
              {
                id: 'pgp-2',
                hilo: 'h-pgp',
                de: b,
                para: ['ana@santotomas.cl'],
                cc: ['jefe@santotomas.cl'],
                asunto:
                  'RE: Detalle PGP 2026 OT Caldera, hospedajes y colaciones',
                fecha: '2026-12-06T12:00:00Z',
                adelanto: 'Listo',
                borrador: false,
              },
            ]
          : b === CONTACTO
            ? [
                {
                  id: 'viejo',
                  hilo: 'h-viejo',
                  de: 'ana@santotomas.cl',
                  para: [CONTACTO],
                  cc: [],
                  asunto: 'Consulta por las cabañas',
                  fecha: '2026-08-01T12:00:00Z',
                  adelanto: 'Hola',
                  borrador: false,
                },
              ]
            : [],
      );

    it('con el pedido y sin hilo de la cotización, va en el último hilo con el cliente, con su asunto y su buzón', async () => {
      const { s, outlook } = armar();
      outlook.buscar.mockImplementation(hilosDelCliente(RESERVAS));
      const r = (await s.preparar(
        'q481',
        usuario,
        'que va la factura',
        null,
        true,
      )) as EnvioPreparado;
      expect(r).toMatchObject({
        buzon: RESERVAS,
        en_hilo: true,
        hilo_del_cliente: true,
        asunto: 'RE: Detalle PGP 2026 OT Caldera, hospedajes y colaciones',
        cc: ['jefe@santotomas.cl'],
      });
      expect(r.solo_borrador).toBeUndefined();
      // Responde al último correo de ese hilo, desde reservas@.
      expect(outlook.borradorParaEnviar).toHaveBeenCalledWith(
        expect.objectContaining({ buzon: RESERVAS, idMensaje: 'pgp-2' }),
      );
    });

    it('sin el pedido, el mismo cliente va como correo nuevo (lo de siempre)', async () => {
      const { s, outlook } = armar();
      outlook.buscar.mockImplementation(hilosDelCliente(RESERVAS));
      const r = (await s.preparar(
        'q481',
        usuario,
        'que va la factura',
        null,
      )) as EnvioPreparado;
      expect(r).toMatchObject({ buzon: CONTACTO, en_hilo: false });
      expect(r.hilo_del_cliente).toBeUndefined();
      expect(r.sin_hilo_con_el_cliente).toBeUndefined();
      expect(outlook.borradorParaEnviar).toHaveBeenCalledWith(
        expect.objectContaining({ buzon: CONTACTO, idMensaje: null }),
      );
    });

    it('si ese hilo está en felipe@ y lo pide otra persona, queda como borrador ahí', async () => {
      const { s, outlook } = armar();
      outlook.buscar.mockImplementation(hilosDelCliente(FELIPE));
      const r = (await s.preparar(
        'q481',
        usuario,
        'que va la factura',
        null,
        true,
      )) as EnvioPreparado;
      expect(r).toMatchObject({
        buzon: FELIPE,
        en_hilo: true,
        hilo_del_cliente: true,
        solo_borrador: true,
      });
      expect(outlook.borradorDeSeguimiento).toHaveBeenCalledWith(
        FELIPE,
        'pgp-2',
        expect.any(String),
        'ana@santotomas.cl',
        ['jefe@santotomas.cl'],
        expect.anything(),
      );
      expect(outlook.borradorParaEnviar).not.toHaveBeenCalled();
    });

    it('si ese hilo ya tiene un borrador, no escribe otro', async () => {
      const { s, outlook } = armar();
      outlook.buscar.mockImplementation(async (b: string) => {
        const m = await hilosDelCliente(RESERVAS)(b);
        return b === RESERVAS
          ? [...m, { ...m[1], id: 'borr', borrador: true }]
          : m;
      });
      const r = await s.preparar('q481', usuario, 'x', null, true);
      expect(r).toMatchObject({
        motivo: `ya hay un borrador en el hilo de ${RESERVAS}.`,
      });
      expect(outlook.borradorParaEnviar).not.toHaveBeenCalled();
    });

    it('con el pedido y ningún hilo con el cliente, va como correo nuevo y lo avisa', async () => {
      const { s, outlook } = armar();
      const r = (await s.preparar(
        'q481',
        usuario,
        'x',
        null,
        true,
      )) as EnvioPreparado;
      expect(r).toMatchObject({
        buzon: CONTACTO,
        en_hilo: false,
        sin_hilo_con_el_cliente: true,
      });
      expect(outlook.borradorParaEnviar).toHaveBeenCalledWith(
        expect.objectContaining({ idMensaje: null }),
      );
    });

    it('un aviso de Eventia no cuenta como el último correo del cliente', async () => {
      const { s, outlook } = armar();
      outlook.buscar.mockImplementation((b: string) =>
        Promise.resolve(
          b === CONTACTO
            ? [
                {
                  id: 'ev',
                  hilo: 'h-ev',
                  de: 'hola@eventi-app.com',
                  para: ['ana@santotomas.cl'],
                  cc: [],
                  asunto: 'Recordatorio de pago N° 999',
                  fecha: '2026-12-05T12:00:00Z',
                  adelanto: '',
                  borrador: false,
                },
              ]
            : [],
        ),
      );
      const r = (await s.preparar(
        'q481',
        usuario,
        'x',
        null,
        true,
      )) as EnvioPreparado;
      expect(r).toMatchObject({
        en_hilo: false,
        sin_hilo_con_el_cliente: true,
      });
    });
  });

  it('en el laboratorio va al buzón de ensayo, nunca al cliente', async () => {
    const { s, outlook } = armar({ ensayo: true });
    const r = (await s.preparar(
      'q481',
      usuario,
      'hola',
      null,
    )) as EnvioPreparado;
    expect(r).toMatchObject({
      para: ENSAYO,
      para_real: 'ana@santotomas.cl',
      cc: [],
    });
    expect(outlook.borradorParaEnviar).toHaveBeenCalledWith(
      expect.objectContaining({ para: ENSAYO, ensayo: true, cc: [] }),
    );
  });

  it('otra empresa no encuentra la cotización', async () => {
    const { s } = armar();
    await expect(
      s.preparar('q481', { ...usuario, company_id: 8 } as User, 'x', null),
    ).rejects.toThrow(/no encontrada/);
  });
});

describe('el correo a pedido: el «Sí, enviar»', () => {
  it('cuelga los PDF, envía y lo anota en la bitácora sin próximo contacto', async () => {
    const { s, outlook, bitacora } = armar();
    const r = await s.enviar(preparado(), usuario, [PDF]);
    expect(outlook.adjuntar).toHaveBeenCalledWith(CONTACTO, 'inm1', PDF);
    expect(outlook.enviar).toHaveBeenCalledWith(CONTACTO, 'inm1');
    expect(r.aviso).toMatch(/enviado a ana@santotomas\.cl desde contacto@/);
    expect(r.aviso).toMatch(/Factura N° 386/);
    expect(bitacora.crearComoBeliaAPedidoDe).toHaveBeenCalledWith(
      usuario,
      expect.objectContaining({
        quotation_id: 'q481',
        tipo: 'correo',
        next_contact_date: null,
      }),
    );
  });

  it('en el último hilo con el cliente, la bitácora dice en cuál (no «en su hilo»)', async () => {
    const { s, bitacora } = armar();
    const r = await s.enviar(
      preparado({
        buzon: RESERVAS,
        en_hilo: true,
        hilo_del_cliente: true,
        asunto: 'Detalle PGP 2026',
      }),
      usuario,
      [PDF],
    );
    expect(r.aviso).toMatch(/en el hilo «Detalle PGP 2026»/);
    expect(bitacora.crearComoBeliaAPedidoDe).toHaveBeenCalledWith(
      usuario,
      expect.objectContaining({
        note: expect.stringMatching(
          /en el hilo «Detalle PGP 2026» \(el último con el cliente; no es el de la cotización\)/,
        ),
      }),
    );
  });

  it('un buzón personal nunca envía: el «Sí» deja el borrador con los PDF y lo anota', async () => {
    const { s, outlook, bitacora } = armar();
    const r = await s.enviar(
      preparado({ buzon: FELIPE, solo_borrador: true, en_hilo: true }),
      usuario,
      [PDF],
    );
    expect(outlook.adjuntar).toHaveBeenCalledWith(FELIPE, 'inm1', PDF);
    expect(outlook.enviar).not.toHaveBeenCalled();
    expect(r.aviso).toMatch(/No lo envié/);
    expect(bitacora.crearComoBeliaAPedidoDe).toHaveBeenCalledWith(
      usuario,
      expect.objectContaining({
        note: expect.stringMatching(
          /Borrador de correo con IA listo en el hilo de felipe@/,
        ),
      }),
    );
  });

  it('aunque la propuesta guardada no lo diga, otra persona no envía desde felipe@', async () => {
    const { s, outlook } = armar();
    await s.enviar(preparado({ buzon: FELIPE }), usuario, []);
    expect(outlook.enviar).not.toHaveBeenCalled();
  });

  it('el dueño sí envía desde su buzón (§24)', async () => {
    const { s, outlook } = armar();
    await s.enviar(preparado({ buzon: FELIPE }), felipe, [PDF]);
    expect(outlook.enviar).toHaveBeenCalledWith(FELIPE, 'inm1');
  });

  it('si un adjunto no se puede colgar, el correo no sale', async () => {
    const { s, outlook, bitacora } = armar();
    outlook.adjuntar.mockRejectedValue(new Error('413'));
    await expect(s.enviar(preparado(), usuario, [PDF])).rejects.toThrow('413');
    expect(outlook.enviar).not.toHaveBeenCalled();
    expect(bitacora.crearComoBeliaAPedidoDe).not.toHaveBeenCalled();
  });

  it('si el borrador ya no está, no envía', async () => {
    const { s, outlook } = armar({ borrador: 'enviado' });
    await expect(s.enviar(preparado(), usuario, [PDF])).rejects.toThrow(
      ConflictException,
    );
    expect(outlook.enviar).not.toHaveBeenCalled();
  });
});
