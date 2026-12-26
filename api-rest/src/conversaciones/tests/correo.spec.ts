import { BuzonDeGmail, aCorreo, type DeGmail } from '../correo/buzon-gmail';
import { BuzonDeOutlook } from '../correo/buzon-outlook';
import { carpetaDe, type Cerrado } from '../correo/carpeta';
import { CorreoDelChat, mimeDe } from '../correo/correo-del-chat.service';
import type { Buzon, CorreoLeido } from '../correo/correo-leido';
import { CorreoService } from '../correo/correo.service';
import { clasificar } from '../correo/filtro';
import { LectorDeCorreo } from '../correo/lector-de-correo.service';
import { soloLoNuevo, textoDelHtml } from '../correo/limpiar';
import { armarMime, encabezado } from '../correo/mime';
import { conElSobre } from '../correo/para-belia';
import { CorreoParaLaRutina } from '../correo/para-la-rutina';
import { comoCorreo } from '../correo/redactar';
import { esSimulado } from '../simulado';
import type { Canal, Conversacion, Mensaje } from '../tipos';

const RESERVAS = 'reservas@valledelsolquillon.cl';
const HACE = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

const correo = (c: Partial<CorreoLeido> = {}): CorreoLeido => ({
  id: 'c1',
  hilo: 'h1',
  de: 'ana@gmail.com',
  nombre: 'Ana Pérez',
  responderA: null,
  para: [RESERVAS],
  asunto: 'Cabaña para enero',
  texto: 'Hola, quisiera una cabaña para 4 personas.',
  cabeceras: {},
  archivos: [],
  fecha: HACE(5),
  sentido: 'entra',
  ...c,
});

const CANAL = {
  id: 9,
  company_id: 1,
  tipo: 'correo',
  id_externo: RESERVAS,
  activo: true,
} as Canal;
const CHAT = {
  id: 7,
  contacto_id_externo: 'h1',
  contacto_correo: 'ana@gmail.com',
} as Conversacion;

const enProduccion = async (f: () => Promise<void>) => {
  const antes = { ...process.env };
  process.env.RAILWAY_SERVICE_NAME = 'api-rest';
  delete process.env.EMAILS_SILENCED;
  process.env.MS_CLIENT_SECRET = 'x';
  try {
    await f();
  } finally {
    process.env = antes;
  }
};

describe('qué correo entra a Comunicaciones (doc 28 §78)', () => {
  const clase = (c: Partial<CorreoLeido>) => clasificar(correo(c)).clase;

  it('entra quien pregunta por venir', () => {
    expect(clase({})).toBe('cliente');
    expect(
      clase({ asunto: 'Consulta', texto: 'Vi su publicidad. ¿Hay piscina?' }),
    ).toBe('cliente');
    expect(
      clase({ texto: 'Reservé por la plataforma y quiero otra noche' }),
    ).toBe('cliente');
  });

  it('entra quien responde un correo nuestro, aunque diga poco', () => {
    expect(
      clase({
        asunto: 'Re: Pago recibido ✓ — Valle del Sol Quillón',
        texto: 'Ok',
      }),
    ).toBe('cliente');
  });

  it('no entran la contabilidad ni la factura de un proveedor', () => {
    expect(
      clasificar(correo({ de: 'sueldos@financialaccountant.cl' })).motivo,
    ).toBe('Es de la contabilidad');
    expect(
      clasificar(
        correo({ de: 'pan@gmail.com', asunto: 'Factura electrónica N° 7433' }),
      ).motivo,
    ).toBe('La factura de un proveedor');
  });

  it('un formulario entra a nombre de la persona', () => {
    const f = { de: 'contacto@devacaschile.com' };
    expect(clase({ ...f, responderA: 'ana@gmail.com' })).toBe('cliente');
    expect(clase(f)).toBe('duda');
  });

  it.each([
    ['el portal de reservas', { de: 'noreply@booking.com' }, 'aviso'],
    ['el banco', { de: 'avisos@santander.cl' }, 'aviso'],
    ['una dirección que nadie lee', { de: 'no-reply@x.cl' }, 'aviso'],
    [
      'un «estoy de vacaciones»',
      { cabeceras: { 'auto-submitted': 'auto-replied' } },
      'aviso',
    ],
    ['uno de los nuestros', { de: 'camila@valledelsolquillon.cl' }, 'aviso'],
    [
      'un envío masivo',
      { cabeceras: { 'list-unsubscribe': '<x>' } },
      'publicidad',
    ],
    ['un currículum', { texto: 'Adjunto mi currículum' }, 'duda'],
    ['quien nos vende', { texto: 'Más reservas para su hotel' }, 'duda'],
    ['un rebote', { de: 'postmaster@x.cl' }, 'rebote'],
  ])('no entra %s', (_, c, esperada) => {
    expect(clase(c)).toBe(esperada);
  });
});

