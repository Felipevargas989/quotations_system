import { createHmac } from 'crypto';
import { ConversacionesService } from '../conversaciones.service';
import {
  ErrorDeMeta,
  FALTAN_LOS_AVISOS,
  MetaClient,
} from '../meta/meta.client';
import { SIN_AVISOS, USUARIO } from './piezas';

// La llave que genera la app de Meta trae solo `pages_messaging`: no deja
// leer la página ni activar los avisos (doc 28 §37, 24-12-2026).

const responde = (...r: [number, unknown][]) => {
  const f = jest.spyOn(globalThis, 'fetch');
  r.forEach(([status, x]) =>
    f.mockResolvedValueOnce(Response.json(x, { status })),
  );
  return f;
};
const falla = (code: number): [number, unknown] => [400, { error: { code } }];
const deLaLlave = (o: object = {}): [number, unknown] => [
  200,
  {
    data: {
      type: 'PAGE',
      is_valid: true,
      profile_id: 'PAG',
      scopes: ['pages_messaging', 'public_profile'],
      ...o,
    },
  },
];
afterEach(() => jest.restoreAllMocks());

describe('la llave que solo trae mensajes', () => {
  it('dice de qué página es, sin ir en la dirección', async () => {
    const f = responde(falla(100), deLaLlave());
    expect(await new MetaClient().pagina('llave-x')).toEqual({
      id: 'PAG',
      nombre: 'Página de Facebook',
      llave: 'llave-x',
      instagram: null,
    });
    expect(f.mock.calls.map(([url]) => url as string).join()).not.toContain(
      'llave-x',
    );
  });

  it('no acepta la de la app, la vencida ni la que no tiene mensajes', async () => {
    for (const o of [
      { type: 'APP' },
      { is_valid: false },
      { scopes: ['public_profile'] },
    ]) {
      responde(falla(100), deLaLlave(o));
      await expect(new MetaClient().pagina('k')).rejects.toThrow(ErrorDeMeta);
    }
  });

  it('una llave vencida no se vuelve a preguntar', async () => {
    const f = responde(falla(190));
    await expect(new MetaClient().pagina('k')).rejects.toThrow('venció');
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('sin permiso para activar los avisos lo dice; otra falla sí corta', async () => {
    const meta = new MetaClient();
    responde([200, { success: true }]);
    expect(await meta.suscribir('k', 'PAG')).toBe(true);
    responde(falla(200));
    expect(await meta.suscribir('k', 'PAG')).toBe(false);
    responde(falla(190));
    await expect(meta.suscribir('k', 'PAG')).rejects.toThrow(ErrorDeMeta);
  });
});

describe('la llave del usuario del sistema y su Instagram', () => {
  const pagina = {
    id: 'PAG',
    name: 'Complejo',
    access_token: 'de-la-pagina',
    instagram_business_account: { id: 'IG', username: 'complejo' },
  };

  it('trae la llave de su página; con dos páginas no elige', async () => {
    const usuario = deLaLlave({ type: 'SYSTEM_USER', profile_id: undefined });
    responde(falla(100), usuario, [200, { data: [pagina] }]);
    expect(await new MetaClient().pagina('k')).toEqual({
      id: 'PAG',
      nombre: 'Complejo',
      llave: 'de-la-pagina',
      instagram: { id: 'IG', nombre: '@complejo' },
      soloInstagram: true,
    });
    responde(falla(100), usuario, [200, { data: [pagina, pagina] }]);
    await expect(new MetaClient().pagina('k')).rejects.toThrow('sola página');
  });

  it('activa los avisos en la misma dirección de la página, una vez', async () => {
    const meta = new MetaClient();
    const dePagina = { object: 'page', callback_url: 'https://e/meta' };
    let f = responde([200, { data: [dePagina] }], [200, { success: true }]);
    expect(await meta.activarAvisosDeInstagram('A', 's', 'p')).toBe(true);
    expect(JSON.parse(f.mock.calls[1][1]?.body as string)).toMatchObject({
      object: 'instagram',
      callback_url: 'https://e/meta',
      fields: ['messages', 'messaging_seen'],
    });
    jest.restoreAllMocks();
    f = responde([
      200,
      {
        data: [
          { object: 'instagram', active: true, fields: [{ name: 'messages' }] },
        ],
      },
    ]);
    expect(await meta.activarAvisosDeInstagram('A', 's', 'p')).toBe(true);
    expect(f).toHaveBeenCalledTimes(1);
    responde(falla(200));
    expect(await meta.activarAvisosDeInstagram('A', 's', 'p')).toBe(false);
  });
});

describe('en la bandeja', () => {
  const armar = (canal: object | null, pagina: object = {}) => {
    const repo = {
      canalDe: jest.fn().mockResolvedValue(canal),
      canales: jest.fn().mockResolvedValue([]),
      guardarCanal: jest.fn(),
      cambiarCanal: jest.fn(),
      recibir: jest.fn().mockResolvedValue({ nuevo: false }),
    };
    const nada = {} as never;
    const servicio = new ConversacionesService(
      {
        get: (k: string) => (k === 'META_APP_SECRET' ? 'secreto' : undefined),
      } as never,
      repo as never,
      {
        pagina: () =>
          Promise.resolve({
            id: 'PAG',
            nombre: 'Página',
            llave: 'k',
            instagram: null,
            ...pagina,
          }),
        suscribir: () => Promise.resolve(false),
        activarAvisosDeInstagram: () => Promise.resolve(true),
      } as never,
      {
        canalesQueVe: () => Promise.resolve([]),
        quienesVenElCanal: () => Promise.resolve([]),
      } as never,
      nada,
      nada,
      { setContext: jest.fn(), warn: jest.fn() } as never,
      nada,
      nada,
      nada,
      { conectar: jest.fn() } as never,
      nada,
      nada,
      nada,
      SIN_AVISOS,
    );
    return { repo, servicio };
  };

  it('conecta igual y deja dicho qué falta', async () => {
    const { repo, servicio } = armar(null);
    await servicio.conectar(USUARIO, 'llave');
    expect(repo.guardarCanal).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: 'messenger',
        solo_para: ['u1'],
        ultimo_error: FALTAN_LOS_AVISOS,
      }),
    );
  });

  it('la llave del usuario del sistema no cambia la de Facebook', async () => {
    const { repo, servicio } = armar(null, {
      soloInstagram: true,
      instagram: { id: 'IG', nombre: '@complejo' },
    });
    await servicio.conectar(USUARIO, 'llave');
    expect(repo.guardarCanal.mock.calls).toEqual([
      [expect.objectContaining({ tipo: 'instagram', id_externo: 'IG' })],
    ]);

    const sin = armar(null, { soloInstagram: true });
    await expect(sin.servicio.conectar(USUARIO, 'llave')).rejects.toThrow(
      'llave de Messenger',
    );
    expect(sin.repo.guardarCanal).not.toHaveBeenCalled();
  });

  it.each([
    [FALTAN_LOS_AVISOS, 1],
    ['Otro problema', 0],
  ])('el primer mensaje quita solo ese aviso', async (ultimo_error, veces) => {
    const { repo, servicio } = armar({
      id: 5,
      company_id: 1,
      activo: true,
      ultimo_error,
    });
    const b = Buffer.from(
      JSON.stringify({
        object: 'page',
        entry: [
          {
            id: 'PAG',
            messaging: [
              {
                sender: { id: 'CLI' },
                recipient: { id: 'PAG' },
                timestamp: 1_797_800_000_000,
                message: { mid: 'm1', text: 'Hola' },
              },
            ],
          },
        ],
      }),
    );
    const firma = createHmac('sha256', 'secreto').update(b).digest('hex');
    await servicio.recibir(b, `sha256=${firma}`);
    expect(repo.recibir).toHaveBeenCalled();
    expect(repo.cambiarCanal).toHaveBeenCalledTimes(veces);
  });
});
