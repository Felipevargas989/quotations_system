import { FirmasCortadasService } from '../generacion/firmas-cortadas.service';
import { armar } from './generacion-de-prueba';

// LA FIRMA QUE CORTÓ UN REINICIO SE VUELVE A LANZAR SOLA (01-12,
// 3904-1131-COT26: un despliegue a las 14:31 cortó la firma de Felipe a
// minutos del cierre).

const cortada = {
  id: 164,
  company_id: 1,
  oportunidad_id: 23221,
  parametros: { adjuntos: [996] },
  pedido_por: 'perfil-1',
};

const logger = {
  setContext: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
} as never;

const elReintento = (repo: unknown, servicio: unknown) =>
  new FirmasCortadasService(repo as never, servicio as never, logger);

const conElReintento = (repo: Record<string, unknown>, tomada = true) =>
  Object.assign(repo, {
    firmasCortadas: jest.fn().mockResolvedValue([cortada]),
    tomarLaFirmaCortada: jest.fn().mockResolvedValue(tomada),
    cuentaDelPerfil: jest.fn().mockResolvedValue('cuenta-1'),
  });

describe('las firmas cortadas por un reinicio', () => {
  it('se vuelven a firmar con los mismos documentos y a nombre de quien la pidió', async () => {
    const { repo, servicio } = armar();
    conElReintento(repo);
    const firmar = jest
      .spyOn(servicio, 'firmar')
      .mockResolvedValue({ id: 166 } as never);
    expect(await elReintento(repo, servicio).reintentar()).toBe(1);
    expect(firmar).toHaveBeenCalledWith(1, 'cuenta-1', 23221, [996]);
  });

  it('si otro motor ya la tomó, no se firma dos veces', async () => {
    const { repo, servicio } = armar();
    conElReintento(repo, false);
    const firmar = jest.spyOn(servicio, 'firmar');
    expect(await elReintento(repo, servicio).reintentar()).toBe(0);
    expect(firmar).not.toHaveBeenCalled();
  });

  it('busca solo las de los últimos 30 minutos, de antes del encendido', async () => {
    const { repo, servicio } = armar();
    conElReintento(repo);
    jest.spyOn(servicio, 'firmar').mockResolvedValue({ id: 166 } as never);
    await elReintento(repo, servicio).reintentar(
      new Date('2026-12-01T18:00:00Z'),
    );
    const [desde] = (repo as unknown as { firmasCortadas: jest.Mock })
      .firmasCortadas.mock.calls[0] as [string, string];
    expect(desde).toBe('2026-12-01T17:30:00.000Z');
  });
});