describe('lo que se muestra de un correo', () => {
  it('corta lo citado', () => {
    expect(
      soloLoNuevo(
        'Sí, confirmo.\n\nEl lun, 21 dic 2026 a las 10:00, Reservas <r@x.cl> escribió:\n> Hola',
      ),
    ).toBe('Sí, confirmo.');
  });

  it('corta la firma aunque la raya venga con espacios raros', () => {
    expect(soloLoNuevo('¿Puedo transferir?\n-- \u00a0\nRodrigo\nDocente')).toBe(
      '¿Puedo transferir?',
    );
  });

  it('lee el html con sus tildes', () => {
    expect(textoDelHtml('<p>Caba&ntilde;a</p><p>para 4</p>')).toMatch(
      /^Cabaña\n+para 4$/,
    );
  });

  it('Bela lee quién escribe y el asunto', () => {
    const [m] = conElSobre(
      [
        {
          sentido: 'entra',
          texto: 'Hola',
          enviado_en: '2026-12-01T01:30:00Z',
        } as Mensaje,
      ],
      {
        asunto: 'Cabaña',
        contacto_correo: 'ana@gmail.com',
        contacto_nombre: 'Ana Pérez',
      },
    );
    expect(m.texto).toBe(
      'De: Ana Pérez <ana@gmail.com>\nAsunto: Cabaña\nEnviado el lunes, 30 de noviembre de 2026\n\nHola',
    );
  });
});

describe('las tablas de un correo', () => {
  it('una fila corta va en una línea', () => {
    expect(
      textoDelHtml(
        '<table><tr><td><p>Hola, Ana:</p><table><tr><th>Cabaña</th><th>Total</th></tr><tr><td>Con desayuno</td><td>$364.000</td></tr></table><p>Saludos</p></td></tr></table>',
      ).replace(/\n+/g, '\n'),
    ).toBe('Hola, Ana:\nCabaña · Total\nCon desayuno · $364.000\nSaludos');
  });

  it('la que ordena la página no pega un texto con otro', () => {
    const largo = 'Escribimos para coordinar la visita del grupo '.repeat(3);
    expect(
      textoDelHtml(`<table><tr><td>${largo}</td><td>Ana</td></tr></table>`),
    ).toBe(`${largo.trim()}\nAna`);
  });
});

describe('a quién más se le contesta', () => {
  const s = new CorreoDelChat({} as never, {} as never, {} as never);
  const EVA = 'eva@empresa.cl';

  it('los de afuera en copia, sin los nuestros ni las máquinas', () => {
    expect(
      s.aQuienMas(
        correo({
          de: EVA,
          para: [RESERVAS, 'jefe@empresa.cl'],
          copia: [
            'Rrhh@Empresa.cl',
            'camila@valledelsolquillon.cl',
            'no-reply@empresa.cl',
            EVA,
          ],
        }),
        EVA,
      ),
    ).toEqual(['jefe@empresa.cl', 'rrhh@empresa.cl']);
  });

  it('quien cotiza en varios complejos no los mete en la respuesta', () => {
    expect(
      s.aQuienMas(
        correo({ para: [RESERVAS, 'ventas@otro.cl'] }),
        'ana@gmail.com',
      ),
    ).toEqual([]);
  });

  it('un formulario no lleva copia', () => {
    expect(
      s.aQuienMas(
        correo({ de: 'contacto@devacaschile.com', copia: ['x@y.cl'] }),
        'ana@gmail.com',
      ),
    ).toEqual([]);
  });

  it('en Gmail sale en el encabezado', () => {
    const mime = (copia: string[]) =>
      armarMime({
        de: 'casa@gmail.com',
        para: EVA,
        copia,
        asunto: 'Re: x',
        html: '',
        imagenes: [],
      }).toString();
    expect(mime(['a@b.cl', 'c@d.cl'])).toContain('\r\nCc: a@b.cl, c@d.cl\r\n');
    expect(mime([])).not.toContain('Cc:');
  });
});

