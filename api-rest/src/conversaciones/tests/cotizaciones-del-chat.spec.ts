import type { User } from 'src/users/entities/user.entity';
import { mockPinoLogger } from '../../testing/mocks';
import type { Mensaje } from '../conversaciones.repository';
import { CotizacionesDelChatService } from '../cotizaciones/cotizaciones-del-chat.service';
import { eventoDe, soloEnsaya } from '../cotizaciones/datos-del-evento';
import { MetaClient } from '../meta/meta.client';
import { AtiendeSolaService } from '../sola/atiende-sola.service';

/**
 * LA COTIZACIÓN DESDE EL CHAT (doc 28 §32). Lo que no puede fallar: mandar
 * sola una que tenía que mirar una persona, mandarla dos veces, o meterla en
 * la ficha de otro cliente.
 */
const PUEDE = {
  tiposDeEvento: ['Almuerzo o Cena', 'Matrimonios'],
  tiposDeCliente: ['Particulares', 'Club Adulto Mayor'],
  minimo: 10,
};
const dijo = (texto: string) =>
  [{ sentido: 'entra', estado: 'recibido', texto }] as Mensaje[];
const CHARLA = dijo('Soy Ana Prueba, ana@ejemplo.cl, fono 9 1111 2222.');
const PEDIDO = {
  tipo_de_evento: 'Almuerzo o Cena',
  tipo_de_cliente: 'Particulares',
  fecha: '2099-01-18',
  adultos: 20,
  ninos: 5,
  alojan: false,
  pedido: 'Almuerzo y once',
  nombre: 'Ana Prueba',
  correo: 'ana@ejemplo.cl',
};

describe('los datos que junta Bela', () => {
  const revisar = (o: object = {}, telefono: string | null = null) =>
    eventoDe({ ...PEDIDO, ...o }, CHARLA, PUEDE, '2099-01-10', telefono);

  it('completos, quedan listos', () => {
    expect(revisar()).toMatchObject({
      adultos: 20,
      ninos: 5,
      fecha_termino: null,
      telefono: '+56911112222',
      correo: 'ana@ejemplo.cl',
    });
  });

  it.each([
    [{ adultos: 7, ninos: 2 }, 'menos de 10'],
    [{ fecha: '2099-01-10' }, 'fecha'],
    [{ fecha: '2099-02-30' }, 'fecha'],
    [{ tipo_de_cliente: 'Empresas' }, 'institución'],
    [{ tipo_de_evento: 'Fiesta' }, 'tipo de evento'],
    [{ nombre: 'Pedro Otro' }, 'nombre'],
    [{ correo: 'otra@ejemplo.cl' }, 'correo'],
  ])('%j: pide lo que falta', (o, dice) => {
    const r = revisar(o);
    expect('problema' in r && r.problema).toContain(dice);
  });

  const con = (texto: string, o: object, telefono: string | null = null) =>
    eventoDe({ ...PEDIDO, ...o }, dijo(texto), PUEDE, '2099-01-10', telefono);

  it('sin teléfono ni correo, los pide', () => {
    expect(con('Soy Ana Prueba', { correo: '' })).toEqual({
      problema: 'Falta un teléfono o un correo: pídeselo.',
    });
  });

  it('por WhatsApp no hay que pedir el teléfono', () => {
    expect(con('Soy Ana Prueba', { correo: '' }, '+56911112222')).toMatchObject(
      { telefono: '+56911112222', correo: null },
    );
  });

  it('toma lo que escribió aunque la IA no lo copie; entre dos, no elige', () => {
    expect(
      con('Ana Prueba ana@ejemplo.cl +56 9 1111-2222', { correo: '' }),
    ).toMatchObject({ telefono: '+56911112222', correo: 'ana@ejemplo.cl' });
    expect(
      con('Ana Prueba ana@ejemplo.cl, 911112222 o 933334444', {}),
    ).toMatchObject({ telefono: null });
  });
});

const COTIZACION = {
  id: 'q1',
  company_id: 1,
  quotation_number: 900,
  quotation_status: 'solicitada',
  request_type: 'cotizacion',
  total_amount: 500000,
  event_date: '2099-01-18T00:00:00Z',
  people_count: 25,
  items: {
    variable_services: [
      { items: [{ nombre: 'Almuerzo', precio: 20000, quantity: 1 }] },
    ],
    fixed_services: [],
  },
};
const CHAT = { id: 7, canal_id: 1, client_id: null, estado: 'nueva' } as never;
const YO = { id: null, company_id: 1, full_name: 'Bela' };

