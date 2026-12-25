import { createHmac } from 'crypto';
import { cifrar } from 'src/aloha/conector/cifrado';
import { veElCanal, type FilaDePermiso } from 'src/auth/permisos';
import type { User } from 'src/users/entities/user.entity';
import { mockPinoLogger } from '../../testing/mocks';
import type { Canal } from '../conversaciones.repository';
import { ConversacionesService } from '../conversaciones.service';
import {
  mensajesDelAviso,
  resumenDe,
  verificarFirmaMeta,
} from '../meta/entrada';
import { ErrorDeMeta, explicarErrorDeMeta } from '../meta/meta.client';
import { salidaYCotizaciones, USUARIO } from './piezas';

/**
 * LA BANDEJA (doc 28, sprint 1). Lo que no puede fallar: que un aviso falso
 * no entre, que un mensaje nuestro no se lea como del cliente, que lo que no
 * salió se diga, y que una empresa no vea ni conteste lo de otra.
 */
const SECRETO = 'secreto_de_prueba';
const APP = '999';
const firmar = (b: Buffer, s = SECRETO) =>
  `sha256=${createHmac('sha256', s).update(b).digest('hex')}`;

const aviso = (
  message: Record<string, unknown>,
  o: { object?: string; de?: string; para?: string } = {},
) => ({
  object: o.object ?? 'page',
  entry: [
    {
      id: 'PAG',
      messaging: [
        {
          sender: { id: o.de ?? 'CLI' },
          recipient: { id: o.para ?? 'PAG' },
          timestamp: 1_797_800_000_000,
          message: { mid: 'm1', ...message },
        },
      ],
    },
  ],
});

const CANAL: Canal = {
  id: 5,
  company_id: 1,
  tipo: 'messenger',
  nombre: 'Página',
  id_externo: 'PAG',
  pagina_id: 'PAG',
  llave_cifrada: cifrar('llave-de-la-pagina', SECRETO),
  activo: true,
  ultimo_error: null,
  solo_para: null,
  belia: 'sugiere',
  cuando: 'siempre',
  reserva_sola: false,
  cotiza_sola: false,
  cierra_sola: false,
  escribe_primero: false,
};
const CHAT = {
  id: 7,
  canal_id: 5,
  contacto_id_externo: 'CLI',
  estado: 'persona',
};

