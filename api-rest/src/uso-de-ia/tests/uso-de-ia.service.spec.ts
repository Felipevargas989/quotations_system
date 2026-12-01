import { PinoLogger } from 'nestjs-pino';
import { UsoDeIaRepository } from '../uso-de-ia.repository';
import { UsoDeIaService, UsoParaAnotar } from '../uso-de-ia.service';

describe('UsoDeIaService', () => {
  const USO = {
    entrada: 1_200,
    salida: 800,
    escrituraCache: 9_000,
    lecturaCache: 30_000,
  };
  const PEDIDO: UsoParaAnotar = {
    companyId: 1,
    funcion: 'crear_cotizacion',
    modelo: 'claude-opus-5-5',
    quotationId: 'c0t1',
    uso: USO,
    costo: 0.0718,
  };

  const armar = (anotar = jest.fn().mockResolvedValue(undefined)) => {
    const logger = { setContext: jest.fn(), warn: jest.fn() };
    const servicio = new UsoDeIaService(
      { anotar } as unknown as UsoDeIaRepository,
      logger as unknown as PinoLogger,
    );
    return { servicio, anotar, logger };
  };

  it('anota la función, el modelo, la cotización, los tokens con la caché aparte y el costo, con la empresa', async () => {
    const { servicio, anotar } = armar();

    await servicio.anotar(PEDIDO);

    expect(anotar).toHaveBeenCalledWith({
      company_id: 1,
      funcion: 'crear_cotizacion',
      modelo: 'claude-opus-5-5',
      quotation_id: 'c0t1',
      tokens_entrada: 1_200,
      tokens_salida: 800,
      tokens_cache_escrita: 9_000,
      tokens_cache_leida: 30_000,
      costo_usd: 0.0718,
      segundos: null,
    });
  });

  it('cuenta los segundos desde que partió', async () => {
    const { servicio, anotar } = armar();

    await servicio.anotar({ ...PEDIDO, inicio: Date.now() - 12_400 });

    expect(anotar).toHaveBeenCalledWith(
      expect.objectContaining({ segundos: 12 }),
    );
  });

  it('si la IA no alcanzó a contestar (sin tokens), no anota', async () => {
    const { servicio, anotar } = armar();

    await servicio.anotar({
      ...PEDIDO,
      uso: { entrada: 0, salida: 0, escrituraCache: 0, lecturaCache: 0 },
    });

    expect(anotar).not.toHaveBeenCalled();
  });

  it('sin empresa no anota: una fila sin dueño no se podría sumar', async () => {
    const { servicio, anotar } = armar();

    await servicio.anotar({ ...PEDIDO, companyId: null });

    expect(anotar).not.toHaveBeenCalled();
  });

  it('si la base falla (la 228 sin aplicar), avisa en el registro y no lanza', async () => {
    const { servicio, logger } = armar(
      jest
        .fn()
        .mockRejectedValue(new Error('relation "uso_de_ia" does not exist')),
    );

    await expect(servicio.anotar(PEDIDO)).resolves.toBeUndefined();

    expect(logger.warn).toHaveBeenCalledWith(
      expect.stringContaining('no pude anotar el uso de IA (crear_cotizacion)'),
    );
  });
});