describe('a qué carpeta va el correo de un chat cerrado', () => {
  const GMAIL = 'complejovalledelsol@gmail.com';
  const cerrado = (c: Partial<Cerrado> = {}): Cerrado => ({
    persona: 'ana@gmail.com',
    asunto: 'Consulta',
    texto: '¿Tienen cabaña para 4?',
    motivo: 'consulta',
    tipoDeCliente: null,
    reservo: false,
    ...c,
  });

  it.each([
    ['una cabaña', RESERVAS, {}, 'Cabañas atendidas'],
    ['una cabaña en Gmail', GMAIL, {}, '1. Cabañas/Consultas'],
    [
      'la que reservó',
      GMAIL,
      { reservo: true },
      '1. Cabañas/Reservas confirmadas',
    ],
    [
      'una empresa',
      GMAIL,
      { persona: 'eva@empresa.cl', texto: 'Paseo para 40' },
      '2. Eventos/Empresas y paseos',
    ],
    [
      'un matrimonio',
      'recepcion@valledelsolquillon.cl',
      { asunto: 'Matrimonio en marzo' },
      'Matrimonios',
    ],
    // En reservas@ las empresas se quedan a la vista.
    ['una empresa en reservas@', RESERVAS, { persona: 'e@empresa.cl' }, null],
    ['lo que no se entiende', GMAIL, { texto: 'Hola' }, null],
  ])('%s', (_, buzon, c, carpeta) => {
    expect(carpetaDe(buzon, cerrado(c))).toBe(carpeta);
  });

  const outlook = (o: {
    bandera?: string;
    suyos?: string;
    escribe?: boolean;
  }) => {
    const pedidos: { metodo: string; url: string; cuerpo?: string }[] = [];
    const pedir = jest.fn((url: string, init: RequestInit) => {
      const u = decodeURIComponent(url);
      pedidos.push({
        metodo: init.method ?? 'GET',
        url: u,
        cuerpo: init.body as string | undefined,
      });
      const r = u.includes('login.microsoftonline')
        ? { access_token: 't', expires_in: 3600 }
        : u.includes('mailFolders/inbox?')
          ? { id: 'bandeja' }
          : u.includes('mailFolders/clientes/childFolders')
            ? { value: [{ id: 'ccu', displayName: 'CCU' }] }
            : u.includes('childFolders')
              ? {
                  value: [
                    { id: 'cab', displayName: 'Cabañas' },
                    {
                      id: 'clientes',
                      displayName: 'Clientes',
                      childFolderCount: 1,
                    },
                  ],
                }
              : u.includes('conversationId')
                ? {
                    value: [
                      {
                        id: 'm1',
                        parentFolderId: 'bandeja',
                        flag: { flagStatus: o.bandera ?? 'notFlagged' },
                      },
                      { id: 'm2', parentFolderId: 'enviados' },
                    ],
                  }
                : u.includes('from/emailAddress')
                  ? { value: [{ id: 'x', parentFolderId: o.suyos ?? 'z' }] }
                  : {};
      return Promise.resolve(new Response(JSON.stringify(r)));
    });
    const buzon = new BuzonDeOutlook(
      'contacto@valledelsolquillon.cl',
      o.escribe ?? true,
      pedir as never,
    );
    return {
      buzon,
      movidos: () => pedidos.filter((p) => /\/move$/.test(p.url)),
    };
  };
  beforeAll(() => (process.env.MS_CLIENT_SECRET = 'x'));
  afterAll(() => delete process.env.MS_CLIENT_SECRET);

  it('Outlook mueve solo lo que sigue en la bandeja', async () => {
    const { buzon, movidos } = outlook({});
    expect(await buzon.guardar('h1', 'ana@gmail.com', 'Cabañas')).toBe(
      'Cabañas',
    );
    expect(movidos()).toHaveLength(1);
    expect(movidos()[0].url).toContain('/messages/m1/move');
    expect(movidos()[0].cuerpo).toBe('{"destinationId":"cab"}');
  });

  it('manda la carpeta donde ya están los de esa persona', async () => {
    const { buzon } = outlook({ suyos: 'ccu' });
    expect(await buzon.guardar('h1', 'e@ccu.cl', 'Clientes atendidos')).toBe(
      'Clientes/CCU',
    );
  });

  it('con bandera, sin carpeta o en el laboratorio no mueve nada', async () => {
    const roja = outlook({ bandera: 'flagged' });
    expect(await roja.buzon.guardar('h1', 'a@b.cl', 'Cabañas')).toBeNull();
    const sin = outlook({});
    expect(await sin.buzon.guardar('h1', 'a@b.cl', 'No existe')).toBeNull();
    const lab = outlook({ escribe: false });
    expect(await lab.buzon.guardar('h1', 'a@b.cl', 'Cabañas')).toBe('Cabañas');
    for (const x of [roja, sin, lab]) expect(x.movidos()).toHaveLength(0);
  });
});

