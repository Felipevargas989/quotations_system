import { ChatsDeLaCotizacionService } from '../seguimiento/chats-de-la-cotizacion.service';
import { USUARIO } from './piezas';

const chat = (o: object = {}) => ({
  id: 7,
  canal_id: 2,
  client_id: null as string | null,
  contacto_nombre: 'Ana Soto',
  asunto: null,
  ultimo_mensaje: 'Gracias',
  ultimo_mensaje_en: '2026-12-25T10:00:00Z',
  ultimo_sentido: 'entra',
  cliente: null,
  ...o,
});

const armar = (
  o: { chats?: object[]; una?: object; cliente?: string | null } = {},
) => {
  const q = {
    id: 'q1',
    client_id: o.cliente === undefined ? 'c1' : o.cliente,
    client_contact_id: null,
    contact_name: 'Ana Soto',
    clients: {
      name: 'Ana',
      email: 'Ana@Example.com',
      phone: '9 1234 5678',
      client_contacts: [],
    },
  };
  const repo = {
    suyos: jest.fn().mockResolvedValue(o.chats ?? [chat()]),
    buscar: jest.fn().mockResolvedValue(o.chats ?? [chat()]),
    vincular: jest.fn().mockResolvedValue(true),
    cuantasCotizaciones: jest.fn().mockResolvedValue(2),
  };
  const canales = [
    { id: 2, tipo: 'messenger' },
    { id: 3, tipo: 'prueba' },
    { id: 9, tipo: 'correo' },
  ];
  const alcance = { exigirElTipo: jest.fn().mockResolvedValue(undefined) };
  const servicio = new ChatsDeLaCotizacionService(
    repo as never,
    { cotizacion: () => Promise.resolve(q) } as never,
    {
      canales: () => Promise.resolve(canales),
      una: () => Promise.resolve(o.una ?? chat()),
    } as never,
    // El buzón 9 no es para esta persona.
    {
      canalesQueVe: (_u: unknown, todos: { id: number }[]) =>
        Promise.resolve(todos.filter((c) => c.id !== 9)),
    } as never,
    alcance as never,
  );
  return { servicio, repo, alcance };
};

describe('los chats de una cotización', () => {
  const antes = { ...process.env };
  afterEach(() => {
    process.env = { ...antes };
  });

  it('los busca por cliente, teléfono y correo, en los canales que ve', async () => {
    const { servicio, repo, alcance } = armar({
      chats: [
        chat(),
        chat({ id: 8, ultimo_mensaje_en: '2026-12-28T10:00:00Z' }),
        chat({ id: 9, canal_id: 9 }),
      ],
    });
    const r = await servicio.lista(USUARIO, 'q1');
    expect(alcance.exigirElTipo).toHaveBeenCalledWith(USUARIO, 'q1');
    expect(repo.suyos).toHaveBeenCalledWith(1, [2, 3], {
      cotizacion: 'q1',
      cliente: 'c1',
      telefono: '56912345678',
      correos: ['ana@example.com'],
    });
    expect(r.chats.map((c) => [c.id, c.canal])).toEqual([
      [8, 'messenger'],
      [7, 'messenger'],
    ]);
    expect(r.cotizaciones_del_cliente).toBe(2);
  });

  it('en producción no salen los ensayos de Bela', async () => {
    process.env.RAILWAY_SERVICE_NAME = 'api-rest';
    delete process.env.EMAILS_SILENCED;
    const { servicio, repo } = armar();
    await servicio.lista(USUARIO, 'q1');
    expect(repo.suyos).toHaveBeenCalledWith(1, [2], expect.anything());
  });

  it('al buscar, dice de quién es el que ya tiene otro cliente', async () => {
    const { servicio, repo } = armar({
      chats: [
        chat(),
        chat({ id: 8, client_id: 'c2', cliente: { name: 'Otra' } }),
        chat({ id: 10, client_id: 'c1' }),
      ],
    });
    const r = await servicio.buscar(USUARIO, 'q1', ' ana ');
    expect(r.map((c) => [c.id, c.es_de])).toEqual([
      [7, null],
      [8, 'Otra'],
    ]);
    expect(await servicio.buscar(USUARIO, 'q1', 'an')).toEqual([]);
    expect(repo.buscar).toHaveBeenCalledTimes(1);
  });

  it('vincula el chat al cliente de la cotización', async () => {
    const { servicio, repo } = armar();
    await servicio.vincular(USUARIO, 'q1', 7);
    expect(repo.vincular).toHaveBeenCalledWith(1, 7, 'c1');
  });

  it.each([
    ['ya es de otro cliente', { una: chat({ client_id: 'c2' }) }],
    ['es de un canal que no ve', { una: chat({ canal_id: 9 }) }],
    ['la cotización no tiene cliente', { cliente: null }],
  ])('no lo vincula si %s', async (_, o) => {
    const { servicio, repo } = armar(o);
    await expect(servicio.vincular(USUARIO, 'q1', 7)).rejects.toThrow();
    expect(repo.vincular).not.toHaveBeenCalled();
  });
});