const armar = (
  o: {
    canal?: Partial<Canal>;
    env?: Record<string, string>;
    chat?: unknown;
    filas?: FilaDePermiso[];
  } = {},
) => {
  const canal = { ...CANAL, ...o.canal };
  const env: Record<string, string> = o.env ?? {
    META_APP_SECRET: SECRETO,
    META_VERIFY_TOKEN: 'palabra',
    META_APP_ID: APP,
  };
  const repo = {
    canalDe: jest.fn().mockResolvedValue(canal),
    canales: jest.fn().mockResolvedValue([canal]),
    guardarCanal: jest.fn(),
    cambiarCanal: jest.fn().mockResolvedValue(true),
    recibir: jest.fn().mockResolvedValue({
      conversacion_id: 7,
      nuevo: true,
      sin_nombre: true,
    }),
    borrar: jest.fn().mockResolvedValue(['c1/conversaciones/7/a.jpg']),
    corregir: jest.fn().mockResolvedValue(true),
    anotarCierre: jest.fn(),
    ultimoCierre: jest.fn().mockResolvedValue(null),
    lista: jest.fn().mockResolvedValue([CHAT]),
    cuantas: jest.fn().mockResolvedValue(1),
    mensajes: jest.fn().mockResolvedValue([]),
    notas: jest.fn().mockResolvedValue([]),
    anotar: jest.fn(),
    tomarSiEstaLibre: jest.fn(),
    una: jest.fn().mockResolvedValue('chat' in o ? o.chat : CHAT),
    cambiar: jest.fn(),
    anotarSalida: jest.fn().mockResolvedValue(70),
    marcarEnviado: jest.fn(),
    marcarFallo: jest.fn(),
    noLlego: jest.fn(),
  };
  const meta = {
    enviar: jest.fn().mockResolvedValue('mid-nuevo'),
    nombreDe: jest.fn().mockResolvedValue('Cliente Uno'),
    pagina: jest.fn().mockResolvedValue({
      id: 'PAG',
      nombre: 'Página',
      llave: 'llave-de-la-pagina',
      instagram: { id: 'IG', nombre: '@cuenta' },
    }),
    suscribir: jest.fn().mockResolvedValue(true),
    activarAvisosDeInstagram: jest.fn().mockResolvedValue(true),
    enviarWhatsapp: jest.fn().mockResolvedValue('w-nuevo'),
    numeroDeWhatsapp: jest
      .fn()
      .mockResolvedValue({ id: 'NUM', nombre: 'Complejo · +56 9' }),
    suscribirWhatsapp: jest.fn().mockResolvedValue(true),
  };
  const archivos = {
    copiar: jest.fn().mockResolvedValue(undefined),
    borrar: jest.fn(),
    enlace: jest.fn().mockResolvedValue('https://firmada'),
  };
  const clienteDelChat = { ficha: jest.fn(), enlazar: jest.fn() };
  const sugerencias = {
    para: jest.fn().mockResolvedValue({ estado: 'nada' }),
    descartar: jest.fn(),
    alResponder: jest.fn(),
  };
  const sola = {
    conectar: jest.fn(),
    turno: jest.fn().mockResolvedValue(undefined),
    alLlegar: jest.fn().mockResolvedValue(undefined),
  };
  const servicio = new ConversacionesService(
    { get: (k: string) => env[k] } as never,
    repo as never,
    meta as never,
    {
      canalesQueVe: (u: User, canales: Canal[]) =>
        Promise.resolve(canales.filter((c) => veElCanal(u, c, o.filas))),
      quienesVenElCanal: () =>
        Promise.resolve([
          { id: 'u1', nombre: 'Persona de Prueba', cargo: 'administrador' },
        ]),
    } as never,
    archivos as never,
    clienteDelChat as never,
    mockPinoLogger() as never,
    sugerencias as never,
    { delChat: () => Promise.resolve(null) } as never,
    { mirar: jest.fn() } as never,
    sola as never,
    ...salidaYCotizaciones(env, repo, meta, archivos),
  );
  const llega = (cuerpo: unknown) => {
    const b = Buffer.from(JSON.stringify(cuerpo));
    return servicio.recibir(b, firmar(b));
  };
  return {
    servicio,
    repo,
    meta,
    llega,
    archivos,
    clienteDelChat,
    sugerencias,
    sola,
  };
};

describe('la firma de Meta', () => {
  const cuerpo = Buffer.from('{"t":"ma\\u00f1ana"}');
  it('acepta la buena y rechaza otra clave, otro cuerpo o ninguna', () => {
    expect(verificarFirmaMeta(SECRETO, cuerpo, firmar(cuerpo))).toBe(true);
    expect(verificarFirmaMeta(SECRETO, cuerpo, firmar(cuerpo, 'x'))).toBe(
      false,
    );
    expect(verificarFirmaMeta(SECRETO, Buffer.from('{}'), firmar(cuerpo))).toBe(
      false,
    );
    expect(verificarFirmaMeta(SECRETO, cuerpo, undefined)).toBe(false);
    expect(verificarFirmaMeta('', cuerpo, firmar(cuerpo, ''))).toBe(false);
  });
});

