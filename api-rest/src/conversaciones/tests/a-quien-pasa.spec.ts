import { mockPinoLogger } from '../../testing/mocks';
import { cambiosDelCanal } from '../configurar-canal';
import type { Canal } from '../conversaciones.repository';
import { AQuienPasa } from '../sola/a-quien-pasa';

const RECEPCION = { id: 'r', nombre: 'Recepción' };
const CAMILA = { id: 'c', nombre: 'Camila' };

const armar = (ven: { id: string; nombre: string }[] | Error) => {
  const tomar = jest.fn().mockResolvedValue(undefined);
  const permisos = {
    quienesVenElCanal: jest.fn(() =>
      ven instanceof Error ? Promise.reject(ven) : Promise.resolve(ven),
    ),
  };
  return {
    tomar,
    servicio: new AQuienPasa(
      { tomarSiEstaLibre: tomar } as never,
      permisos as never,
      mockPinoLogger() as never,
    ),
  };
};
const canal = (o: Partial<Canal> = {}) =>
  ({ id: 1, empresas_a: 'c', pasa_a: 'r', ...o }) as Canal;

describe('a quién le pasa Bela un chat (doc 28 §75 y §83)', () => {
  it('lo que no puede resolver, a Recepción, si nadie lo tenía', async () => {
    const x = armar([CAMILA, RECEPCION]);
    await x.servicio.asignar(1, canal(), 7);
    expect(x.tomar).toHaveBeenCalledWith(7, 1, RECEPCION, undefined);
  });

  it('una empresa, a Camila, aunque ya la tuviera Recepción', async () => {
    const x = armar([CAMILA, RECEPCION]);
    await x.servicio.asignarEmpresa(1, canal(), 7);
    expect(x.tomar).toHaveBeenCalledWith(7, 1, CAMILA, 'r');
  });

  it('una empresa sin quien la vea queda en Recepción', async () => {
    const x = armar([RECEPCION]);
    await x.servicio.asignarEmpresa(1, canal(), 7);
    expect(x.tomar).toHaveBeenCalledWith(7, 1, RECEPCION, 'r');
  });

  it('sin elegir, o si ya no ve el canal o falla, queda sin asignar', async () => {
    const sin = armar([RECEPCION]);
    await sin.servicio.asignar(1, canal({ pasa_a: null }), 7);
    const fuera = armar([]);
    await fuera.servicio.asignar(1, canal(), 7);
    const falla = armar(new Error('x'));
    await falla.servicio.asignar(1, canal(), 7);
    for (const x of [sin, fuera, falla]) expect(x.tomar).not.toHaveBeenCalled();
  });

  it.each(['empresas_a', 'pasa_a'] as const)(
    '%s: solo quien ve el canal, y se puede quitar',
    (campo) => {
      const puede = { reservar: false, cotizar: false, aCargo: [CAMILA] };
      const cambiar = (id: string | null) =>
        cambiosDelCanal({ tipo: 'whatsapp' }, { [campo]: id }, puede);
      expect(cambiar('c')).toEqual({ [campo]: 'c' });
      expect(cambiar(null)).toEqual({ [campo]: null });
      expect(() => cambiar('otra')).toThrow('no ve este canal');
    },
  );
});
