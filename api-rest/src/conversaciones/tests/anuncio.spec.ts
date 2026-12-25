import type { Mensaje } from '../conversaciones.repository';
import { AnunciosSueltos } from '../meta/anuncio';
import { mensajesDelAviso } from '../meta/entrada';
import { MetaClient } from '../meta/meta.client';
import { conversacionParaBelia } from '../sugerencias/lo-que-sugiere';

const referral = {
  ad_id: '9',
  source: 'ADS',
  type: 'OPEN_THREAD',
  ads_context_data: { ad_title: 'Paseos', photo_url: 'https://x.fbcdn.net/a' },
};
const anuncio = {
  tipo: 'anuncio',
  titulo: 'Paseos',
  url: 'https://x.fbcdn.net/a',
};
const aviso = (evento: object) => ({
  object: 'page',
  entry: [
    {
      id: 'PAG',
      messaging: [
        { sender: { id: 'CLI' }, recipient: { id: 'PAG' }, ...evento },
      ],
    },
  ],
});
const lee = (s: AnunciosSueltos, evento: object) =>
  s.poner(aviso(evento), mensajesDelAviso(aviso(evento)));

describe('el anuncio que respondió', () => {
  it('viene dentro del mensaje', () => {
    const [m] = lee(new AnunciosSueltos(), {
      message: { mid: 'a', text: 'Hola', referral },
    });
    expect(m).toMatchObject({ texto: 'Hola', adjuntos: [anuncio] });
  });

  it('si llega solo, va con el mensaje siguiente y una sola vez', () => {
    const s = new AnunciosSueltos();
    expect(lee(s, { referral })).toEqual([]);
    const hola = (mid: string) => lee(s, { message: { mid, text: 'x' } })[0];
    expect(hola('a').adjuntos).toEqual([anuncio]);
    expect(hola('b').adjuntos).toEqual([]);
  });

  it('un producto o un enlace no es un anuncio', () => {
    for (const r of [{ product: { id: '1' } }, { source: 'SHORTLINK' }])
      expect(
        lee(new AnunciosSueltos(), { message: { mid: 'a', referral: r } })[0]
          .adjuntos,
      ).toEqual([]);
  });

  it('el de WhatsApp trae otra forma', () => {
    const [m] = mensajesDelAviso({
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            {
              field: 'messages',
              value: {
                metadata: { phone_number_id: 'NUM' },
                messages: [
                  {
                    id: 'w',
                    from: '56911111111',
                    type: 'text',
                    text: { body: 'Hola' },
                    referral: {
                      source_type: 'ad',
                      headline: 'Cabañas',
                      image_url: 'https://x.fbcdn.net/b',
                    },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    expect(m.adjuntos).toEqual([
      { tipo: 'anuncio', titulo: 'Cabañas', url: 'https://x.fbcdn.net/b' },
    ]);
  });

  it('BelIA lo lee como anuncio nuestro, no como archivo', () => {
    const m = {
      sentido: 'entra',
      estado: 'recibido',
      texto: 'Hola',
      adjuntos: [anuncio],
      enviado_en: '2026-12-24T04:00:00Z',
    } as unknown as Mensaje;
    const dice = conversacionParaBelia([m]);
    expect(dice).toContain('responde a nuestro anuncio «Paseos»');
    expect(dice).not.toContain('mandó');
  });

  it('la publicación que manda Instagram con el anuncio no es un archivo suyo', () => {
    const lee = (tipo: string) =>
      conversacionParaBelia([
        {
          sentido: 'entra',
          estado: 'recibido',
          texto: null,
          adjuntos: [{ tipo, url: null }],
          enviado_en: '2026-12-25T15:22:00Z',
        } as unknown as Mensaje,
      ]);
    expect(lee('ig_post')).toContain('[viene de una publicación]');
    expect(lee('ig_post')).not.toContain('mandó');
    expect(lee('file')).toContain('[mandó: archivo]');
  });
});

describe('el nombre en Messenger', () => {
  afterEach(() => jest.restoreAllMocks());
  it('sale de la conversación, el del cliente y no el de la página', async () => {
    const pide = jest.spyOn(global, 'fetch').mockResolvedValue(
      Response.json({
        data: [
          {
            participants: {
              data: [
                { id: 'PAG', name: 'La página' },
                { id: 'CLI', name: 'Ana Soto' },
              ],
            },
          },
        ],
      }),
    );
    expect(await new MetaClient().nombreDe('k', 'messenger', 'CLI')).toBe(
      'Ana Soto',
    );
    expect(pide.mock.calls[0][0]).toContain('/me/conversations?');
  });
});

describe('el nombre en Instagram', () => {
  afterEach(() => jest.restoreAllMocks());
  const con = (perfil: () => Response) =>
    jest.spyOn(global, 'fetch').mockImplementation((url) =>
      Promise.resolve(
        (url as string).includes('/me/conversations?')
          ? Response.json({
              data: [
                {
                  participants: {
                    data: [
                      { id: 'IG', username: 'valledelsol' },
                      { id: 'CLI', username: 'ana.soto' },
                    ],
                  },
                },
              ],
            })
          : perfil(),
      ),
    );
  it.each([
    ['su nombre', () => Response.json({ name: 'Ana Soto' }), 'Ana Soto'],
    ['«.» no dice nada', () => Response.json({ name: '.' }), '@ana.soto'],
    [
      'Meta lo niega si no nos ha escrito',
      () => Response.json({ error: { code: 230 } }, { status: 403 }),
      '@ana.soto',
    ],
  ])('%s', async (_, perfil, queda) => {
    con(perfil);
    expect(await new MetaClient().nombreDe('k', 'instagram', 'CLI')).toBe(
      queda,
    );
  });
});
