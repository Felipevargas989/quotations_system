import { mensajesDelAviso } from '../meta/entrada';
import { MetaClient } from '../meta/meta.client';
import { fallosDeWhatsapp } from '../meta/whatsapp';

// WHATSAPP (doc 28 §27). Lo que no puede fallar: leer bien lo que llega,
// responder al que escribió y no cortarle la conexión a Aloha.
const aviso = (value: Record<string, unknown>, field = 'messages') => ({
  object: 'whatsapp_business_account',
  entry: [
    {
      id: 'CUENTA',
      changes: [
        {
          field,
          value: {
            metadata: { phone_number_id: 'NUM' },
            contacts: [
              { profile: { name: 'Ana Prueba' }, wa_id: '56911112222' },
            ],
            ...value,
          },
        },
      ],
    },
  ],
});
const llega = (m: Record<string, unknown>) =>
  mensajesDelAviso(
    aviso({
      messages: [
        { id: 'w1', from: '56911112222', timestamp: '1797800000', ...m },
      ],
    }),
  );

describe('leer un aviso de WhatsApp', () => {
  it('un texto, con su nombre y la hora en segundos', () => {
    expect(llega({ type: 'text', text: { body: 'Hola' } })).toEqual([
      {
        canal: 'whatsapp',
        cuenta: 'NUM',
        contacto: '56911112222',
        nombre: 'Ana Prueba',
        id: 'w1',
        sentido: 'entra',
        texto: 'Hola',
        adjuntos: [],
        enviadoEn: new Date(1_797_800_000_000).toISOString(),
        borrado: false,
        app: null,
      },
    ]);
  });

  it('una foto con su texto, un documento, un botón y una ubicación', () => {
    expect(
      llega({ type: 'image', image: { id: 'f1', caption: 'Mira' } })[0],
    ).toMatchObject({
      texto: 'Mira',
      adjuntos: [{ tipo: 'image', url: null, id: 'f1' }],
    });
    expect(
      llega({ type: 'document', document: { id: 'd1' } })[0].adjuntos[0].tipo,
    ).toBe('file');
    expect(
      llega({
        type: 'interactive',
        interactive: { type: 'button_reply', button_reply: { title: 'Sí' } },
      })[0].texto,
    ).toBe('Sí');
    expect(
      llega({
        type: 'location',
        location: { latitude: -36.7, longitude: -72.4 },
      })[0].texto,
    ).toBe('Ubicación: https://maps.google.com/?q=-36.7,-72.4');
  });

  it('una reacción no es un mensaje; lo que no se sabe leer, se avisa', () => {
    expect(llega({ type: 'reaction', reaction: { emoji: '👍' } })).toEqual([]);
    expect(llega({ type: 'unsupported' })[0]).toMatchObject({
      texto: null,
      adjuntos: [{ tipo: 'otro' }],
    });
    expect(mensajesDelAviso(aviso({ messages: [{}] }))).toEqual([]);
    expect(mensajesDelAviso(aviso({ messages: [{}] }, 'otro'))).toEqual([]);
  });

  it('quien oculta su teléfono llega con su otro identificador', () => {
    expect(
      llega({
        from: undefined,
        from_user_id: 'CL.123',
        type: 'text',
        text: { body: 'x' },
      })[0].contacto,
    ).toBe('CL.123');
  });

  const sale = (m: Record<string, unknown>, campo = 'smb_message_echoes') =>
    mensajesDelAviso(
      aviso(
        {
          contacts: [{ wa_id: '56911112222', user_id: 'CL.1' }],
          message_echoes: [
            { from: '56900000000', to: '+56911112222', id: 'e1', ...m },
          ],
        },
        campo,
      ),
    );

  it('lo que se contesta desde el teléfono sale, al chat del cliente', () => {
    const dice = { type: 'text', text: { body: 'Sí, hay cabaña' } };
    for (const campo of ['smb_message_echoes', 'message_echoes'])
      expect(sale(dice, campo)).toEqual([
        expect.objectContaining({
          sentido: 'sale',
          contacto: '56911112222',
          id: 'e1',
          texto: 'Sí, hay cabaña',
          nombre: null,
        }),
      ]);
    expect(
      sale({ ...dice, to: undefined, to_user_id: 'CL.1' })[0],
    ).toMatchObject({ contacto: 'CL.1' });
  });

  it('borrar o corregir desde el teléfono apunta al mensaje original', () => {
    expect(
      sale({ type: 'revoke', revoke: { original_message_id: 'o1' } })[0],
    ).toMatchObject({ id: 'o1', borrado: true, sentido: 'sale' });
    const edit = {
      original_message_id: 'o1',
      message: { type: 'text', text: { body: 'Son $60.000' } },
    };
    expect(sale({ type: 'edit', edit })[0]).toMatchObject({
      id: 'o1',
      editado: true,
      texto: 'Son $60.000',
    });
    // La del cliente entra como un mensaje nuevo.
    const [del] = llega({ type: 'edit', edit });
    expect(del).toMatchObject({
      id: 'w1',
      sentido: 'entra',
      texto: 'Corrigió su mensaje: Son $60.000',
    });
    expect(del.editado).toBeUndefined();
  });

  it('solo un estado «failed» es un fallo', () => {
    expect(
      fallosDeWhatsapp(
        aviso({
          statuses: [
            { id: 'a', status: 'read' },
            { id: 'b', status: 'failed', errors: [{ code: 131047 }] },
          ],
        }),
      ),
    ).toEqual([{ cuenta: 'NUM', id: 'b', codigo: 131047 }]);
  });
});