describe('lo que sabe la rutina de correo', () => {
  it('qué hilos no tocar y los dudosos, sin los del buzón de Camila', async () => {
    const canal = (c: Partial<Canal>) => ({ ...CANAL, ...c });
    const s = new CorreoParaLaRutina(
      {
        hilosDe: (c: Canal) => Promise.resolve([`hilo-${String(c.id)}`]),
        loQueNoEntro: (c: Canal) =>
          Promise.resolve([
            { id: 1, clase: 'duda', de: `duda-${String(c.id)}` },
            { id: 2, clase: 'aviso', de: 'banco' },
          ]),
      } as never,
      {
        canales: () =>
          Promise.resolve([
            canal({ id: 1, solo_para: null }),
            canal({ id: 2, solo_para: ['felipe'] }),
            canal({ id: 3, solo_para: ['camila'], personal: true }),
            canal({ id: 4, tipo: 'whatsapp', solo_para: null }),
          ]),
      } as never,
    );
    const { atendidos, dudosos } = await s.hoy(1);
    // El 2 está a prueba: solo lo ve quien lo conectó.
    expect(atendidos.flatMap((a) => a.hilos)).toEqual(['hilo-1', 'hilo-3']);
    expect(dudosos.map((d) => d.de)).toEqual(['duda-1', 'duda-2']);
  });
});

describe('cómo sale un correo', () => {
  it('párrafos, enlaces y tildes, sin dejar pasar html', () => {
    expect(comoCorreo('Hola, Ana:\n\nMira https://x.cl/a?b=1.\n<b>ñ</b>')).toBe(
      '<p>Hola, Ana:</p><p>Mira <a href="https://x.cl/a?b=1">https://x.cl/a?b=1</a>.<br>&lt;b&gt;&#241;&lt;/b&gt;</p>',
    );
  });

  it('Gmail: va en el hilo, con la firma y el PDF', () => {
    const mime = armarMime({
      de: 'Valle del Sol Quillón <complejovalledelsol@gmail.com>',
      para: 'ana@gmail.com',
      asunto: 'Re: Cabaña',
      enRespuestaA: '<m2@x>',
      referencias: '<m1@x>',
      html: '<p>Hola</p>',
      imagenes: [
        {
          name: 'logo.png',
          contentType: 'image/png',
          contentBytes: 'AAAA',
          contentId: 'logo',
        },
      ],
      pdf: { nombre: 'Cotización.pdf', contenido: Buffer.from('pdf') },
    }).toString();
    expect(mime).toContain('In-Reply-To: <m2@x>');
    expect(mime).toContain('References: <m1@x> <m2@x>');
    expect(mime).toContain('Content-ID: <logo>');
    expect(mime).toContain('application/pdf');
    expect(mime).toContain(Buffer.from('<p>Hola</p>').toString('base64'));
  });

  it('un salto de línea en el asunto no agrega encabezados', () => {
    expect(encabezado('Hola\r\nBcc: otro@x.cl')).toBe('Hola Bcc: otro@x.cl');
  });

  it('una página web adjunta no se abre como página', () => {
    expect(mimeDe('comprobante.pdf')).toBe('application/pdf');
    expect(mimeDe('factura.html')).toBe('application/octet-stream');
  });
});