describe('leer un aviso', () => {
  it('un mensaje del cliente entra, en Messenger y en Instagram', () => {
    expect(mensajesDelAviso(aviso({ text: 'Hola' }))[0]).toMatchObject({
      canal: 'messenger',
      cuenta: 'PAG',
      contacto: 'CLI',
      sentido: 'entra',
      texto: 'Hola',
    });
    expect(
      mensajesDelAviso(aviso({ text: 'Hola' }, { object: 'instagram' }))[0]
        .canal,
    ).toBe('instagram');
  });

  it('un eco sale, y el contacto es quien lo recibe', () => {
    const eco = aviso(
      { text: 'Buenas', is_echo: true, app_id: 26390203743090 },
      { de: 'PAG', para: 'CLI' },
    );
    expect(mensajesDelAviso(eco)[0]).toMatchObject({
      sentido: 'sale',
      contacto: 'CLI',
      app: '26390203743090',
    });
  });

  it('un adjunto sin https no deja enlace, y se resume en palabras', () => {
    const [m] = mensajesDelAviso(
      aviso({
        attachments: [
          { type: 'image', payload: { url: 'https://cdn/x.jpg' } },
          { type: 'file', payload: { url: 'javascript:alert(1)' } },
        ],
      }),
    );
    expect(m.adjuntos).toEqual([
      { tipo: 'image', url: 'https://cdn/x.jpg' },
      { tipo: 'file', url: null },
    ]);
    expect(resumenDe(m.texto, m.adjuntos)).toBe('Foto, Archivo');
  });

  it('un sticker de Messenger llega dos veces y queda una; el pulgar es 👍', () => {
    const doble = (sticker_id: number) =>
      mensajesDelAviso(
        aviso({
          attachments: ['image', 'sticker'].map((type) => ({
            type,
            payload: { url: 'https://cdn/s.png', sticker_id },
          })),
        }),
      )[0];
    expect(doble(1234).adjuntos).toEqual([
      { tipo: 'sticker', url: 'https://cdn/s.png' },
    ]);
    expect(doble(369239263222822)).toMatchObject({ texto: '👍', adjuntos: [] });
  });

  it('lecturas, reacciones y basura no son mensajes', () => {
    expect(
      mensajesDelAviso({
        object: 'page',
        entry: [
          { id: 'PAG', messaging: [{ sender: { id: 'CLI' }, read: {} }] },
        ],
      }),
    ).toEqual([]);
    for (const x of [null, 'x', [], { object: 'otro' }, { object: 'page' }])
      expect(mensajesDelAviso(x)).toEqual([]);
  });
});

describe('recibir', () => {
  it('sin secreto está apagada; con firma mala no guarda nada', async () => {
    expect(
      await armar({ env: {} }).servicio.recibir(Buffer.from('{}'), 'x'),
    ).toBe('apagado');
    const { servicio, repo } = armar();
    expect(await servicio.recibir(Buffer.from('{}'), 'sha256=00')).toBe(
      'firma_invalida',
    );
    expect(repo.canalDe).not.toHaveBeenCalled();
  });

  it('guarda y después busca el nombre', async () => {
    const { llega, repo, meta } = armar();
    expect(await llega(aviso({ text: 'Hola' }))).toBe('recibido');
    expect(repo.recibir).toHaveBeenCalledTimes(1);
    await new Promise(setImmediate);
    expect(meta.nombreDe).toHaveBeenCalledWith(
      'llave-de-la-pagina',
      'messenger',
      'CLI',
    );
    expect(repo.cambiar).toHaveBeenCalledWith(7, 1, {
      contacto_nombre: 'Cliente Uno',
    });
  });

  it('el eco de Eventia no se guarda; el de Business Suite, sí', async () => {
    const { llega, repo } = armar();
    const eco = (app_id: number) =>
      aviso({ text: 'x', is_echo: true, app_id }, { de: 'PAG', para: 'CLI' });
    await llega(eco(999));
    expect(repo.recibir).not.toHaveBeenCalled();
    await llega(eco(26390203743090));
    expect(repo.recibir).toHaveBeenCalledTimes(1);
  });

  it('una cuenta desconectada no guarda; un borrado borra', async () => {
    const apagado = armar({ canal: { activo: false } });
    await apagado.llega(aviso({ text: 'x' }));
    expect(apagado.repo.recibir).not.toHaveBeenCalled();
    const { llega, repo, archivos } = armar();
    await llega(aviso({ is_deleted: true }));
    expect(archivos.borrar).toHaveBeenCalledWith(1, [
      'c1/conversaciones/7/a.jpg',
    ]);
    expect(repo.borrar).toHaveBeenCalled();
    expect(repo.recibir).not.toHaveBeenCalled();
  });

  it('si la base falla, el error sube para que Meta reintente', async () => {
    const { llega, repo } = armar();
    repo.recibir.mockRejectedValue(new Error('base caída'));
    await expect(llega(aviso({ text: 'x' }))).rejects.toThrow('base caída');
  });

  it('la comprobación exige la palabra', () => {
    const { servicio } = armar();
    expect(servicio.comprobar('subscribe', 'palabra', '123')).toBe('123');
    expect(servicio.comprobar('subscribe', 'otra', '123')).toBeNull();
    expect(
      armar({ env: {} }).servicio.comprobar('subscribe', '', '123'),
    ).toBeNull();
  });
});

