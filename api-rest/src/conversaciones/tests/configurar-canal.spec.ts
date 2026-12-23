import { veElCanal } from 'src/auth/permisos';
import type { User } from 'src/users/entities/user.entity';
import { mockPinoLogger } from '../../testing/mocks';
import type { Canal } from '../conversaciones.repository';
import { ConversacionesService } from '../conversaciones.service';

const USUARIO = {
  id: 'u1',
  company_id: 1,
  full_name: 'Persona de Prueba',
  role: 'administrador',
} as User;

const armar = (o: { canal?: Partial<Canal> } = {}) => {
  const canal = {
    id: 5,
    company_id: 1,
    tipo: 'whatsapp',
    nombre: 'WhatsApp',
    activo: true,
    solo_para: null,
    belia: 'sugiere',
    cuando: 'siempre',
    reserva_sola: false,
    ...o.canal,
  } as Canal;
  const repo = {
    canales: jest.fn().mockResolvedValue([canal]),
    cambiarCanal: jest.fn().mockResolvedValue(true),
    una: jest.fn().mockResolvedValue({ id: 7, canal_id: 5, estado: 'persona' }),
    cambiar: jest.fn(),
    tomarSiEstaLibre: jest.fn(),
  };
  const nada = {} as never;
  const servicio = new ConversacionesService(
    { get: () => undefined } as never,
    repo as never,
    nada,
    {
      canalesQueVe: (u: User, canales: Canal[]) =>
        Promise.resolve(canales.filter((c) => veElCanal(u, c))),
    } as never,
    nada,
    nada,
    mockPinoLogger() as never,
    nada,
    { puedeReservar: false } as never,
    nada,
    { conectar: jest.fn(), turno: jest.fn().mockResolvedValue(0) } as never,
  );
  return { servicio, repo };
};

describe('cómo atiende cada canal (doc 28 §31)', () => {
  it('guarda solo lo que cambia, y nunca de un canal que no ve', async () => {
    const x = armar();
    await x.servicio.configurar(5, USUARIO, { belia: 'sola', nombre: ' W2 ' });
    expect(x.repo.cambiarCanal).toHaveBeenCalledWith(5, 1, {
      belia: 'sola',
      nombre: 'W2',
    });
    const ajeno = armar({ canal: { solo_para: ['otra'] } });
    await expect(
      ajeno.servicio.configurar(5, USUARIO, { belia: 'sola' }),
    ).rejects.toThrow('no existe');
  });

  it('reservar sola no se prende si Aloha no está habilitado', async () => {
    const x = armar();
    await expect(
      x.servicio.configurar(5, USUARIO, { reserva_sola: true }),
    ).rejects.toThrow('Aloha');
    expect(x.repo.cambiarCanal).not.toHaveBeenCalled();
  });

  it('«Que siga BelIA» y «Lo tomo yo»', async () => {
    const x = armar();
    await x.servicio.cambiarEstado(7, USUARIO, 'belia');
    expect(x.repo.cambiar).toHaveBeenCalledWith(
      7,
      1,
      expect.objectContaining({ estado: 'belia', asignada_a: null }),
    );
    await x.servicio.cambiarEstado(7, USUARIO, 'persona');
    expect(x.repo.tomarSiEstaLibre).toHaveBeenCalledTimes(1);
    const recepcion = { ...USUARIO, role: 'recepcion' } as User;
    await expect(
      x.servicio.cambiarEstado(7, recepcion, 'belia'),
    ).rejects.toThrow('Canales');
  });
});