describe('los buzones', () => {
  const g = (id: string, from: string): DeGmail => ({
    id,
    threadId: 'h1',
    internalDate: '1766700000000',
    payload: {
      mimeType: 'multipart/mixed',
      headers: [
        { name: 'From', value: from },
        { name: 'Subject', value: 'Cabaña' },
      ],
      parts: [
        {
          partId: '0',
          mimeType: 'text/plain',
          body: { data: Buffer.from('Hola').toString('base64url') },
        },
        {
          partId: '1',
          mimeType: 'application/pdf',
          filename: 'pago.pdf',
          body: { attachmentId: 'cambia' },
        },
        {
          partId: '2',
          mimeType: 'image/png',
          filename: 'logo.png',
          headers: [{ name: 'Content-ID', value: '<l>' }],
          body: { attachmentId: 'x' },
        },
      ],
    },
  });

  it('lee uno de Gmail, sin el logo de la firma', () => {
    const c = aCorreo(g('a', '"Ana Pérez" <Ana@Gmail.com>'), 'casa@gmail.com');
    expect(c).toMatchObject({
      de: 'ana@gmail.com',
      nombre: 'Ana Pérez',
      texto: 'Hola',
      sentido: 'entra',
      archivos: [{ id: '1', nombre: 'pago.pdf' }],
    });
    expect(aCorreo(g('b', 'casa@gmail.com'), 'casa@gmail.com').sentido).toBe(
      'sale',
    );
  });

  it('de Gmail vale lo que se ve, no el aviso del texto plano', () => {
    const parte = (mimeType: string, t: string) => ({
      mimeType,
      body: { data: Buffer.from(t).toString('base64url') },
    });
    const m = g('a', 'casa@gmail.com');
    m.payload!.parts = [
      parte('text/plain', 'Este correo se lee en formato HTML.'),
      parte('text/html', '<p>Hola, Clayton: sí hay.</p>'),
    ];
    expect(aCorreo(m, 'casa@gmail.com').texto).toBe('Hola, Clayton: sí hay.');
  });

  it('en el laboratorio ninguno de los dos escribe', async () => {
    const pedir = jest.fn();
    const r = {
      sobre: correo(),
      para: 'ana@gmail.com',
      copia: [],
      html: '<p>x</p>',
    };
    await expect(
      new BuzonDeOutlook(RESERVAS, false, pedir).responder(r),
    ).rejects.toThrow('solo se lee');
    await expect(
      new BuzonDeGmail(
        'casa@gmail.com',
        { id: 'a', secreto: 'b', refresco: 'c' },
        false,
        pedir,
      ).responder(r),
    ).rejects.toThrow('solo se lee');
    expect(pedir).not.toHaveBeenCalled();
  });
});

describe('contestar desde el chat', () => {
  const armar = (
    hilo: CorreoLeido[],
    guardados: string[],
    vistos: string[],
  ) => {
    const responder = jest.fn().mockResolvedValue('nuevo');
    const s = new CorreoDelChat(
      {
        guardados: () => Promise.resolve(new Set(guardados)),
        yaRevisados: () => Promise.resolve(new Set(vistos)),
      } as never,
      {} as never,
      {} as never,
    );
    jest.spyOn(s, 'buzon').mockReturnValue({
      hilo: () => Promise.resolve(hilo),
      responder,
    } as unknown as Buzon);
    return { s, responder };
  };

  it('en el laboratorio no toca el buzón', async () => {
    const { s, responder } = armar([correo()], ['c1'], []);
    expect(esSimulado(CANAL)).toBe(true);
    expect(await s.responder(CANAL, CHAT, 'Hola')).toMatch(/^ensayo-/);
    expect(responder).not.toHaveBeenCalled();
  });

  it('en producción responde sobre el último del hilo', () =>
    enProduccion(async () => {
      const ultimo = correo({ id: 'c2' });
      const { s, responder } = armar([correo(), ultimo], ['c1', 'c2'], []);
      expect(await s.responder(CANAL, CHAT, 'Hola')).toBe('nuevo');
      expect(responder).toHaveBeenCalledWith(
        expect.objectContaining({ sobre: ultimo, para: 'ana@gmail.com' }),
      );
    }));

  it('si llegó otro que el chat no muestra, no manda', () =>
    enProduccion(async () => {
      const { s, responder } = armar(
        [correo(), correo({ id: 'c2' })],
        ['c1'],
        [],
      );
      await expect(s.responder(CANAL, CHAT, 'Hola')).rejects.toThrow(
        'más nuevo',
      );
      expect(responder).not.toHaveBeenCalled();
    }));

  it('no lo frenan un rebote ya visto ni un correo entre nosotros', () =>
    enProduccion(async () => {
      const interno = correo({
        id: 'c3',
        sentido: 'sale',
        para: ['camila@valledelsolquillon.cl'],
      });
      const { s, responder } = armar(
        [correo(), correo({ id: 'c2' }), interno],
        ['c1'],
        ['c2'],
      );
      await s.responder(CANAL, CHAT, 'Hola');
      expect(responder).toHaveBeenCalledWith(
        expect.objectContaining({
          sobre: expect.objectContaining({ id: 'c1' }),
        }),
      );
    }));

  it('solo los buzones de la lista, y solo de Valle del Sol', () => {
    const s = new CorreoDelChat({} as never, {} as never, {} as never);
    for (const c of [
      { company_id: 2, id_externo: RESERVAS },
      { company_id: 1, id_externo: 'felipe@valledelsolquillon.cl' },
    ])
      expect(() => s.buzon(c)).toThrow('no se atiende');
  });
});

