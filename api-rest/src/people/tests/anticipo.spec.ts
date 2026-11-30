import { BadRequestException } from '@nestjs/common';
import { AnticipoService } from '../anticipo.service';
import { CandadoDeNominaRepository } from '../candado-de-nomina.repository';
import { PeopleRepository } from '../people.repository';
import { baseEnMemoria, type Fila } from './base-en-memoria';

/**
 * EL ANTICIPO ES UNA NÓMINA DE UNA PERSONA (doc 10 §18, 30-11-2026).
 *
 * Corre el servicio, el repositorio y el candado de verdad contra una
 * base en memoria: Margarita en la #712 (29 y 30-11 ya trabajados, 01-12
 * por venir) junto a otra persona del mismo evento.
 */

jest.mock('../utils/tipo-vigente', () => ({
  ...jest.requireActual<Record<string, unknown>>('../utils/tipo-vigente'),
  hoyEnChile: () => '2026-11-30',
}));

const EVENTO = '0fd7e5f3-d921-41a7-9ba6-1747babbb0ea';
const MARGARITA = {
  id: 13,
  name: 'Margarita Rosales',
  rut: '11.111.111-1',
  bank: 'BancoEstado',
  account_number: '1111',
};

const jornada = (id: number, day: string, extra: Partial<Fila> = {}): Fila => ({
  id,
  company_id: 1,
  quotation_id: EVENTO,
  day,
  person_id: 13,
  amount: 31000,
  tip_amount: null,
  payroll_id: null,
  tip_payroll_id: null,
  people: MARGARITA,
  ...extra,
});

function armar() {
  const tablas: Record<string, Fila[]> = {
    payrolls: [],
    payroll_people: [],
    event_staff: [
      jornada(3312, '2026-11-29'),
      jornada(3316, '2026-11-30'),
      jornada(3317, '2026-12-01'),
      jornada(3400, '2026-11-29', {
        person_id: 20,
        people: { id: 20, name: 'Otra', rut: '22.222.222-2' },
      }),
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
  const servicio = new AnticipoService(repo, logger as never);
  const fila = (id: number) => tablas.event_staff.find((f) => f.id === id)!;
  return { tablas, repo, servicio, fila };
}

describe('el anticipo: una nómina de una persona', () => {
  it('genera la nómina de anticipo y sella solo esas jornadas, con su foto', async () => {
    const { servicio, tablas, fila } = armar();
    const n = await servicio.crear(
      { person_id: 13, staff_ids: [3312, 3316] },
      1,
    );
    expect(tablas.payrolls[0]).toMatchObject({
      label: 'Anticipo · Margarita Rosales',
      tipo: 'anticipo',
    });
    expect(fila(3312)).toMatchObject({ payroll_id: n.id, monto_pagado: 31000 });
    expect(fila(3316).payroll_id).toBe(n.id);
    expect(fila(3317).payroll_id).toBeNull();
    expect(fila(3312).tip_payroll_id).toBeNull();
    expect(tablas.payroll_people).toHaveLength(1);
  });

  it('la revisión es la misma de la nómina: por persona, con el total', async () => {
    const { servicio } = armar();
    const r = await servicio.previa({ person_id: 13, staff_ids: [3312] }, 1);
    expect(r.total).toBe(31000);
    expect(r.personas).toHaveLength(1);
  });

  it('no anticipa un día que todavía no se trabaja', async () => {
    const { servicio, tablas } = armar();
    await expect(
      servicio.crear({ person_id: 13, staff_ids: [3317] }, 1),
    ).rejects.toThrow(BadRequestException);
    expect(tablas.payrolls).toHaveLength(0);
  });

  it('no mezcla jornadas de otra persona', async () => {
    const { servicio } = armar();
    await expect(
      servicio.previa({ person_id: 13, staff_ids: [3312, 3400] }, 1),
    ).rejects.toThrow('una sola persona');
  });

  it('no paga dos veces la misma jornada', async () => {
    const { servicio } = armar();
    await servicio.crear({ person_id: 13, staff_ids: [3312] }, 1);
    await expect(
      servicio.crear({ person_id: 13, staff_ids: [3312] }, 1),
    ).rejects.toThrow('ya está en una nómina');
  });

  it('el evento sigue abierto: a los demás se les cambia y se les reparte', async () => {
    const { servicio, repo, fila } = armar();
    await servicio.crear({ person_id: 13, staff_ids: [3312] }, 1);
    await repo.updateStaff(3400, { amount: 35000 }, 1);
    expect(fila(3400).amount).toBe(35000);
    // La propina de la jornada anticipada sí se reparte.
    await repo.updateStaff(3312, { tip_amount: 8000, tip_pool_id: 5 }, 1);
    expect(fila(3312).tip_amount).toBe(8000);
  });

  it('la jornada anticipada queda quieta: ni monto, ni horario, ni borrarla', async () => {
    const { servicio, repo, fila } = armar();
    await servicio.crear({ person_id: 13, staff_ids: [3312] }, 1);
    await expect(repo.updateStaff(3312, { amount: 1 }, 1)).rejects.toThrow(
      'ya se pagó (anticipo)',
    );
    await expect(repo.removeStaff(3312, 1)).rejects.toThrow(
      'ya se pagó (anticipo)',
    );
    expect(fila(3312).amount).toBe(31000);
  });

  it('un anticipo no impide reabrir el evento', async () => {
    const { servicio, repo } = armar();
    await servicio.crear({ person_id: 13, staff_ids: [3312] }, 1);
    expect(await repo.hayPagosEn(1, { quotation_id: EVENTO })).toBe(false);
  });
});