describe('responder', () => {
  it('anota, manda y deja la bandeja al día', async () => {
    const { servicio, repo, meta } = armar();
    expect(await servicio.responder(7, USUARIO, ' Hola ')).toEqual({
      enviado: true,
      motivo: null,
    });
    expect(meta.enviar).toHaveBeenCalledWith(
      'llave-de-la-pagina',
      'PAG',
      'CLI',
      'Hola',
      'messenger',
    );
    expect(repo.marcarEnviado).toHaveBeenCalledWith(70, 7, 'mid-nuevo');
    expect(repo.cambiar).toHaveBeenCalledWith(
      7,
      1,
      expect.objectContaining({
        ultimo_mensaje: 'Hola',
        sin_leer: 0,
        pospuesta_hasta: null,
      }),
    );
  });

  it('si Meta dice que no, queda como fallo con su motivo', async () => {
    const { servicio, repo, meta } = armar();
    meta.enviar.mockRejectedValue(
      new ErrorDeMeta(explicarErrorDeMeta(10, 2534022), 10),
    );
    const r = await servicio.responder(7, USUARIO, 'Hola');
    expect(r.enviado).toBe(false);
    expect(r.motivo).toContain('24 horas');
    expect(repo.marcarFallo).toHaveBeenCalledWith(70, r.motivo);
    expect(repo.marcarEnviado).not.toHaveBeenCalled();
    expect(repo.cambiar).not.toHaveBeenCalled();
  });

  it('un rechazo sin explicación dice su detalle, para poder buscarlo', () => {
    expect(explicarErrorDeMeta(10, 2018334)).toContain('detalle 2018334');
    expect(explicarErrorDeMeta(10, 2018300)).toContain('bandeja de Facebook');
    expect(
      explicarErrorDeMeta(10, undefined, 'se revise "pages_messaging"'),
    ).toContain('llave de Messenger');
  });

  it('el canal de ensayo no llama a Meta', async () => {
    const { servicio, meta } = armar({
      canal: { tipo: 'prueba', llave_cifrada: null },
    });
    expect((await servicio.responder(7, USUARIO, 'Hola')).enviado).toBe(true);
    expect(meta.enviar).not.toHaveBeenCalled();
  });

  it('no contesta lo de otra empresa, ni vacío', async () => {
    const ajena = armar({ chat: null });
    await expect(ajena.servicio.responder(7, USUARIO, 'x')).rejects.toThrow(
      'no existe',
    );
    const { servicio, repo } = armar();
    await expect(servicio.responder(7, USUARIO, '  ')).rejects.toThrow();
    expect(repo.anotarSalida).not.toHaveBeenCalled();
  });
});