describe('conectar un buzón', () => {
  const CAMILA = 'camila@valledelsolquillon.cl';
  const felipe = { id: 'felipe', company_id: 1, full_name: 'Felipe' } as never;
  const armar = (dueno: { id: string; nombre: string } | null, ya?: object) => {
    const chats = {
      canalDe: jest.fn().mockResolvedValue(ya ?? null),
      canales: jest.fn().mockResolvedValue([]),
      guardarCanal: jest.fn(),
      cambiarCanal: jest.fn(),
    };
    const s = new CorreoService(
      { quienEntraCon: jest.fn().mockResolvedValue(dueno) } as never,
      chats as never,
      { conLlave: () => true } as never,
      { canales: jest.fn().mockResolvedValue([]) } as never,
    );
    return { s, chats };
  };

  it('uno de la casa parte solo para quien lo conecta', async () => {
    const { s, chats } = armar(null);
    await s.conectar(felipe, RESERVAS);
    expect(chats.guardarCanal).toHaveBeenCalledWith(
      expect.objectContaining({ solo_para: ['felipe'], personal: false }),
    );
  });

  it('el de Camila queda para ella, aunque lo conecte otro', async () => {
    const { s, chats } = armar({ id: 'camila', nombre: 'Camila' });
    await s.conectar(felipe, CAMILA);
    expect(chats.guardarCanal).toHaveBeenCalledWith(
      expect.objectContaining({ solo_para: ['camila'], personal: true }),
    );
    expect(
      (await s.buzones(felipe)).find((b) => b.direccion === CAMILA),
    ).toMatchObject({ personal: true, solo_lo_ve: 'Camila' });
  });

  it('sin quien entre con ese correo, no se conecta', async () => {
    const { s, chats } = armar(null);
    await expect(s.conectar(felipe, CAMILA)).rejects.toThrow('Nadie entra');
    expect(chats.guardarCanal).not.toHaveBeenCalled();
  });

  it('solo se desconecta uno de la propia empresa', async () => {
    const propio = armar(null, { id: 5, company_id: 1 });
    await propio.s.desconectar(felipe, CAMILA);
    expect(propio.chats.cambiarCanal).toHaveBeenCalledWith(5, 1, {
      activo: false,
    });
    const ajeno = armar(null, { id: 5, company_id: 2 });
    await expect(ajeno.s.desconectar(felipe, CAMILA)).rejects.toThrow(
      'no está conectado',
    );
  });
});

