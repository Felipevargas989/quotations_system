import { StorageService } from 'src/storage/storage.service';
import type { User } from 'src/users/entities/user.entity';
import { mockPinoLogger } from '../../testing/mocks';
import { ArchivosDelChat, esDeMeta } from '../archivos.service';
import { ClienteDelChat, datosEscritos } from '../cliente-del-chat.service';
import type { Conversacion } from '../conversaciones.repository';
import { mensajesDelAviso } from '../meta/entrada';

const USUARIO = { id: 'u1', company_id: 1, role: 'recepcion' } as User;
const CHAT = { id: 7, client_id: 'c', contacto_nombre: 'Ana Pérez' };

describe('el cliente del chat', () => {
  const armar = (trabaja = true) => {
    const repo = {
      cliente: jest
        .fn()
        .mockResolvedValue({ id: 'c', name: 'Ana', client_type: 'Empresas' }),
      cotizaciones: jest.fn().mockResolvedValue([
        { id: 'a', quotation_status: 'aceptada', total_amount: 100 },
        { id: 'b', quotation_status: 'enviada', total_amount: 50 },
      ]),
      otrosChats: jest.fn().mockResolvedValue([]),
      mensajes: jest.fn().mockResolvedValue([
        { autor: 'cliente', texto: 'Soy ana@ejemplo.cl, +56 9 8111 2233' },
        { autor: 'persona', texto: 'Escríbenos a casa@ejemplo.cl' },
      ]),
      cambiar: jest.fn(),
    };
    const clientes = {
      coincidencias: jest
        .fn()
        .mockResolvedValue([
          { cliente_id: 'c', nombre: 'Ana', motivos: ['correo'] },
        ]),
    };
    const saldos = {
      de: jest
        .fn()
        .mockResolvedValue(new Map([['a', { neto: 40, saldo: 60 }]])),
    };
    const cabanas = { de: jest.fn().mockResolvedValue([]) };
    const servicio = new ClienteDelChat(
      repo as never,
      clientes as never,
      { trabaja: () => Promise.resolve(trabaja) } as never,
      saldos as never,
      cabanas as never,
    );
    return { servicio, repo, clientes, saldos, cabanas };
  };

  it('muestra sus cotizaciones; el saldo, solo de las vendidas', async () => {
    const { servicio, saldos } = armar();
    const f = await servicio.ficha(USUARIO, CHAT as Conversacion, [5]);
    expect(f.cotizaciones.map((q) => [q.id, q.pagado, q.saldo])).toEqual([
      ['a', 40, 60],
      ['b', null, null],
    ]);
    expect(saldos.de).toHaveBeenCalledWith(1, [{ id: 'a', total: 100 }]);
  });

  it('de un tipo que el cargo no trabaja, o sin el permiso, ninguna', async () => {
    const ajeno = armar(false);
    const f = await ajeno.servicio.ficha(USUARIO, CHAT as Conversacion, [5]);
    expect([f.ve_cotizaciones, f.cotizaciones]).toEqual([false, []]);
    expect(ajeno.repo.cotizaciones).not.toHaveBeenCalled();
    const { servicio, repo } = armar();
    await servicio.ficha(
      { ...USUARIO, permisos: ['conversaciones'] },
      CHAT as Conversacion,
      [5],
    );
    expect(repo.cotizaciones).not.toHaveBeenCalled();
  });

  it('sin reconocer solo sugiere, con lo que escribió el cliente', async () => {
    const { servicio, clientes, repo } = armar();
    const f = await servicio.ficha(
      USUARIO,
      { ...CHAT, client_id: null } as Conversacion,
      [5],
    );
    expect(clientes.coincidencias).toHaveBeenCalledWith(
      { name: 'Ana Pérez', email: 'ana@ejemplo.cl', phone: '+56 9 8111 2233' },
      1,
    );
    expect(f.cliente).toBeNull();
    expect(f.sugeridos.map((s) => s.cliente_id)).toEqual(['c']);
    expect(repo.cambiar).not.toHaveBeenCalled();
  });

  it('busca sus cabañas por el cliente y por el WhatsApp que escribe', async () => {
    const { servicio, repo, cabanas } = armar();
    repo.cliente.mockResolvedValue({ email: 'a@b.cl', phone: '+56911112222' });
    await servicio.cabanas(USUARIO, CHAT as Conversacion, '+56933334444');
    expect(cabanas.de).toHaveBeenCalledWith(
      1,
      ['a@b.cl'],
      ['+56911112222', '+56933334444'],
    );
  });

  it('un cliente de otra empresa no se enlaza; con null se quita', async () => {
    const { servicio, repo } = armar();
    repo.cliente.mockResolvedValue(null);
    await expect(servicio.enlazar(USUARIO, 7, 'x')).rejects.toThrow(
      'no existe',
    );
    await servicio.enlazar(USUARIO, 7, null);
    expect(repo.cambiar).toHaveBeenCalledWith(7, 1, { client_id: null });
  });

  it('reconoce un celular escrito de varias formas, y no un número largo', () => {
    expect(datosEscritos(['al 981112233 porfa']).celular).toBe('981112233');
    expect(datosEscritos(['9-8111-2233']).celular).toBe('9-8111-2233');
    expect(datosEscritos(['pedido 1239811122334455']).celular).toBeUndefined();
    expect(datosEscritos(['nada'])).toEqual({});
  });
});

