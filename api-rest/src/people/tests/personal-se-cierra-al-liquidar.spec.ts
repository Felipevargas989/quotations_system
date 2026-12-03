import { CandadoDeNominaRepository } from '../candado-de-nomina.repository';
import { PeopleRepository } from '../people.repository';
import type { PropinaRepartidaRepository } from '../propina-repartida.repository';
import { PropinaRepartidaService } from '../propina-repartida.service';
import { juntarCierres } from '../utils/candado-de-nomina';
import { baseEnMemoria, type Fila } from './base-en-memoria';

/**
 * TODO SE ACHURA CUANDO SE LIQUIDA (doc 10 §19, 03-12-2026). Felipe:
 * «el evento se liquida y se achura, el staff se liquida y se achura, el
 * personal de planta lo mismo, todo se achura cuando se liquida».
 *
 * Corre el candado y PeopleRepository de verdad contra una base en
 * memoria con los cuatro casos: un evento realizado sin liquidar (abierto),
 * un evento liquidado sin pagar (cerrado), un día de staff liquidado con
 * su planta (cerrado) y un día con solo un anticipo (abierto, salvo su
 * jornada).
 */

const EV_REALIZADO = 'aaaaaaaa-0000-0000-0000-000000000536';
const EV_LIQUIDADO = 'bbbbbbbb-0000-0000-0000-000000000423';
const DIA_LIQUIDADO = '2026-11-27';
const DIA_ANTICIPO = '2026-11-28';
const DIA_ABIERTO = '2026-11-29';

const MENSAJE_EVENTO =
  'Este evento ya se liquidó: no se puede agregar, cambiar ni sacar a nadie. Si hay que corregir algo, devuélvelo a Liquidación (Nómina → Liquidaciones por pagar).';
const MENSAJE_DIA = MENSAJE_EVENTO.replace('Este evento', 'Este día');

function armar() {
  const tablas: Record<string, Fila[]> = {
    payrolls: [
      { id: 30, company_id: 1, label: 'Anticipo · Ana', tipo: 'anticipo' },
    ],
    staff_sheets: [
      // El realizado sin liquidar tiene su ficha abierta («trabajado»).
      { id: 1, company_id: 1, quotation_id: EV_REALIZADO, closed_at: null },
      {
        id: 2,
        company_id: 1,
        quotation_id: EV_LIQUIDADO,
        closed_at: '2026-11-30T12:00:00Z',
      },
    ],
    tip_pools: [
      {
        id: 201,
        company_id: 1,
        quotation_id: null,
        day: DIA_LIQUIDADO,
        first_amount: 40000,
        second_amount: 0,
        distributed_at: '2026-11-30T12:00:00Z',
      },
      {
        id: 202,
        company_id: 1,
        quotation_id: null,
        day: DIA_ANTICIPO,
        first_amount: 0,
        second_amount: 0,
        distributed_at: null,
      },
      // El pozo de otra empresa, repartido, el mismo día abierto de la 1.
      {
        id: 299,
        company_id: 2,
        quotation_id: null,
        day: DIA_ABIERTO,
        first_amount: 0,
        second_amount: 0,
        distributed_at: '2026-11-30T12:00:00Z',
      },
    ],
    event_staff: [
      {
        id: 10,
        company_id: 1,
        quotation_id: EV_REALIZADO,
        day: '2026-11-24',
        person_id: 1,
        kind: 'freelance',
        amount: 30000,
        payroll_id: null,
        tip_payroll_id: null,
      },
      {
        id: 20,
        company_id: 1,
        quotation_id: EV_LIQUIDADO,
        day: '2026-11-26',
        person_id: 2,
        kind: 'freelance',
        amount: 30000,
        payroll_id: null,
        tip_payroll_id: null,
      },
      // Día liquidado: un freelance (staff) y una de planta.
      {
        id: 30,
        company_id: 1,
        quotation_id: null,
        day: DIA_LIQUIDADO,
        person_id: 3,
        kind: 'freelance',
        amount: 25000,
        payroll_id: null,
        tip_payroll_id: null,
      },
      {
        id: 31,
        company_id: 1,
        quotation_id: null,
        day: DIA_LIQUIDADO,
        person_id: 4,
        kind: 'planta',
        amount: null,
        payroll_id: null,
        tip_payroll_id: null,
      },
      // Día con un anticipo (nómina 30) y otra fila sin sello.
      {
        id: 40,
        company_id: 1,
        quotation_id: null,
        day: DIA_ANTICIPO,
        person_id: 5,
        kind: 'freelance',
        amount: 25000,
        payroll_id: 30,
        tip_payroll_id: null,
      },
      {
        id: 41,
        company_id: 1,
        quotation_id: null,
        day: DIA_ANTICIPO,
        person_id: 6,
        kind: 'planta',
        amount: null,
        payroll_id: null,
        tip_payroll_id: null,
      },
      {
        id: 50,
        company_id: 1,
        quotation_id: null,
        day: DIA_ABIERTO,
        person_id: 6,
        kind: 'planta',
        amount: null,
        payroll_id: null,
        tip_payroll_id: null,
      },
    ],
  };
  const supabase = baseEnMemoria(tablas);
  const logger = { setContext: jest.fn(), info: jest.fn(), warn: jest.fn() };
  const candado = new CandadoDeNominaRepository(
    supabase as never,
    logger as never,
  );
  const repo = new PeopleRepository(
    supabase as never,
    logger as never,
    candado,
  );
  return { tablas, candado, repo };
}