describe('posponer', () => {
  const enHoras = (h: number) =>
    new Date(Date.now() + h * 3_600_000).toISOString();

  it('guarda la hora, y con null vuelve a la bandeja', async () => {
    const { servicio, repo } = armar();
    const hasta = enHoras(3);
    await servicio.posponer(7, USUARIO, hasta);
    await servicio.posponer(7, USUARIO, null);
    expect(repo.cambiar.mock.calls).toEqual([
      [7, 1, { pospuesta_hasta: hasta }],
      [7, 1, { pospuesta_hasta: null }],
    ]);
  });

  it('ni al pasado, ni a más de 90 días, ni un chat cerrado o ajeno', async () => {
    const { servicio, repo } = armar();
    await expect(servicio.posponer(7, USUARIO, enHoras(-1))).rejects.toThrow();
    await expect(
      servicio.posponer(7, USUARIO, enHoras(24 * 91)),
    ).rejects.toThrow();
    const cerrado = armar({ chat: { ...CHAT, estado: 'cerrada' } });
    await expect(
      cerrado.servicio.posponer(7, USUARIO, enHoras(1)),
    ).rejects.toThrow('cerrado');
    await expect(
      armar({ chat: null }).servicio.posponer(7, USUARIO, enHoras(1)),
    ).rejects.toThrow('no existe');
    expect(repo.cambiar).not.toHaveBeenCalled();
  });

  it('cerrar el chat quita el recordatorio', async () => {
    const { servicio, repo } = armar();
    await servicio.cambiarEstado(7, USUARIO, 'cerrada', 'precio');
    expect(repo.cambiar).toHaveBeenCalledWith(7, 1, {
      estado: 'cerrada',
      pospuesta_hasta: null,
      vuelve_a: null,
      espera_equipo_en: null,
      sin_leer: 0,
    });
  });
});

describe('los canales', () => {
  it('conecta la página y su Instagram, con la llave cifrada', async () => {
    const { servicio, repo, meta } = armar();
    const canales = await servicio.conectar(USUARIO, ' llave-nueva ');
    expect(meta.suscribir).toHaveBeenCalledWith('llave-de-la-pagina', 'PAG');
    const guardados = repo.guardarCanal.mock.calls.map(([c]) => c as Canal);
    expect(guardados.map((c) => c.tipo)).toEqual(['messenger', 'instagram']);
    expect(JSON.stringify(guardados)).not.toMatch(/llave-(nueva|de-la)/);
    expect(JSON.stringify(canales)).not.toContain('llave');
  });

  it('no toma la página de otra empresa', async () => {
    const { servicio, repo } = armar({ canal: { company_id: 2 } });
    await expect(servicio.conectar(USUARIO, 'llave')).rejects.toThrow(
      'otra empresa',
    );
    expect(repo.guardarCanal).not.toHaveBeenCalled();
  });

  it('desconectar borra la llave', async () => {
    const { servicio, repo } = armar();
    await servicio.desconectar(5, USUARIO);
    expect(repo.cambiarCanal).toHaveBeenCalledWith(5, 1, {
      activo: false,
      llave_cifrada: null,
    });
  });
});