describe('lo que sube el equipo para mandar (§87)', () => {
  const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
  const armar = (contenido: Buffer) =>
    new ArchivosDelChat(
      { bajarPdf: jest.fn().mockResolvedValue(contenido) } as never,
      {} as never,
      {} as never,
      mockPinoLogger() as never,
    );
  const ruta = 'c1/conversaciones/7/x_foto.jpg';

  it('dice qué es por dentro, con un nombre que ningún canal rechaza', async () => {
    expect(
      await armar(JPG).subido(1, 7, { ruta, nombre: 'Salón (1).png' }),
    ).toMatchObject({ mime: 'image/jpeg', nombre: 'Salón 1.jpg', ruta });
  });

  it.each([
    ['de otro chat', 'c1/conversaciones/70/x.jpg'],
    ['de otra empresa', 'c2/conversaciones/7/x.jpg'],
    ['con vueltas', 'c1/conversaciones/7/../8/x.jpg'],
    ['con vueltas de otra barra', 'c1/conversaciones/7/..\\8\\x.jpg'],
    ['con vueltas disfrazadas', 'c1/conversaciones/7/%2e%2e/8/x.jpg'],
    ['que es la carpeta de arriba', 'c1/conversaciones/7/..'],
    ['sin nombre', 'c1/conversaciones/7/'],
  ])('no manda uno %s', async (_q, r) => {
    await expect(
      armar(JPG).subido(1, 7, { ruta: r, nombre: 'x.jpg' }),
    ).rejects.toThrow('no es de este chat');
  });

  // El 2-1-2027 no salía ninguna captura de un Mac en español: «p.m..png».
  // El espacio de antes de «p.m.» es el U+202F que pone macOS.
  it.each([
    'Captura de pantalla 2027-01-02 a la(s) 4.36.10\u202fp.m..png',
    'Captura de pantalla 2027-01-02 a la(s) 4.36.10 p.m..png',
  ])('sale lo que recién se subió: %s', async (nombre) => {
    const upload = jest.fn().mockResolvedValue({ error: null });
    const storage = new StorageService(
      { client: { storage: { from: () => ({ upload }) } } } as never,
      mockPinoLogger() as never,
    );
    const { url } = await storage.upload(
      { kind: 'archivo-del-chat', conversacion_id: '7' },
      {
        originalname: nombre,
        mimetype: 'image/png',
        size: 4,
        buffer: JPG,
      } as Express.Multer.File,
      1,
    );
    expect(url).toContain('p.m..png');
    expect(await armar(JPG).subido(1, 7, { ruta: url, nombre })).toMatchObject({
      ruta: url,
      mime: 'image/jpeg',
    });
  });

  it('no manda otra cosa con nombre de foto', async () => {
    await expect(
      armar(Buffer.from('<html>')).subido(1, 7, { ruta, nombre: 'x.jpg' }),
    ).rejects.toThrow('JPG, PNG o PDF');
  });
});