const alta = (quotation_id: string | null, day: string, person_id = 99) => ({
  company_id: 1,
  quotation_id,
  day,
  person_id,
  kind: 'freelance',
});

describe('el evento realizado y sin liquidar sigue abierto para el personal', () => {
  it('el candado lo deja agregar, cambiar y sacar (la confirmación la pide el servicio)', async () => {
    const { repo, tablas } = armar();
    await expect(
      repo.addStaff(alta(EV_REALIZADO, '2026-11-24')),
    ).resolves.toMatchObject({ person_id: 99 });
    await expect(
      repo.updateStaff(10, { starts_at: '10:00' }, 1),
    ).resolves.toBeDefined();
    await expect(repo.removeStaff(10, 1)).resolves.toMatchObject({ id: 10 });
    expect(tablas.event_staff.some((f) => f.id === 10)).toBe(false);
  });
});

describe('el evento liquidado se cierra aunque no esté pagado', () => {
  it('agregar, cambiar y sacar se rechazan con el mensaje de «devolver a Liquidación»', async () => {
    const { repo } = armar();
    await expect(
      repo.addStaff(alta(EV_LIQUIDADO, '2026-11-26')),
    ).rejects.toThrow(MENSAJE_EVENTO);
    await expect(repo.updateStaff(20, { amount: 40000 }, 1)).rejects.toThrow(
      MENSAJE_EVENTO,
    );
    await expect(repo.removeStaff(20, 1)).rejects.toThrow(MENSAJE_EVENTO);
    // Tampoco se mueve una fila abierta al evento liquidado.
    await expect(
      repo.updateStaff(10, { quotation_id: EV_LIQUIDADO }, 1),
    ).rejects.toThrow(MENSAJE_EVENTO);
  });

  it('devuelto a Liquidación (ficha sin cerrar) se vuelve a abrir', async () => {
    const { repo, tablas } = armar();
    tablas.staff_sheets[1].closed_at = null;
    await expect(
      repo.updateStaff(20, { amount: 40000 }, 1),
    ).resolves.toBeDefined();
  });
});