const armar = (
  o: {
    guardada?: object;
    q?: object;
    total?: number;
    dudas?: string[];
    parecidos?: object[];
    graves?: string[];
    lugar?: { hay: string; notas: string[] };
    alGenerar?: Error;
    dichos?: number[];
    noSale?: string;
    rival?: boolean;
  } = {},
) => {
  let c: Record<string, unknown> = {
    id: 4,
    estado: 'preparada',
    tipo_evento: 'Almuerzo o Cena',
    fecha: '2099-01-18',
    fecha_termino: null,
    adultos: 20,
    ninos: 5,
    alojan: false,
    pedido: 'Almuerzo y once',
    tipo_cliente: 'Particulares',
    nombre: 'Ana Prueba',
    telefono: null,
    correo: 'ana@ejemplo.cl',
    cotizacion_id: null,
    por_revisar: [],
    resuelta_por: null,
    cotizacion: null,
    ...o.guardada,
  };
  const q = { ...COTIZACION, ...o.q };
  const repo = {
    delChat: jest.fn(() => Promise.resolve({ ...c })),
    pasar: jest.fn(
      (_e: number, _c: number, _i: number, desde: string, cambios: object) => {
        if (o.rival || c.estado !== desde) return Promise.resolve(false);
        c = { ...c, ...cambios };
        if (c.cotizacion_id) c.cotizacion = q;
        return Promise.resolve(true);
      },
    ),
  };
  const chats = {
    cambiar: jest.fn(),
    cliente: jest.fn().mockResolvedValue(null),
  };
  const salida = { salir: jest.fn().mockResolvedValue(o.noSale ?? null) };
  const clientes = {
    coincidencias: jest.fn().mockResolvedValue(o.parecidos ?? []),
    create: jest.fn().mockResolvedValue({ id: 'nuevo' }),
  };
  const cotizaciones = { create: jest.fn().mockResolvedValue({ id: 'q1' }) };
  const armador = {
    generar: jest.fn(() =>
      o.alGenerar
        ? Promise.reject(o.alGenerar)
        : Promise.resolve({
            total_amount: o.total ?? 500000,
            por_revisar: o.dudas ?? [],
          }),
    ),
  };
  const envio = {
    generarPdf: jest.fn().mockResolvedValue(Buffer.from('pdf')),
    marcarEnviada: jest.fn(),
  };
  const bitacora = {
    create: jest.fn().mockResolvedValue({}),
    crearComoBelia: jest.fn().mockResolvedValue({}),
  };
  const servicio = new CotizacionesDelChatService(
    repo as never,
    chats as never,
    salida as never,
    {
      deEmpresa: () => Promise.resolve({ derechos: ['cotizar_con_ia'] }),
    } as never,
    clientes as never,
    {
      particulares: () => Promise.resolve(new Set(['particulares'])),
      trabaja: () => Promise.resolve(true),
    } as never,
    {
      findOne: () =>
        Promise.resolve({
          data: { high_value_threshold: 3000000, name: 'Casa' },
        }),
    } as never,
    cotizaciones as never,
    { findOne: () => Promise.resolve({ data: q }) } as never,
    armador as never,
    {
      revisar: () => Promise.resolve({ graves: o.graves ?? [], avisos: [] }),
    } as never,
    {
      ver: () =>
        Promise.resolve({ hay: 'si', notas: [], otras_fechas: [], ...o.lugar }),
    } as never,
    envio as never,
    bitacora as never,
    { valoresDichos: () => Promise.resolve(o.dichos ?? []) } as never,
    mockPinoLogger() as never,
  );
  return {
    servicio,
    repo,
    chats,
    salida,
    clientes,
    cotizaciones,
    envio,
    bitacora,
    ahora: () => c,
  };
};

const WHATSAPP = { tipo: 'whatsapp' } as const;