describe('quién ve cada canal (doc 28 §14)', () => {
  const OTRA = { ...USUARIO, id: 'u2' } as User;
  const apagado = [
    { cargo: 'administrador', permiso: 'canal:5', prendido: false },
  ];

  it('de fábrica lo ven todos', async () => {
    const { servicio, repo } = armar();
    const r = await servicio.bandeja(USUARIO, {
      vista: 'abiertas',
      orden: 'nuevas',
      sinResponder: false,
      de: 'todos',
    });
    expect(r.canales).toHaveLength(1);
    expect(repo.lista).toHaveBeenCalledWith(1, [5], expect.anything());
  });

  it.each([
    ['privado para otra persona', { canal: { solo_para: ['u1'] } }],
    ['apagado para su cargo', { filas: apagado }],
  ])('%s: ni la bandeja, ni el chat, ni responder', async (_que, o) => {
    const { servicio, repo, meta } = armar(o);
    const r = await servicio.bandeja(OTRA, {
      vista: 'todas',
      orden: 'nuevas',
      sinResponder: false,
      de: 'todos',
    });
    expect(r.canales).toEqual([]);
    expect(repo.lista).toHaveBeenCalledWith(1, [], expect.anything());
    expect(repo.cuantas).toHaveBeenCalledWith(1, []);
    for (const intento of [
      () => servicio.chat(7, OTRA),
      () => servicio.leida(7, OTRA),
      () => servicio.responder(7, OTRA, 'Hola'),
      () => servicio.cambiarEstado(7, OTRA, 'cerrada'),
      () => servicio.posponer(7, OTRA, null),
      () => servicio.desconectar(5, OTRA),
      () => servicio.equipo(7, OTRA),
      () => servicio.asignar(7, OTRA, 'u1'),
      () => servicio.asignar(7, OTRA, null),
      () => servicio.anotar(7, OTRA, 'x'),
      () => servicio.cliente(7, OTRA),
      () => servicio.enlazarCliente(7, OTRA, null),
      () => servicio.archivo(7, OTRA, 1, 0),
      () => servicio.escribiendo(7, OTRA),
    ])
      await expect(intento()).rejects.toThrow('no existe');
    expect(repo.mensajes).not.toHaveBeenCalled();
    expect(repo.anotar).not.toHaveBeenCalled();
    expect(repo.cambiar).not.toHaveBeenCalled();
    expect(repo.cambiarCanal).not.toHaveBeenCalled();
    expect(meta.enviar).not.toHaveBeenCalled();
  });

  it('privado manda sobre el cargo: quien está en la lista lo ve', async () => {
    const { servicio } = armar({
      canal: { solo_para: ['u1'] },
      filas: apagado,
    });
    expect((await servicio.chat(7, USUARIO)).conversacion.id).toBe(7);
  });
});

describe('quién está a cargo y las notas (doc 28 §15)', () => {
  it('quien responde un chat libre queda a cargo; si no salió, no', async () => {
    const { servicio, repo, meta } = armar();
    await servicio.responder(7, USUARIO, 'Hola');
    expect(repo.tomarSiEstaLibre).toHaveBeenCalledWith(7, 1, {
      id: 'u1',
      nombre: 'Persona de Prueba',
    });
    repo.tomarSiEstaLibre.mockClear();
    meta.enviar.mockRejectedValue(new ErrorDeMeta('No'));
    await servicio.responder(7, USUARIO, 'Hola');
    expect(repo.tomarSiEstaLibre).not.toHaveBeenCalled();
  });

  it('se deja a alguien que ve el canal, o a nadie', async () => {
    const { servicio, repo } = armar();
    await servicio.asignar(7, USUARIO, 'u1');
    await servicio.asignar(7, USUARIO, null);
    expect(repo.cambiar.mock.calls.map((c: unknown[]) => c[2])).toEqual([
      // Con alguien a cargo, BelIA deja de contestar.
      {
        asignada_a: 'u1',
        asignada_nombre: 'Persona de Prueba',
        vuelve_a: null,
        estado: 'persona',
      },
      { asignada_a: null, asignada_nombre: null, vuelve_a: null },
    ]);
    await expect(servicio.asignar(7, USUARIO, 'u9')).rejects.toThrow(
      'no ve este canal',
    );
  });

  it('una nota nunca sale al cliente ni toca el último mensaje', async () => {
    const { servicio, repo, meta } = armar();
    await servicio.anotar(7, USUARIO, ' Pidió factura ');
    expect(repo.anotar).toHaveBeenCalledWith(7, 1, 'Pidió factura', {
      id: 'u1',
      nombre: 'Persona de Prueba',
    });
    expect(meta.enviar).not.toHaveBeenCalled();
    expect(repo.anotarSalida).not.toHaveBeenCalled();
    expect(repo.cambiar).not.toHaveBeenCalled();
    await expect(servicio.anotar(7, USUARIO, '  ')).rejects.toThrow();
  });
});

