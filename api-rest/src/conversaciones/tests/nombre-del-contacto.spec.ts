import type { Canal, Conversacion } from '../conversaciones.repository';
import { NombreDelContacto } from '../nombre-del-contacto';

const armar = () => {
  const repo = { cambiar: jest.fn() };
  const meta = { nombreDe: jest.fn().mockResolvedValue('Ana Soto') };
  const nombres = new NombreDelContacto(
    repo as never,
    meta as never,
    { llaveDe: () => 'k' } as never,
  );
  const abrir = (tipo: string, activo = true, chat: object = {}) =>
    nombres.alAbrir(
      { tipo, activo, company_id: 1 } as Canal,
      { id: 7, contacto_id_externo: 'CLI', ...chat } as Conversacion,
    );
  return { repo, meta, abrir };
};

describe('un chat que quedó sin nombre', () => {
  it('lo toma al abrirlo, y se pide una sola vez', async () => {
    const x = armar();
    await x.abrir('messenger');
    await x.abrir('messenger');
    expect(x.meta.nombreDe).toHaveBeenCalledTimes(1);
    expect(x.repo.cambiar).toHaveBeenCalledWith(7, 1, {
      contacto_nombre: 'Ana Soto',
    });
  });

  it('en WhatsApp, en un ensayo o desconectado no se pide', async () => {
    const x = armar();
    await x.abrir('whatsapp');
    await x.abrir('prueba');
    await x.abrir('messenger', false);
    expect(x.meta.nombreDe).not.toHaveBeenCalled();
  });

  it.each([
    ['Ana Soto', '2026-12-25', 0],
    ['@ana.soto', null, 0],
    ['@ana.soto', '2026-12-25', 1],
    ['.', null, 1],
  ])('con «%s» y su último mensaje %s', async (nombre, ultimo, veces) => {
    const x = armar();
    await x.abrir('instagram', true, {
      contacto_nombre: nombre,
      ultimo_del_cliente_en: ultimo,
    });
    expect(x.meta.nombreDe).toHaveBeenCalledTimes(veces);
  });

  it('si Meta falla, no corta a nadie', async () => {
    const x = armar();
    x.meta.nombreDe.mockRejectedValue(new Error('no'));
    await expect(x.abrir('messenger')).resolves.toBeUndefined();
    expect(x.repo.cambiar).not.toHaveBeenCalled();
  });
});
