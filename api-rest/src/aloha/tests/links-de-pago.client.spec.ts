import { LinksDePagoClient } from '../links-de-pago.client';

const ID = '9d8f7a6b-5c4d-3e2f-1a0b-9c8d7e6f5a4b';
const URL_DEL_LINK = `https://checkout.aloha.co/s/${ID}`;
const responde = (status: number, data?: object) =>
  ({
    ok: status < 300,
    status,
    json: () => Promise.resolve({ data }),
  }) as Response;
const armar = (llave = 'k') =>
  new LinksDePagoClient({ get: () => llave } as never);

describe('anular un link de pago', () => {
  let pedir: jest.SpyInstance;
  beforeEach(() => {
    pedir = jest.spyOn(global, 'fetch');
  });
  afterEach(() => pedir.mockRestore());

  it('lo anula por el id de su dirección', async () => {
    pedir.mockResolvedValueOnce(responde(200));
    await expect(armar().anular(URL_DEL_LINK)).resolves.toBe('cancelled');
    expect(pedir).toHaveBeenCalledWith(
      `https://api.aloha.co/api/external/v1/payment-links/${ID}`,
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  it('si ya lo pagaron, lo dice', async () => {
    pedir
      .mockResolvedValueOnce(responde(422))
      .mockResolvedValueOnce(responde(200, { status: 'completed' }));
    await expect(armar().anular(URL_DEL_LINK)).resolves.toBe('completed');
  });

  it('con otro error, lanza', async () => {
    pedir.mockResolvedValueOnce(responde(403));
    await expect(armar().anular(URL_DEL_LINK)).rejects.toThrow('403');
  });

  it('sin llave o con otra dirección, no llama a nadie', async () => {
    await expect(armar('').anular(URL_DEL_LINK)).rejects.toThrow();
    await expect(armar().anular(`https://otro.cl/s/${ID}`)).rejects.toThrow();
    expect(pedir).not.toHaveBeenCalled();
  });
});