describe('hablar con WhatsApp', () => {
  const responde = (...r: unknown[]) => {
    const f = jest.spyOn(globalThis, 'fetch');
    r.forEach((x) => f.mockResolvedValueOnce(Response.json(x)));
    return f;
  };
  const cuerpo = (f: jest.SpyInstance, i = 0) =>
    JSON.parse(
      (f.mock.calls as [string, { body: string }][])[i][1].body,
    ) as Record<string, unknown>;
  const app = (id: string, override_callback_uri?: string) => ({
    whatsapp_business_api_data: { id },
    override_callback_uri,
  });
  afterEach(() => jest.restoreAllMocks());

  it('a un teléfono va en «to»; a quien lo oculta, en «recipient»', async () => {
    const ok = { messages: [{ id: 'w9' }] };
    const f = responde(ok, ok);
    const meta = new MetaClient();
    expect(await meta.enviarWhatsapp('k', 'NUM', '56911112222', 'Hola')).toBe(
      'w9',
    );
    await meta.enviarWhatsapp('k', 'NUM', 'CL.123', 'Hola');
    expect(cuerpo(f, 0)).toMatchObject({ to: '56911112222' });
    expect(cuerpo(f, 1)).toMatchObject({ recipient: 'CL.123' });
    expect(cuerpo(f, 1)).not.toHaveProperty('to');
  });

  it('se suma sin cambiar a los demás, y avisa si algo cambió', async () => {
    const meta = new MetaClient();
    const aloha = app('ALOHA', 'https://aloha');
    responde({ data: [aloha] }, {}, { data: [aloha, app('YO')] });
    expect(await meta.suscribirWhatsapp('k', 'CUENTA', 'YO')).toBe(true);
    responde({ data: [aloha] }, {}, { data: [app('ALOHA'), app('YO')] });
    expect(await meta.suscribirWhatsapp('k', 'CUENTA', 'YO')).toBe(false);
  });

  it('si ya estaba conectada, no toca nada', async () => {
    const f = responde({ data: [app('YO')] });
    expect(await new MetaClient().suscribirWhatsapp('k', 'CUENTA', 'YO')).toBe(
      true,
    );
    expect(f).toHaveBeenCalledTimes(1);
  });
});