describe('en un ensayo', () => {
  it('no crea ni el cliente ni la cotización', async () => {
    const x = armar();
    await expect(
      x.servicio.crear(YO, { tipo: 'prueba' }, CHAT, 4),
    ).rejects.toThrow('ensayo');
    expect(x.clientes.create).not.toHaveBeenCalled();
    expect(x.cotizaciones.create).not.toHaveBeenCalled();
  });

  it('solo el laboratorio la crea; producción nunca', () => {
    const prueba = { tipo: 'prueba' };
    expect(soloEnsaya(prueba, { EMAILS_SILENCED: '1' })).toBe(false);
    expect(soloEnsaya(prueba, {})).toBe(true);
    expect(
      soloEnsaya(prueba, {
        RAILWAY_SERVICE_NAME: 'api-rest',
        EMAILS_SILENCED: '1',
      }),
    ).toBe(true);
    expect(soloEnsaya(WHATSAPP, {})).toBe(false);
  });
});

describe('crearla', () => {
  it('sin nada raro queda lista para salir sola', async () => {
    const x = armar();
    const r = await x.servicio.crear(YO, WHATSAPP, CHAT, 4);
    expect(r).toMatchObject({ estado: 'lista', por_revisar: [] });
    expect(x.cotizaciones.create).toHaveBeenCalledWith(
      expect.objectContaining({
        client_id: 'nuevo',
        people_count: 25,
        children_count: 5,
        request_type: 'requerimiento',
        observations: '',
      }),
      1,
      undefined,
      expect.anything(),
    );
  });

  it('con el mismo valor que se le dijo, sale; y quien la arma lo sabe', async () => {
    const x = armar({ dichos: [20000] });
    const r = await x.servicio.crear(YO, WHATSAPP, CHAT, 4);
    expect(r.por_revisar).toEqual([]);
    expect(JSON.stringify(x.cotizaciones.create.mock.calls)).toContain(
      'por persona: $20.000',
    );
  });

  it.each([
    ['grande', { total: 3000001 }, '3.000.000'],
    [
      'mismo día que otro evento',
      { lugar: { hay: 'revisar', notas: ['Esos días ya está Joker.'] } },
      'Joker',
    ],
    ['otro valor que el que se le dijo', { dichos: [34300] }, '$34.300'],
    ['descuento', { q: { discount_percentage: 15 } }, 'descuento'],
    ['grave', { graves: ['Falta el almuerzo.'] }, 'Falta el almuerzo'],
    ['no tenemos algo', { dudas: ['No va: karaoke'] }, 'karaoke'],
    [
      'encima',
      { guardada: { fecha: new Date().toISOString().slice(0, 10) } },
      '3 días',
    ],
  ])('%s: la tiene que mirar una persona', async (_n, o, dice) => {
    const r = await armar(o).servicio.crear(YO, WHATSAPP, CHAT, 4);
    expect(r.por_revisar.join(' ')).toContain(dice);
  });

  it('el correo de otro cliente no la mete en su ficha', async () => {
    const x = armar({
      parecidos: [
        {
          cliente_id: 'ajeno',
          nombre: 'Pedro Otro',
          tipo: 'Particulares',
          motivos: ['correo'],
        },
      ],
    });
    const r = await x.servicio.crear(YO, WHATSAPP, CHAT, 4);
    expect(x.clientes.create).toHaveBeenCalled();
    expect(r.por_revisar.join()).toContain('Pedro Otro');
  });

  it('el mismo dominio de correo solo importa si es de una institución', async () => {
    const parecido = (tipo: string) => ({
      parecidos: [
        { cliente_id: 'x', nombre: 'Otro', tipo, motivos: ['dominio'] },
      ],
    });
    const particular = await armar(parecido('Particulares')).servicio.crear(
      YO,
      WHATSAPP,
      CHAT,
      4,
    );
    expect(particular.por_revisar).toEqual([]);
    const empresa = await armar(parecido('Empresas')).servicio.crear(
      YO,
      WHATSAPP,
      CHAT,
      4,
    );
    expect(empresa.por_revisar.join()).toContain('Otro');
  });

  it('un club es el cliente, y la persona su contacto', async () => {
    const x = armar({ guardada: { grupo: 'Club Los Aromos' } });
    await x.servicio.crear(YO, WHATSAPP, CHAT, 4);
    expect(x.clientes.create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Club Los Aromos',
        contact_person: 'Ana Prueba',
      }),
      1,
    );
  });

  it('mismo correo y nombre: usa su ficha, y si es de empresa lo avisa', async () => {
    const x = armar({
      parecidos: [
        {
          cliente_id: 'suyo',
          nombre: 'Ana Prueba',
          tipo: 'Empresas',
          motivos: ['correo', 'nombre'],
        },
      ],
    });
    const r = await x.servicio.crear(YO, WHATSAPP, CHAT, 4);
    expect(x.clientes.create).not.toHaveBeenCalled();
    expect(x.chats.cambiar).toHaveBeenCalledWith(7, 1, { client_id: 'suyo' });
    expect(r.por_revisar.join()).toContain('empresa');
  });

  it('si la IA no la arma, queda el requerimiento para una persona', async () => {
    const x = armar({ alGenerar: new Error('sin cupo') });
    const r = await x.servicio.crear(YO, WHATSAPP, CHAT, 4);
    expect(r).toMatchObject({ estado: 'lista', cotizacion_id: 'q1' });
    expect(r.por_revisar.join()).toContain('sin cupo');
  });

  it('dos a la vez crean una sola', async () => {
    const x = armar({ rival: true });
    await expect(x.servicio.crear(YO, WHATSAPP, CHAT, 4)).rejects.toThrow(
      'otra persona',
    );
    expect(x.cotizaciones.create).not.toHaveBeenCalled();
  });
});