describe('cerrar con motivo, avisar que se responde y los archivos (§16)', () => {
  it('sin motivo no se cierra; ya cerrado no cuenta dos veces', async () => {
    const { servicio, repo } = armar();
    await expect(servicio.cambiarEstado(7, USUARIO, 'cerrada')).rejects.toThrow(
      'por qué',
    );
    expect(repo.cambiar).not.toHaveBeenCalled();
    await servicio.cambiarEstado(7, USUARIO, 'cerrada', 'precio');
    expect(repo.anotarCierre).toHaveBeenCalledWith(7, 1, 'precio', {
      id: 'u1',
      nombre: 'Persona de Prueba',
    });
    const ya = armar({ chat: { ...CHAT, estado: 'cerrada' } });
    await ya.servicio.cambiarEstado(7, USUARIO, 'cerrada', 'precio');
    expect(ya.repo.anotarCierre).not.toHaveBeenCalled();
    await ya.servicio.cambiarEstado(7, USUARIO, 'persona');
    expect(ya.repo.cambiar).toHaveBeenCalled();
  });

  it('dice quién está respondiendo: otra persona y hace poco', async () => {
    const escribe = async (escribe_id: string, hace: number) =>
      (
        await armar({
          chat: {
            ...CHAT,
            escribe_id,
            escribe_nombre: 'Ana',
            escribe_en: new Date(Date.now() - hace).toISOString(),
          },
        }).servicio.chat(7, USUARIO)
      ).escribe;
    expect(await escribe('u2', 3000)).toBe('Ana');
    expect(await escribe('u2', 60_000)).toBeNull();
    expect(await escribe('u1', 3000)).toBeNull();
  });

  it('la ruta del depósito no sale; el archivo se abre por su puerta', async () => {
    const { servicio, repo } = armar();
    repo.mensajes.mockResolvedValue([
      { id: 3, adjuntos: [{ tipo: 'image', url: 'u', ruta: 'c1/x.jpg' }] },
    ]);
    const chat = await servicio.chat(7, USUARIO);
    expect(JSON.stringify(chat)).not.toContain('c1/x.jpg');
    expect(await servicio.archivo(7, USUARIO, 3, 0)).toEqual({
      url: 'https://firmada',
    });
    await expect(servicio.archivo(7, USUARIO, 3, 5)).rejects.toThrow('no está');
  });
});

it('si responde una persona un chat de BelIA, ella deja de contestar', async () => {
  const x = armar({ chat: { ...CHAT, estado: 'belia' } });
  await x.servicio.responder(7, USUARIO, 'Hola, sigo yo');
  expect(x.repo.cambiar).toHaveBeenCalledWith(
    7,
    1,
    expect.objectContaining({ estado: 'persona' }),
  );
});