describe('los archivos del chat', () => {
  const URL_META = 'https://scontent.fbcdn.net/foto.jpg';
  const armar = () => {
    const repo = { guardarAdjuntos: jest.fn().mockResolvedValue(true) };
    const storage = {
      guardarDelMotor: jest.fn().mockResolvedValue({ url: 'c1/x.jpg' }),
      remove: jest.fn().mockResolvedValue({ deleted: true }),
    };
    const meta = { enlaceDelArchivo: jest.fn().mockResolvedValue(URL_META) };
    const servicio = new ArchivosDelChat(
      repo as never,
      storage as never,
      meta as never,
      mockPinoLogger() as never,
    );
    return { servicio, repo, storage, meta };
  };
  const mensaje = (url: string) => [
    { id: 3, adjuntos: [{ tipo: 'image', url }] },
  ];
  const responde = (...r: Response[]) => {
    const f = jest.spyOn(globalThis, 'fetch');
    r.forEach((x) => f.mockResolvedValueOnce(x));
    return f;
  };
  const foto = (tipo = 'image/jpeg') =>
    new Response('foto', { headers: { 'content-type': tipo } });
  afterEach(() => jest.restoreAllMocks());

  it('solo va a los servidores de Meta', () => {
    expect(esDeMeta(URL_META)).toBe(true);
    for (const x of [
      'http://scontent.fbcdn.net/a',
      'https://fbcdn.net.malo.com/a',
      'https://malofbcdn.net/a',
      'https://169.254.169.254/',
      'x',
    ])
      expect(esDeMeta(x)).toBe(false);
  });

  it('copia una vez y guarda la ruta', async () => {
    const { servicio, repo, storage } = armar();
    responde(foto());
    await servicio.copiar(1, 7, mensaje(URL_META));
    await servicio.copiar(1, 7, mensaje(URL_META));
    expect(storage.guardarDelMotor).toHaveBeenCalledTimes(1);
    expect(repo.guardarAdjuntos).toHaveBeenCalledWith(3, 1, [
      { tipo: 'image', url: URL_META, ruta: 'c1/x.jpg' },
    ]);
  });

  it('uno de WhatsApp se pide con la llave, que no va a un salto', async () => {
    const { servicio, repo, meta } = armar();
    const deWhatsapp = [
      { id: 4, adjuntos: [{ tipo: 'image', url: null, id: 'media-1' }] },
    ];
    const f = responde(
      new Response(null, { status: 302, headers: { location: URL_META } }),
      foto(),
    );
    await servicio.copiar(1, 7, deWhatsapp);
    expect(f).not.toHaveBeenCalled();
    await servicio.copiar(1, 7, deWhatsapp, 'llave');
    expect(meta.enlaceDelArchivo).toHaveBeenCalledWith('llave', 'media-1');
    expect(f.mock.calls[0][1]).toMatchObject({
      headers: { Authorization: 'Bearer llave' },
    });
    expect(f.mock.calls[1][1]).not.toHaveProperty('headers');
    expect(repo.guardarAdjuntos).toHaveBeenCalledWith(4, 1, [
      { tipo: 'image', url: null, id: 'media-1', ruta: 'c1/x.jpg' },
    ]);
  });

  it('no sigue un salto hacia afuera ni guarda una página web', async () => {
    const { servicio, storage } = armar();
    const f = responde(
      new Response(null, {
        status: 302,
        headers: { location: 'https://malo.com/a' },
      }),
    );
    await servicio.copiar(1, 7, mensaje(URL_META));
    expect(f).toHaveBeenCalledTimes(1);
    const otro = armar();
    responde(foto('text/html'));
    await otro.servicio.copiar(1, 7, mensaje(URL_META));
    expect(storage.guardarDelMotor).not.toHaveBeenCalled();
    expect(otro.storage.guardarDelMotor).not.toHaveBeenCalled();
  });

  it('si el cliente borró el mensaje entremedio, la copia se elimina', async () => {
    const { servicio, repo, storage } = armar();
    repo.guardarAdjuntos.mockResolvedValue(false);
    responde(foto());
    await servicio.copiar(1, 7, mensaje(URL_META));
    expect(storage.remove).toHaveBeenCalledWith('c1/x.jpg', 1);
  });
});

it('un sticker de Messenger llega dos veces y queda uno; el pulgar es 👍', () => {
  const llega = (sticker_id: number) =>
    mensajesDelAviso({
      object: 'page',
      entry: [
        {
          id: 'PAG',
          messaging: [
            {
              sender: { id: 'CLI' },
              recipient: { id: 'PAG' },
              message: {
                mid: 'a',
                attachments: ['image', 'sticker'].map((type) => ({
                  type,
                  payload: { url: 'https://cdn/s.png', sticker_id },
                })),
              },
            },
          ],
        },
      ],
    })[0];
  expect(llega(1234).adjuntos).toEqual([
    { tipo: 'sticker', url: 'https://cdn/s.png' },
  ]);
  expect(llega(369239263222822)).toMatchObject({ texto: '👍', adjuntos: [] });
});
