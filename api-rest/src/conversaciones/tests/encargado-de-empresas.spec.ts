import { mockPinoLogger } from '../../testing/mocks';
import { cambiosDelCanal } from '../configurar-canal';
import type { Canal } from '../conversaciones.repository';
import { EncargadoDeEmpresas } from '../sola/encargado-de-empresas';

const armar = (ven: { id: string; nombre: string }[] | Error) => {
  const chats = { tomarSiEstaLibre: jest.fn().mockResolvedValue(undefined) };
  const permisos = {
    quienesVenElCanal: jest.fn(() =>
      ven instanceof Error ? Promise.reject(ven) : Promise.resolve(ven),
    ),
  };
  return {
    chats,
    servicio: new EncargadoDeEmpresas(
      chats as never,
      permisos as never,
      mockPinoLogger() as never,
    ),
  };
};
const canal = (empresas_a: string | null) => ({ id: 1, empresas_a }) as Canal;
const CAMILA = { id: 'c', nombre: 'Camila' };

describe('a quién le quedan las empresas (doc 28 §75)', () => {
  it('a la persona elegida en el canal, si nadie lo tenía', async () => {
    const x = armar([CAMILA]);
    await x.servicio.asignar(1, canal('c'), 7);
    expect(x.chats.tomarSiEstaLibre).toHaveBeenCalledWith(7, 1, CAMILA);
  });

  it('sin elegir, o si ya no ve el canal o falla, queda sin asignar', async () => {
    const sin = armar([CAMILA]);
    await sin.servicio.asignar(1, canal(null), 7);
    const fuera = armar([]);
    await fuera.servicio.asignar(1, canal('c'), 7);
    const falla = armar(new Error('x'));
    await falla.servicio.asignar(1, canal('c'), 7);
    for (const x of [sin, fuera, falla])
      expect(x.chats.tomarSiEstaLibre).not.toHaveBeenCalled();
  });

  it('se elige solo a quien ve el canal, y se puede quitar', () => {
    const puede = { reservar: false, cotizar: false, aCargo: [CAMILA] };
    const cambiar = (empresas_a: string | null) =>
      cambiosDelCanal({ tipo: 'whatsapp' }, { empresas_a }, puede);
    expect(cambiar('c')).toEqual({ empresas_a: 'c' });
    expect(cambiar(null)).toEqual({ empresas_a: null });
    expect(() => cambiar('otra')).toThrow('no ve este canal');
  });
});