describe('WhatsApp (§27)', () => {
  const canal = {
    tipo: 'whatsapp',
    id_externo: 'NUM',
    pagina_id: null,
  } as const;
  const chat = { ...CHAT, contacto_id_externo: '56911112222' };
  const de = (value: object, field = 'messages') => ({
    object: 'whatsapp_business_account',
    entry: [
      {
        id: 'CUENTA',
        changes: [
          {
            field,
            value: { metadata: { phone_number_id: 'NUM' }, ...value },
          },
        ],
      },
    ],
  });
  const datos = { numero: '1234567', cuenta: '7654321', llave: 'k'.repeat(30) };

  it('entra con el nombre del aviso, sin pedírselo a Meta', async () => {
    const x = armar({ canal });
    await x.llega(
      de({
        contacts: [{ wa_id: '569', profile: { name: 'Ana' } }],
        messages: [
          { id: 'w1', from: '569', type: 'text', text: { body: 'Hola' } },
        ],
      }),
    );
    await new Promise(setImmediate);
    expect(x.meta.nombreDe).not.toHaveBeenCalled();
    expect(x.repo.cambiar).toHaveBeenCalledWith(7, 1, {
      contacto_nombre: 'Ana',
    });
  });

  it('responde por el mismo número, y reconoce por el teléfono', async () => {
    const x = armar({ canal, chat });
    await x.servicio.responder(7, USUARIO, 'Hola');
    expect(x.meta.enviarWhatsapp).toHaveBeenCalledWith(
      'llave-de-la-pagina',
      'NUM',
      '56911112222',
      'Hola',
    );
    expect(x.meta.enviar).not.toHaveBeenCalled();
    await x.servicio.cliente(7, USUARIO);
    expect(x.clienteDelChat.ficha).toHaveBeenCalledWith(
      USUARIO,
      chat,
      [5],
      '+56911112222',
    );
  });

  it('lo corregido desde el teléfono cambia el mensaje; si no está, se guarda', async () => {
    const x = armar({ canal });
    const corrige = de(
      {
        message_echoes: [
          {
            to: '56911112222',
            id: 'e2',
            type: 'edit',
            edit: {
              original_message_id: 'e1',
              message: { type: 'text', text: { body: 'Son $60.000' } },
            },
          },
        ],
      },
      'smb_message_echoes',
    );
    await x.llega(corrige);
    expect(x.repo.corregir).toHaveBeenCalledWith(
      expect.objectContaining({ id: 5 }),
      expect.objectContaining({ id: 'e1', texto: 'Son $60.000' }),
    );
    expect(x.repo.recibir).not.toHaveBeenCalled();
    x.repo.corregir.mockResolvedValue(false);
    await x.llega(corrige);
    expect(x.repo.recibir).toHaveBeenCalledTimes(1);
  });

  it('si WhatsApp avisa que no llegó, se dice por qué', async () => {
    const x = armar({ canal });
    await x.llega(
      de({
        statuses: [{ id: 'w9', status: 'failed', errors: [{ code: 131047 }] }],
      }),
    );
    expect(x.repo.noLlego).toHaveBeenCalledWith(
      expect.objectContaining({ id: 5 }),
      'w9',
      expect.stringContaining('24 horas'),
    );
  });

  it('conecta cifrando la llave; si otro sistema cambió, lo avisa', async () => {
    const x = armar({ canal });
    x.meta.suscribirWhatsapp.mockResolvedValue(false);
    await x.servicio.conectarWhatsapp(USUARIO, datos);
    expect(x.repo.guardarCanal).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: 'whatsapp',
        id_externo: 'NUM',
        ultimo_error: expect.stringContaining('Aloha') as string,
      }),
    );
    expect(JSON.stringify(x.repo.guardarCanal.mock.calls)).not.toContain(
      datos.llave,
    );
  });

  it('uno nuevo nace privado; al reconectar se respeta lo elegido', async () => {
    const ya = armar({ canal });
    await ya.servicio.conectarWhatsapp(USUARIO, datos);
    expect(ya.repo.guardarCanal).toHaveBeenCalledWith(
      expect.not.objectContaining({ solo_para: expect.anything() as unknown }),
    );
    const nuevo = armar({ canal });
    nuevo.repo.canalDe.mockResolvedValue(null);
    await nuevo.servicio.conectarWhatsapp(USUARIO, datos);
    await nuevo.servicio.conectar(USUARIO, datos.llave);
    expect(
      nuevo.repo.guardarCanal.mock.calls.map(([c]) => (c as Canal).solo_para),
    ).toEqual([['u1'], ['u1'], ['u1']]);
  });

  it('uno que funciona solo en el teléfono no se toca', async () => {
    const x = armar({ canal });
    x.meta.numeroDeWhatsapp.mockResolvedValue({
      id: 'NUM',
      nombre: 'X',
      soloTelefono: true,
    });
    await expect(x.servicio.conectarWhatsapp(USUARIO, datos)).rejects.toThrow(
      'solo en el teléfono',
    );
    expect(x.meta.suscribirWhatsapp).not.toHaveBeenCalled();
  });

  it('un número de otra cuenta o de otra empresa no se conecta', async () => {
    const x = armar({ canal });
    x.meta.numeroDeWhatsapp.mockResolvedValue(null);
    await expect(x.servicio.conectarWhatsapp(USUARIO, datos)).rejects.toThrow(
      'no es de esa cuenta',
    );
    const y = armar({ canal: { ...canal, company_id: 2 } });
    await expect(y.servicio.conectarWhatsapp(USUARIO, datos)).rejects.toThrow(
      'otra empresa',
    );
    expect(y.meta.suscribirWhatsapp).not.toHaveBeenCalled();
  });
});
