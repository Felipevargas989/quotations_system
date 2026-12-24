import {
  CabanasDelCliente,
  estadiasDe,
  formasDelTelefono,
} from '../cabanas-del-cliente.service';

const reserva = (id: string, start_date: string) => ({
  id,
  label: `VDSQ-${id} · Ana`,
  unit: { id: 'u', label: 'Cabaña para 2  Personas' },
  start_date,
  end_date: '2027-01-12',
  nights: 2,
  status: { value: 'checked_out', label: 'Checked out' },
});
const HUESPEDES = [
  { id: 'g1', email: 'ana@ejemplo.cl', phone: '911112222' },
  { id: 'g2', email: null, phone: '+56 9 1111 2222' },
  { id: 'g3', email: 'mariana@ejemplo.cl', phone: '+56 9 3333 4444' },
];

const armar = (usa = true, conectado = true) => {
  const llamar = jest.fn((que: string, datos: Record<string, string>) =>
    Promise.resolve(
      que === 'list_guests'
        ? {
            items: HUESPEDES.filter((g) =>
              `${g.email ?? ''} ${g.phone}`.includes(datos.search),
            ),
          }
        : {
            bookings: {
              items: {
                g1: [reserva('1', '2026-01-10'), reserva('2', '2027-01-10')],
                g2: [reserva('2', '2027-01-10'), reserva('3', '2026-06-01')],
                g3: [reserva('9', '2026-07-01')],
              }[datos.guest_id],
            },
          },
    ),
  );
  const conector = {
    usaAloha: () => usa,
    conAloha: (_e: number, leer: (l: unknown) => unknown) =>
      Promise.resolve(conectado ? leer(llamar) : null),
  };
  const servicio = new CabanasDelCliente(
    conector as never,
    { get: () => 'p1' } as never,
  );
  return { servicio, llamar };
};

describe('las cabañas del cliente', () => {
  it('junta a la persona repetida, sin repetir reservas, la última primero', async () => {
    const { servicio } = armar();
    const r = await servicio.de(1, ['Ana@ejemplo.cl'], ['+56911112222']);
    expect(r?.map((e) => e.id)).toEqual(['2', '3', '1']);
  });

  it('un correo que solo contiene el texto no es la misma persona', async () => {
    const { servicio, llamar } = armar();
    await servicio.de(1, ['ana@ejemplo.cl'], []);
    expect(llamar).not.toHaveBeenCalledWith(
      'get_guest',
      expect.objectContaining({ guest_id: 'g3' }),
    );
  });

  it('sin correo ni teléfono no pregunta', async () => {
    const { servicio, llamar } = armar();
    expect(await servicio.de(1, [null], [undefined, '123'])).toEqual([]);
    expect(llamar).not.toHaveBeenCalled();
  });

  it('otra empresa no ve nada, y sin conexión avisa', async () => {
    const correo = ['ana@ejemplo.cl'];
    expect(await armar(false).servicio.de(2, correo, [])).toBeNull();
    await expect(armar(true, false).servicio.de(1, correo, [])).rejects.toThrow(
      'no está conectado',
    );
  });

  it('lee lo que manda Aloha y busca el teléfono con y sin espacios', () => {
    expect(
      estadiasDe({ bookings: { items: [reserva('1', '2027-01-10')] } }),
    ).toEqual([
      {
        id: '1',
        codigo: 'VDSQ-1',
        cabana: 'Cabaña para 2 Personas',
        llegada: '2027-01-10',
        salida: '2027-01-12',
        noches: 2,
        estado: 'checked_out',
      },
    ]);
    expect(formasDelTelefono('+56 9 1111 2222')).toEqual([
      '911112222',
      '9 1111 2222',
    ]);
  });
});