describe('el lector', () => {
  const armar = (
    nuevos: CorreoLeido[],
    o: {
      chat?: number;
      hilo?: CorreoLeido[];
      vistos?: string[];
      cerrados?: Partial<Conversacion>[];
      cerradoHace?: number;
    } = {},
  ) => {
    const repo = {
      porGuardar: jest.fn().mockResolvedValue(o.cerrados ?? []),
      guardadoEn: jest.fn(),
      yaRevisados: jest.fn().mockResolvedValue(new Set(o.vistos)),
      chatDelHilo: jest.fn().mockResolvedValue(o.chat ?? null),
      revisado: jest.fn(),
      leidoHasta: jest.fn(),
      ponerSobre: jest.fn(),
      anotarError: jest.fn(),
    };
    const chats = {
      recibir: jest.fn().mockResolvedValue({ conversacion_id: 7, nuevo: true }),
      anotar: jest.fn(),
      cambiar: jest.fn(),
      cliente: jest.fn(),
      mensajes: jest.fn().mockResolvedValue([]),
      ultimoCierre: jest.fn().mockResolvedValue({
        motivo: 'consulta',
        created_at: HACE(o.cerradoHace ?? 10),
      }),
    };
    const guardar = jest.fn().mockResolvedValue('Cabañas atendidas');
    const sola = { alLlegar: jest.fn() };
    const lector = new LectorDeCorreo(
      repo as never,
      chats as never,
      {
        buzon: () => ({
          direccion: RESERVAS,
          nuevos: () => Promise.resolve(nuevos),
          hilo: () => Promise.resolve(o.hilo ?? nuevos),
          guardar,
        }),
        aQuienMas: () => [],
      } as never,
      sola as never,
      { setContext: jest.fn(), warn: jest.fn() } as never,
    );
    const leer = (canal: Partial<Canal> = {}, conectados?: string[]) =>
      lector.leer({ ...CANAL, ...canal, leido_hasta: null }, conectados);
    return { repo, chats, sola, leer, lector, guardar };
  };

  it('el reloj propio parte solo en el motor del laboratorio', () => {
    const reloj = jest
      .spyOn(global, 'setInterval')
      .mockReturnValue({ unref: jest.fn() } as never);
    const antes = process.env;
    const con = (nodo: string, servicio?: string) => {
      reloj.mockClear();
      process.env = {
        ...antes,
        NODE_ENV: nodo,
        RAILWAY_SERVICE_NAME: servicio,
      };
      armar([]).lector.onModuleInit();
      return reloj.mock.calls.length;
    };
    expect(con('staging', 'api-rest-pruebas')).toBe(1);
    expect(con('production', 'api-rest')).toBe(0);
    expect(con('development')).toBe(0);
    process.env = antes;
    reloj.mockRestore();
  });

  it('al cerrar el chat, su correo pasa a su carpeta', async () => {
    const cerrado = {
      id: 7,
      contacto_id_externo: 'h1',
      contacto_correo: 'ana@gmail.com',
      asunto: 'Cabaña para enero',
    };
    const a = armar([], { cerrados: [cerrado] });
    await a.leer();
    expect(a.guardar).toHaveBeenCalledWith(
      'h1',
      'ana@gmail.com',
      'Cabañas atendidas',
    );
    expect(a.repo.guardadoEn).toHaveBeenCalledWith(
      expect.anything(),
      7,
      'Cabañas atendidas',
    );
    // Recién cerrado: se alcanza a deshacer.
    const recien = armar([], { cerrados: [cerrado], cerradoHace: 1 });
    await recien.leer();
    expect(recien.guardar).not.toHaveBeenCalled();
    // Si el buzón falla, se intenta de nuevo; al otro día se deja donde está.
    const falla = armar([], { cerrados: [cerrado] });
    falla.guardar.mockRejectedValue(new Error('x'));
    await falla.leer();
    expect(falla.repo.guardadoEn).not.toHaveBeenCalled();
    const vieja = armar([], { cerrados: [cerrado], cerradoHace: 60 * 25 });
    vieja.guardar.mockRejectedValue(new Error('x'));
    await vieja.leer();
    expect(vieja.repo.guardadoEn).toHaveBeenCalledWith(
      expect.anything(),
      7,
      '',
    );
  });

  it('el que llegó a dos buzones entra solo por el primero', async () => {
    const CAMILA = 'camila@valledelsolquillon.cl';
    const c = correo({ para: [CAMILA], copia: [RESERVAS] });
    const suyo = armar([c]);
    await suyo.leer({ id_externo: CAMILA }, [RESERVAS, CAMILA]);
    expect(suyo.chats.recibir).not.toHaveBeenCalled();
    expect(suyo.repo.revisado).toHaveBeenCalledWith(expect.anything(), c, {
      clase: 'aviso',
      motivo: `Entró por ${RESERVAS}`,
    });
    // El primero lo recibe; y si el otro no está conectado, o el chat ya
    // venía por aquí, no se pierde.
    for (const [o, canal, conectados] of [
      [{}, {}, [RESERVAS, CAMILA]],
      [{}, { id_externo: CAMILA }, [CAMILA]],
      [{ chat: 7 }, { id_externo: CAMILA }, [RESERVAS, CAMILA]],
    ] as const) {
      const a = armar([c], o);
      await a.leer(canal, [...conectados]);
      expect(a.chats.recibir).toHaveBeenCalledTimes(1);
    }
  });

  it('el de un formulario se llama como puso en él', async () => {
    const { repo, leer } = armar([
      correo({
        de: 'contacto@devacaschile.com',
        responderA: 'clayton@gmail.com',
        texto: 'Consulta:\nNombre: Clayton Parada\nLlegada: 25/12/2026',
      }),
    ]);
    await leer();
    expect(repo.ponerSobre).toHaveBeenCalledWith(
      expect.anything(),
      7,
      expect.objectContaining({
        contacto_nombre: 'Clayton Parada',
        contacto_correo: 'clayton@gmail.com',
      }),
    );
  });

  it('un cliente nuevo entra con su asunto, y lo atiende Bela', async () => {
    const { repo, chats, sola, leer } = armar([
      correo({ asunto: 'RE: Cabaña para enero' }),
    ]);
    await leer();
    expect(chats.recibir).toHaveBeenCalledTimes(1);
    expect(repo.ponerSobre).toHaveBeenCalledWith(expect.anything(), 7, {
      asunto: 'Cabaña para enero',
      contacto_correo: 'ana@gmail.com',
      contacto_nombre: 'Ana Pérez',
      copia: [],
      carpeta: null,
    });
    expect(sola.alLlegar).toHaveBeenCalledWith(1, 7);
    expect(repo.leidoHasta).toHaveBeenCalled();
  });

  it('un hilo que venía de antes entra entero, sin lo de entre nosotros', async () => {
    const c = correo({ id: 'c4', fecha: HACE(5) });
    const { chats, leer } = armar([c], {
      hilo: [
        correo({ id: 'c1', fecha: HACE(90) }),
        correo({
          id: 'c2',
          fecha: HACE(80),
          sentido: 'sale',
          para: ['camila@valledelsolquillon.cl'],
        }),
        correo({
          id: 'c3',
          fecha: HACE(70),
          sentido: 'sale',
          para: ['ana@gmail.com'],
        }),
        c,
      ],
    });
    await leer();
    expect(
      chats.recibir.mock.calls.map(([, m]) => (m as { id: string }).id),
    ).toEqual(['c1', 'c3', 'c4']);
  });

  it('lo que no es de un cliente se anota y no entra', async () => {
    const { repo, chats, leer } = armar([correo({ de: 'no-reply@x.cl' })]);
    await leer();
    expect(chats.recibir).not.toHaveBeenCalled();
    expect(repo.revisado).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({ clase: 'aviso' }),
    );
  });

  it('una duda entra si ya le habíamos contestado', async () => {
    const c = correo({ asunto: '', texto: 'Ok, gracias' });
    const solo = armar([c]);
    await solo.leer();
    expect(solo.chats.recibir).not.toHaveBeenCalled();
    const { chats, leer } = armar([c], {
      hilo: [
        correo({
          id: 'n',
          sentido: 'sale',
          para: ['ana@gmail.com'],
          fecha: HACE(60),
        }),
        c,
      ],
    });
    await leer();
    expect(chats.recibir).toHaveBeenCalledTimes(2);
  });

  it('lo que contestó el equipo desde su correo aparece en el chat', async () => {
    const sale = correo({ sentido: 'sale', para: ['ana@gmail.com'] });
    const { chats, sola, leer } = armar([sale], { chat: 7 });
    await leer();
    expect(chats.recibir).toHaveBeenCalledTimes(1);
    expect(sola.alLlegar).not.toHaveBeenCalled();
    const sinChat = armar([sale]);
    await sinChat.leer();
    expect(sinChat.chats.recibir).not.toHaveBeenCalled();
  });

  it('un rebote avisa en el chat y lo toma una persona', async () => {
    const { chats, leer } = armar([correo({ de: 'postmaster@x.cl' })], {
      chat: 7,
    });
    await leer();
    expect(chats.recibir).not.toHaveBeenCalled();
    expect(chats.anotar).toHaveBeenCalled();
    expect(chats.cambiar).toHaveBeenCalledWith(
      7,
      1,
      expect.objectContaining({ estado: 'persona' }),
    );
  });

  it('lo ya visto no se repite, y uno viejo no lo contesta Bela sola', async () => {
    const visto = armar([correo()], { vistos: ['c1'] });
    await visto.leer();
    expect(visto.chats.recibir).not.toHaveBeenCalled();
    const viejo = armar([correo({ fecha: HACE(60 * 30) })]);
    await viejo.leer();
    expect(viejo.chats.recibir).toHaveBeenCalled();
    expect(viejo.sola.alLlegar).not.toHaveBeenCalled();
  });
});