describe('mandarla', () => {
  const LISTA = {
    estado: 'lista',
    cotizacion_id: 'q1',
    cotizacion: COTIZACION,
  };
  const canal = (tipo: string) =>
    ({ id: 1, company_id: 1, tipo, activo: true }) as never;

  it('sale el PDF con su total y queda enviada', async () => {
    const x = armar({ guardada: LISTA });
    expect(await x.servicio.enviar(YO, canal('whatsapp'), CHAT, 4)).toBeNull();
    const [, , texto, quien, pdf] = x.salida.salir.mock.calls[0] as [
      unknown,
      unknown,
      string,
      unknown,
      { nombre: string },
    ];
    expect(texto).toContain('N° 900');
    expect(texto).toContain('$500.000');
    expect(texto).toContain('domingo 18 de enero');
    expect(quien).toBeNull();
    expect(pdf.nombre).toBe('Cotizacion_N900_Casa.pdf');
    expect(x.envio.marcarEnviada).toHaveBeenCalledTimes(1);
    expect(x.bitacora.crearComoBelia).toHaveBeenCalledTimes(1);
    await expect(
      x.servicio.enviar(YO, canal('whatsapp'), CHAT, 4),
    ).rejects.toThrow('por enviar');
  });

  it('un ensayo no la mueve en Eventia', async () => {
    const x = armar({ guardada: LISTA });
    await x.servicio.enviar(YO, canal('prueba'), CHAT, 4);
    expect(x.ahora().estado).toBe('enviada');
    expect(x.envio.marcarEnviada).not.toHaveBeenCalled();
    expect(x.bitacora.crearComoBelia).not.toHaveBeenCalled();
  });

  it('con algo grave no sale, aunque la mande una persona', async () => {
    const x = armar({ guardada: LISTA, graves: ['Falta el almuerzo.'] });
    const ella = { ...YO, id: 'u1' } as unknown as User;
    await expect(
      x.servicio.enviar(ella, canal('whatsapp'), CHAT, 4),
    ).rejects.toThrow('Falta el almuerzo');
    expect(x.salida.salir).not.toHaveBeenCalled();
  });

  it('sin lugar ese día no sale, aunque la mande una persona', async () => {
    const x = armar({
      guardada: LISTA,
      lugar: { hay: 'no', notas: ['En Aloha no quedan cabañas.'] },
    });
    const ella = { ...YO, id: 'u1' } as unknown as User;
    await expect(
      x.servicio.enviar(ella, canal('whatsapp'), CHAT, 4),
    ).rejects.toThrow('no quedan cabañas');
    expect(x.salida.salir).not.toHaveBeenCalled();
    expect(x.ahora().estado).toBe('lista');
  });

  it('si no salió, sigue por enviar', async () => {
    const x = armar({ guardada: LISTA, noSale: 'Pasaron 24 horas' });
    expect(await x.servicio.enviar(YO, canal('whatsapp'), CHAT, 4)).toBe(
      'Pasaron 24 horas',
    );
    expect(x.ahora().estado).toBe('lista');
    expect(x.envio.marcarEnviada).not.toHaveBeenCalled();
  });

  it('por Instagram también sale', async () => {
    const x = armar({ guardada: LISTA });
    expect(await x.servicio.enviar(YO, canal('instagram'), CHAT, 4)).toBeNull();
    expect(x.ahora().estado).toBe('enviada');
  });
});