describe('el día de staff liquidado se cierra, con su planta', () => {
  it('agregar staff o planta, cambiar horas y sacar se rechazan', async () => {
    const { repo } = armar();
    await expect(repo.addStaff(alta(null, DIA_LIQUIDADO))).rejects.toThrow(
      MENSAJE_DIA,
    );
    await expect(repo.updateStaff(30, { ends_at: '22:00' }, 1)).rejects.toThrow(
      MENSAJE_DIA,
    );
    await expect(
      repo.updateStaff(31, { ajuste: 'descansa' }, 1),
    ).rejects.toThrow(MENSAJE_DIA);
    await expect(repo.removeStaff(31, 1)).rejects.toThrow(MENSAJE_DIA);
  });

  it('volver a repartir la propina sí pasa: es parte de liquidar y no está pagado', async () => {
    const { repo, candado } = armar();
    await expect(
      repo.updateStaff(30, { tip_amount: 40000, tip_pool_id: 201 }, 1),
    ).resolves.toBeDefined();
    const servicio = new PropinaRepartidaService(
      repo,
      {
        filasDelPozo: jest.fn().mockResolvedValue([]),
      } as unknown as PropinaRepartidaRepository,
      { setContext: jest.fn(), info: jest.fn() } as never,
      candado,
    );
    await expect(servicio.exigirPozoAbierto(201, 1)).resolves.toMatchObject({
      id: 201,
    });
  });

  it('en lote: la proyección no entra a un día liquidado; el invitado del reparto sí', async () => {
    const { repo } = armar();
    expect(
      await repo.addStaffEnLote([
        alta(null, DIA_LIQUIDADO, 7),
        alta(null, DIA_ABIERTO, 8),
      ]),
    ).toBe(1);
    expect(
      await repo.addStaffEnLote([alta(null, DIA_LIQUIDADO, 9)], {
        soloLoPagado: true,
      }),
    ).toBe(1);
    expect(await repo.removeStaffEnLote([31, 50], 1)).toBe(1);
  });

  it('el pozo repartido de otra empresa no cierra el mismo día de la empresa 1', async () => {
    const { repo } = armar();
    await expect(repo.addStaff(alta(null, DIA_ABIERTO))).resolves.toBeDefined();
  });
});

describe('el anticipo sigue congelando solo su jornada (§18)', () => {
  it('el día se sigue tocando; la jornada anticipada no', async () => {
    const { repo } = armar();
    await expect(
      repo.addStaff(alta(null, DIA_ANTICIPO)),
    ).resolves.toBeDefined();
    await expect(
      repo.updateStaff(41, { ajuste: 'descansa' }, 1),
    ).resolves.toBeDefined();
    await expect(repo.updateStaff(40, { amount: 1 }, 1)).rejects.toThrow(
      'Esa jornada ya se pagó (anticipo)',
    );
    await expect(repo.removeStaff(40, 1)).rejects.toThrow(
      'Esa jornada ya se pagó (anticipo)',
    );
  });
});

describe('lo cerrado de la sábana sale del mismo candado', () => {
  it('cerradosEnRango: el evento y el día liquidados; ni el realizado abierto, ni el anticipo, ni lo de otra empresa', async () => {
    const { candado } = armar();
    const r = await candado.cerradosEnRango(1, '2026-11-23', '2026-11-29');
    expect(r.eventos).toEqual([
      { quotation_id: EV_LIQUIDADO, motivo: 'liquidado' },
    ]);
    expect(r.dias).toEqual([{ day: DIA_LIQUIDADO, motivo: 'liquidado' }]);
  });

  it('lo pagado gana sobre lo liquidado y nombra su nómina; con soloLoPagado lo liquidado no cuenta', () => {
    const pagados = new Map([
      [
        'dia:2026-11-09',
        {
          motivo: 'pagado' as const,
          payroll_id: 11,
          label: 'Nómina 10-11-2026',
        },
      ],
    ]);
    const liquidados = new Set(['dia:2026-11-09', 'ev:x']);
    expect([...juntarCierres(pagados, liquidados)]).toEqual([
      [
        'dia:2026-11-09',
        { motivo: 'pagado', payroll_id: 11, label: 'Nómina 10-11-2026' },
      ],
      ['ev:x', { motivo: 'liquidado' }],
    ]);
    expect([
      ...juntarCierres(pagados, liquidados, { soloLoPagado: true }).keys(),
    ]).toEqual(['dia:2026-11-09']);
  });
});
