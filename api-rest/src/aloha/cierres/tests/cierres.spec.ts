import { UserRole, type User } from 'src/users/entities/user.entity';
import { CierresDeCabanasService } from '../cierres.service';
import {
  camas,
  propuestaDeCabanas,
  sugerirCabanas,
  tieneAlojamiento,
  type TipoDeCabana,
} from '../propuesta';

/**
 * CERRAR CABAÑAS EN ALOHA (doc 26 §5.4; Felipe, 30-11-2026). El caso de la
 * maqueta: la C-447, 40 personas la noche del 14-12.
 */

const aloj = (day: number, people = 40) => ({
  day,
  people,
  category: 'Servicios de Ingreso',
  items: [{ nombre: 'Alojamiento temporada baja', quantity: 1 }],
});
const almuerzo = { day: 1, people: 40, category: 'Almuerzos', items: [] };

const TIPOS: TipoDeCabana[] = [
  { unit_id: 'u2', nombre: 'Cabaña para 2 Personas', capacidad: 2, libres: 2 },
  { unit_id: 'u4', nombre: 'Cabaña para 4 personas', capacidad: 4, libres: 6 },
  { unit_id: 'u6', nombre: 'Cabaña para 6 personas', capacidad: 6, libres: 6 },
];

describe('las noches son las del evento (Felipe, 13-12-2026)', () => {
  it('del 10 al 14: llega el 10 y sale el 14', () => {
    expect(
      propuestaDeCabanas(
        '2027-03-10T00:00:00+00:00',
        '2027-03-14T00:00:00+00:00',
        [aloj(1), aloj(2), aloj(4, 38)],
      ),
    ).toEqual({
      llegada: '2027-03-10',
      salida: '2027-03-14',
      noches: 4,
      personas: 40,
    });
  });

  it('de un solo día: esa noche', () => {
    for (const fin of [null, '2026-12-14'])
      expect(
        propuestaDeCabanas('2026-12-14', fin, [almuerzo, aloj(1)]),
      ).toEqual({
        llegada: '2026-12-14',
        salida: '2026-12-15',
        noches: 1,
        personas: 40,
      });
  });

  it('sin fecha no hay nada que cerrar; sin alojamiento, las personas', () => {
    expect(propuestaDeCabanas(null, null, [aloj(1)])).toBeNull();
    expect(propuestaDeCabanas('2026-12-14', null, [almuerzo])).toMatchObject({
      personas: 40,
    });
    expect(tieneAlojamiento([almuerzo])).toBe(false);
  });

  it('«Ticket Diario» no es alojamiento, aunque su categoría lo diga', () => {
    const ticket = {
      day: 1,
      people: 10,
      category: 'Servicios de alojamiento',
      items: [{ nombre: 'Ticket Diario', quantity: 1 }],
    };
    expect(tieneAlojamiento([ticket])).toBe(false);
  });

  it('también reconoce «Paseo hospedaje» por el nombre del ítem', () => {
    const paseo = {
      day: 1,
      people: 22,
      category: 'Paseos',
      items: [{ nombre: 'Paseo hospedaje full', quantity: 1 }],
    };
    expect(tieneAlojamiento([paseo])).toBe(true);
    expect(
      propuestaDeCabanas('2026-12-14', null, [almuerzo, paseo]),
    ).toMatchObject({ personas: 22 });
  });
});

describe('la sugerencia de cabañas', () => {
  it('las grandes primero hasta alcanzar las camas', () => {
    const s = sugerirCabanas(40, TIPOS);
    expect(s).toEqual({ u6: 6, u4: 1, u2: 0 });
    expect(camas(s, TIPOS)).toBe(40);
  });

  it('lo que sobra va a la más chica que alcance', () => {
    expect(sugerirCabanas(8, TIPOS)).toEqual({ u6: 1, u4: 0, u2: 1 });
  });

  it('nunca pide más de las libres', () => {
    const pocas = TIPOS.map((t) => ({ ...t, libres: 1 }));
    expect(camas(sugerirCabanas(40, pocas), pocas)).toBe(12);
  });
});