describe('Bela sola', () => {
  const turno = async (o: {
    cotiza_sola: boolean;
    por_revisar?: string[];
    resuelta_por?: string;
    estado?: string;
  }) => {
    const chat = { id: 7, canal_id: 1, estado: 'nueva' };
    let c = {
      id: 4,
      estado: o.estado ?? 'preparada',
      por_revisar: o.por_revisar ?? [],
      resuelta_por: o.resuelta_por ?? null,
      cotizacion: { quotation_number: 900, total_amount: 500000 },
    };
    const chats = {
      una: () => Promise.resolve(chat),
      canales: () =>
        Promise.resolve([
          {
            id: 1,
            tipo: 'whatsapp',
            activo: true,
            belia: 'sola',
            cuando: 'siempre',
            cotiza_sola: o.cotiza_sola,
          },
        ]),
      mensajes: () =>
        Promise.resolve([{ id: 51, sentido: 'sale', estado: 'enviado' }]),
      anotar: jest.fn(),
      cambiar: jest.fn((_i: number, _e: number, x: { estado: string }) => {
        chat.estado = x.estado;
      }),
    };
    const cotizaciones = {
      guardada: () => Promise.resolve(c),
      crear: jest.fn(() => Promise.resolve((c = { ...c, estado: 'lista' }))),
      enviar: jest.fn(() => {
        c = { ...c, estado: 'enviada' };
        return Promise.resolve(null);
      }),
    };
    const encargado = { asignar: jest.fn(), asignarEmpresa: jest.fn() };
    const sola = new AtiendeSolaService(
      chats as never,
      {} as never,
      {} as never,
      {} as never,
      cotizaciones as never,
      {} as never,
      encargado as never,
      mockPinoLogger() as never,
      {} as never,
      {} as never,
    );
    await sola.turno(1, 7);
    return { chat, chats, cotizaciones, encargado };
  };

  it('prendido y sin nada que revisar: la crea y la manda una vez', async () => {
    const x = await turno({ cotiza_sola: true });
    expect(x.cotizaciones.crear).toHaveBeenCalledTimes(1);
    expect(x.cotizaciones.enviar).toHaveBeenCalledTimes(1);
    expect(x.chat.estado).toBe('nueva');
  });

  it.each([
    [{ cotiza_sola: false }, 0],
    [{ cotiza_sola: true, por_revisar: ['Se quedan a alojar'] }, 1],
  ])('%j: pasa el chat y no la manda', async (o, creadas) => {
    const x = await turno(o);
    // Apagado, no crea nada en Eventia.
    expect(x.cotizaciones.crear).toHaveBeenCalledTimes(creadas);
    expect(x.cotizaciones.enviar).not.toHaveBeenCalled();
    expect(x.chat.estado).toBe('persona');
    // La tarjeta dice el valor y qué revisar: sin nota.
    expect(x.chats.anotar).not.toHaveBeenCalled();
  });

  it('una grande queda a cargo de quien ve las empresas', async () => {
    const grande = await turno({
      cotiza_sola: true,
      por_revisar: ['Pasa de $3.000.000, el monto de cotización grande.'],
    });
    expect(grande.encargado.asignarEmpresa).toHaveBeenCalledTimes(1);
    const otra = await turno({ cotiza_sola: true, por_revisar: ['Otra cosa'] });
    expect(otra.encargado.asignarEmpresa).not.toHaveBeenCalled();
    expect(otra.encargado.asignar).toHaveBeenCalledTimes(1);
  });

  it('la que creó una persona no la manda ella', async () => {
    const x = await turno({
      cotiza_sola: true,
      estado: 'lista',
      resuelta_por: 'u1',
    });
    expect(x.cotizaciones.enviar).not.toHaveBeenCalled();
    expect(x.chat.estado).toBe('nueva');
  });
});

