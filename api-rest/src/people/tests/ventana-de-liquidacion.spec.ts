import { CandadoDeNominaRepository } from '../candado-de-nomina.repository';
import { PeopleRepository } from '../people.repository';
import { baseEnMemoria, type Fila } from './base-en-memoria';

/**
 * LA VENTANA DE LIQUIDACIÓN NO SE CORTA (Felipe, 18-12-2026: «¿por qué
 * no me aparece el 10, 11, 12… para liquidar?»).
 *
 * «Días de staff» pedía todas las jornadas desde el primer día de la
 * historia: 2.260 filas, y la base entrega a lo más 2.000 por pedido, en
 * silencio. Todo lo posterior al 09-12 desaparecía de la pantalla.
 */
const armar = (tablas: Record<string, Fila[]>, tope: number) => {
  const supabase = baseEnMemoria(tablas, tope);
  const logger = { setContext: jest.fn(), info: jest.fn(), warn: jest.fn() };
  const candado = new CandadoDeNominaRepository(
    supabase as never,
    logger as never,
  );
  return new PeopleRepository(supabase as never, logger as never, candado);
};

const dia = (n: number) =>
  new Date(Date.UTC(2026, 7, 13 + n)).toISOString().slice(0, 10);

/** `n` jornadas de restaurante, de a 20 por día desde el 13-08. */
const jornadas = (n: number): Fila[] =>
  Array.from({ length: n }, (_, i) => ({
    id: i + 1,
    company_id: 1,
    quotation_id: null,
    day: dia(Math.floor(i / 20)),
  }));

describe('findStaffRange', () => {
  it('trae todas las filas aunque la base corte cada pedido en 1.000', async () => {
    const repo = armar({ event_staff: jornadas(2260) }, 1000);
    const filas = await repo.findStaffRange(1, '2026-08-01', '2026-12-31');
    expect(filas).toHaveLength(2260);
    expect(filas.at(-1)?.day).toBe(dia(112));
  });

  it('con menos de una página, un solo pedido basta', async () => {
    const repo = armar({ event_staff: jornadas(15) }, 1000);
    expect(
      await repo.findStaffRange(1, '2026-08-01', '2026-12-31'),
    ).toHaveLength(15);
  });
});

describe('diaMasViejoDeRestaurante', () => {
  it('devuelve el día pendiente más viejo, no el primero de la historia', async () => {
    const pozos: Fila[] = Array.from({ length: 100 }, (_, i) => ({
      id: i + 1,
      company_id: 1,
      day: dia(i),
      distributed_at: '2026-12-18T16:17:06Z',
    }));
    const repo = armar({ event_staff: jornadas(2260), tip_pools: pozos }, 1000);
    expect(await repo.diaMasViejoDeRestaurante(1)).toBe(dia(100));
  });

  it('un pozo sin repartir no resuelve el día', async () => {
    const repo = armar(
      {
        event_staff: jornadas(40),
        tip_pools: [
          { id: 1, company_id: 1, day: dia(0), distributed_at: null },
        ],
      },
      1000,
    );
    expect(await repo.diaMasViejoDeRestaurante(1)).toBe(dia(0));
  });

  it('con todo resuelto no hay día pendiente', async () => {
    const repo = armar(
      {
        event_staff: jornadas(20),
        tip_pools: [
          { id: 1, company_id: 1, day: dia(0), distributed_at: '2026-12-01' },
        ],
      },
      1000,
    );
    expect(await repo.diaMasViejoDeRestaurante(1)).toBeNull();
  });

  it('no mira los días de otra empresa', async () => {
    const ajenas = jornadas(20).map((f) => ({ ...f, company_id: 2 }));
    const repo = armar({ event_staff: ajenas, tip_pools: [] }, 1000);
    expect(await repo.diaMasViejoDeRestaurante(1)).toBeNull();
  });
});