describe('cerrar y deshacer en Aloha', () => {
  const QID = '7b9f6c0e-1a2b-4c3d-8e9f-0a1b2c3d4e5f';
  const usuario = { id: 'u', company_id: 1, role: UserRole.ADMINISTRADOR };
  const armar = (activos: unknown[] = [], empresa = '1') => {
    const repo = {
      cotizacion: jest.fn(() =>
        Promise.resolve({
          id: QID,
          quotation_number: 447,
          event_date: '2026-12-14',
          event_end_date: null,
          cliente: 'Club Flor de Vida',
          casillas: [aloj(1)],
        }),
      ),
      deLaCotizacion: jest.fn(() => Promise.resolve(activos)),
      guardar: jest.fn(() => Promise.resolve()),
      cancelado: jest.fn(() => Promise.resolve()),
    };
    let n = 0;
    const cliente = {
      puedeCerrar: true,
      unidades: jest.fn(() =>
        Promise.resolve(
          TIPOS.map((t) => ({
            id: t.unit_id,
            name: t.nombre,
            max_adults: t.capacidad,
          })),
        ),
      ),
      libres: jest.fn(() =>
        Promise.resolve(
          TIPOS.map((t) => ({
            unit_id: t.unit_id,
            name: t.nombre,
            available: true,
            remaining_capacity: t.libres,
          })),
        ),
      ),
      cerrarCabana: jest.fn(() => {
        n++;
        return Promise.resolve({ id: `r${n}`, code: `VDSQ-0007${n}` });
      }),
      cancelarReserva: jest.fn(() => Promise.resolve({ id: 'x' })),
    };
    const config = { get: jest.fn(() => empresa) };
    const logger = { setContext: jest.fn(), info: jest.fn(), warn: jest.fn() };
    const servicio = new CierresDeCabanasService(
      repo as never,
      cliente as never,
      config as never,
      logger as never,
    );
    return { servicio, repo, cliente };
  };
  const dto = {
    llegada: '2026-12-14',
    salida: '2026-12-15',
    cantidades: [
      { unit_id: 'u6', cantidad: 3 },
      { unit_id: 'u4', cantidad: 6 },
    ],
  };

  it('el modal recibe la propuesta, lo libre y la sugerencia', async () => {
    const { servicio } = armar();
    const v = await servicio.ver(usuario as unknown as User, QID);
    expect(v).toMatchObject({
      conectado: true,
      propuesta: { llegada: '2026-12-14', personas: 40 },
      sugerencia: { u6: 6, u4: 1, u2: 0 },
    });
  });

  it('cierra una reserva por cabaña, a nombre del cliente con su C-', async () => {
    const { servicio, cliente, repo } = armar();
    const r = await servicio.cerrar(usuario as unknown as User, QID, dto);
    expect(cliente.cerrarCabana).toHaveBeenCalledTimes(9);
    expect(cliente.cerrarCabana).toHaveBeenCalledWith(
      expect.objectContaining({
        unitId: 'u6',
        adultos: 6,
        nombre: 'Club Flor de Vida',
        detalle: 'Eventia C-447',
      }),
    );
    expect(repo.guardar).toHaveBeenCalledTimes(9);
    expect(r.cerradas).toHaveLength(9);
  });

  it('con cabañas ya cerradas suma otras, sin repetir la llave', async () => {
    const { servicio, cliente } = armar([
      { id: 1, estado: 'cerrada' },
      { id: 2, estado: 'cancelada' },
    ]);
    await servicio.cerrar(usuario as unknown as User, QID, {
      ...dto,
      cantidades: [{ unit_id: 'u2', cantidad: 1 }],
    });
    expect(cliente.cerrarCabana).toHaveBeenCalledWith(
      expect.objectContaining({
        llaveUnica: `eventia-${QID}-u2-2026-12-14-2026-12-15-3`,
      }),
    );
  });

  it('no cierra más de lo libre', async () => {
    const { servicio } = armar();
    await expect(
      servicio.cerrar(usuario as unknown as User, QID, {
        ...dto,
        cantidades: [{ unit_id: 'u2', cantidad: 3 }],
      }),
    ).rejects.toThrow('Quedan 2');
  });

  it('si la fecha cambió con la ventana abierta, no cierra y avisa', async () => {
    const { servicio, cliente } = armar();
    await expect(
      servicio.cerrar(usuario as unknown as User, QID, {
        ...dto,
        salida: '2026-12-16',
      }),
    ).rejects.toThrow('Vuelve a abrir la ventana');
    expect(cliente.cerrarCabana).not.toHaveBeenCalled();
  });

  it('otra empresa no toca Aloha', async () => {
    const { servicio, cliente } = armar([], '99');
    await expect(
      servicio.cerrar(usuario as unknown as User, QID, dto),
    ).rejects.toThrow('no está conectado');
    expect(cliente.cerrarCabana).not.toHaveBeenCalled();
  });

  it('deshacer cancela en Aloha y deja la marca', async () => {
    const { servicio, cliente, repo } = armar([
      { id: 1, estado: 'cerrada', aloha_reserva_id: 'a' },
      { id: 2, estado: 'cancelada', aloha_reserva_id: 'b' },
    ]);
    const r = await servicio.deshacer(usuario as unknown as User, QID);
    expect(cliente.cancelarReserva).toHaveBeenCalledWith('a');
    expect(cliente.cancelarReserva).toHaveBeenCalledTimes(1);
    expect(repo.cancelado).toHaveBeenCalledWith(1, 1);
    expect(r).toMatchObject({ canceladas: 1, aviso: null });
  });

  it('sin alojamiento propone la noche del evento, sin abrirse al aceptar', async () => {
    const { servicio, repo } = armar();
    repo.cotizacion.mockResolvedValueOnce({
      id: QID,
      quotation_number: 447,
      event_date: '2026-12-14',
      event_end_date: null,
      cliente: 'Club Flor de Vida',
      casillas: [{ day: 1, people: 30, category: 'Desayuno', items: [] }],
    });
    const v = await servicio.ver(usuario as unknown as User, QID);
    expect(v).toMatchObject({
      desdeAlojamiento: false,
      propuesta: {
        llegada: '2026-12-14',
        salida: '2026-12-15',
        noches: 1,
        personas: 30,
      },
    });
  });

  it('el resumen cuenta las cerradas sin llamar a Aloha', async () => {
    const { servicio, cliente } = armar([
      { id: 1, estado: 'cerrada' },
      { id: 2, estado: 'cancelada' },
    ]);
    expect(await servicio.resumen(usuario as unknown as User, QID)).toEqual({
      conectado: true,
      conAlojamiento: true,
      cerradas: 1,
    });
    expect(cliente.unidades).not.toHaveBeenCalled();
  });

  it('liberar solas: cancela las cerradas y nunca lanza', async () => {
    const { servicio, cliente } = armar([
      { id: 1, estado: 'cerrada', aloha_reserva_id: 'a', codigo: 'VDSQ-1' },
      { id: 2, estado: 'cerrada', aloha_reserva_id: 'b', codigo: 'VDSQ-2' },
    ]);
    cliente.cancelarReserva.mockRejectedValueOnce(new Error('caída'));
    expect(await servicio.liberarSolas(1, QID)).toEqual({
      liberadas: ['VDSQ-2'],
      fallidas: 1,
    });
    expect(await armar().servicio.liberarSolas(1, QID)).toBeNull();
    expect(await armar([], '99').servicio.liberarSolas(1, QID)).toBeNull();
  });
});