it('a Meta le llega el PDF subido y después el documento', async () => {
  const pedidos: { url: string; init: RequestInit }[] = [];
  const antes = global.fetch;
  global.fetch = jest.fn((url: string, init: RequestInit) => {
    pedidos.push({ url: String(url), init });
    return Promise.resolve(
      new Response(
        JSON.stringify(
          pedidos.length === 1 ? { id: 'm1' } : { messages: [{ id: 'w1' }] },
        ),
      ),
    );
  }) as never;
  try {
    const id = await new MetaClient().enviarDocumento(
      'llave',
      '55',
      '56911112222',
      { nombre: 'Cotizacion_N900.pdf', contenido: Buffer.from('pdf') },
      'Hola',
    );
    expect(id).toBe('w1');
    expect(pedidos[0].url).toContain('/55/media');
    const forma = pedidos[0].init.body as FormData;
    expect(forma.get('messaging_product')).toBe('whatsapp');
    expect((forma.get('file') as File).type).toBe('application/pdf');
    expect(JSON.parse(pedidos[1].init.body as string)).toMatchObject({
      to: '56911112222',
      type: 'document',
      document: { id: 'm1', filename: 'Cotizacion_N900.pdf', caption: 'Hola' },
    });
  } finally {
    global.fetch = antes;
  }
});

describe('una foto por WhatsApp (§87)', () => {
  const mandar = async (texto: string) => {
    const pedir = jest.fn((...pedido: unknown[]) =>
      Promise.resolve(
        String(pedido[1]).includes('media')
          ? { id: 'f1' }
          : { messages: [{ id: 'w1' }] },
      ),
    );
    const meta = new MetaClient();
    (meta as unknown as { pedir: unknown }).pedir = pedir;
    await meta.enviarDocumento(
      'l',
      '55',
      '56911112222',
      { nombre: 'a.png', contenido: Buffer.from('x'), mime: 'image/png' },
      texto,
    );
    return pedir.mock.calls.slice(1).map((pedido) => pedido[2]);
  };

  it('va como foto con el texto al pie', async () => {
    expect(await mandar('El salón')).toEqual([
      expect.objectContaining({
        type: 'image',
        image: { id: 'f1', caption: 'El salón' },
      }),
    ]);
  });

  it('sin texto no lleva pie, y uno largo sale antes y entero', async () => {
    expect(await mandar('')).toEqual([
      expect.objectContaining({ image: { id: 'f1' } }),
    ]);
    const largo = 'a'.repeat(1500);
    expect(await mandar(largo)).toEqual([
      expect.objectContaining({ text: { body: largo } }),
      expect.objectContaining({ image: { id: 'f1' } }),
    ]);
  });
});

describe('la X de la tarjeta (§93)', () => {
  const U = { id: 'u', company_id: 1, full_name: 'Ana' } as User;
  const en = (quotation_status: string, estado = 'lista') => {
    const cotizacion = { ...COTIZACION, quotation_status };
    return armar({ guardada: { estado, cotizacion_id: 'q1', cotizacion } });
  };

  it.each([
    ['enviada', 'lista', 'enviada'],
    ['solicitada', 'lista', 'descartada'],
    ['solicitada', 'preparada', 'descartada'],
  ])('la que está %s y %s queda %s', async (st, estado, queda) => {
    const { servicio, repo } = en(st, estado);
    expect(await servicio.descartar(U, 7, 4)).toBe(true);
    expect(repo.pasar).toHaveBeenCalledWith(
      1,
      7,
      4,
      estado,
      expect.objectContaining({ estado: queda }),
    );
  });

  it('no saca la que se está enviando', async () => {
    const { servicio, repo } = en('solicitada', 'enviando');
    expect(await servicio.descartar(U, 7, 4)).toBe(false);
    expect(repo.pasar).not.toHaveBeenCalled();
  });

  it('la que salió por correo, Bela la cuenta como enviada', async () => {
    const dice = async (st: string) =>
      (await en(st).servicio.paraBelia(1, 7))?.datos.situacion;
    expect(await dice('enviada')).toContain('Enviada al cliente');
    expect(await dice('solicitada')).toContain('se la estamos preparando');
  });
});
