import { PinoLogger } from 'nestjs-pino';
import { SupabaseService } from 'src/supabase/supabase.service';
import { mockPinoLogger } from '../../testing/mocks';
import { IDS_POR_TANDA, PaymentsRepository } from '../payments.repository';

/**
 * LAS CUOTAS EN TANDAS (19-12-2026). El Dashboard en «Último año» pedía
 * las cuotas de unas 500 cotizaciones en una sola consulta; la dirección
 * pasaba el largo que acepta la base, la consulta se rechazaba y el panel
 * mostraba Cobrado y Por cobrar vacíos.
 */
const armarCliente = (fallaEnLaTanda?: number) => {
  const tandas: string[][] = [];
  const client = {
    from: jest.fn(() => {
      let ids: string[] = [];
      const cadena: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'in', 'order']) {
        cadena[m] = jest.fn((campo: unknown, valor: unknown) => {
          if (m === 'in' && campo === 'quotation_id') ids = valor as string[];
          return cadena;
        });
      }
      cadena.then = (resolver: (v: unknown) => void) => {
        tandas.push(ids);
        const n = tandas.length;
        resolver(
          n === fallaEnLaTanda
            ? { data: null, error: { message: 'URI too long' } }
            : {
                data: ids.map((id, i) => ({
                  id: `p-${id}`,
                  quotation_id: id,
                  payment_number: i + 1,
                })),
                error: null,
              },
        );
      };
      return cadena;
    }),
  };
  const repo = new PaymentsRepository(
    { client } as unknown as SupabaseService,
    mockPinoLogger() as unknown as PinoLogger,
  );
  return { repo, tandas };
};

const ids = (n: number) => Array.from({ length: n }, (_, i) => `q-${i}`);

describe('Cuotas de muchas cotizaciones: se piden en tandas', () => {
  it('con pocas cotizaciones va una sola consulta', async () => {
    const { repo, tandas } = armarCliente();
    const { data } = await repo.findAllPaymentsFromQuotation(ids(10), 1);
    expect(tandas).toHaveLength(1);
    expect(data).toHaveLength(10);
  });

  it('con 500 cotizaciones van tandas que no pasan el tope y trae todas', async () => {
    const { repo, tandas } = armarCliente();
    const { data, error } = await repo.findAllPaymentsFromQuotation(
      ids(500),
      1,
    );
    expect(error).toBeNull();
    expect(tandas.length).toBe(Math.ceil(500 / IDS_POR_TANDA));
    expect(tandas.every((t) => t.length <= IDS_POR_TANDA)).toBe(true);
    expect(new Set(data!.map((p) => p.quotation_id)).size).toBe(500);
  });

  it('si una tanda falla, devuelve el error y no una lista a medias', async () => {
    const { repo } = armarCliente(2);
    const { data, error } = await repo.findAllPaymentsFromQuotation(
      ids(500),
      1,
    );
    expect(data).toBeNull();
    expect(error).not.toBeNull();
  });
});
