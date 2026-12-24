import { CandadoDeNominaRepository } from '../candado-de-nomina.repository';
import { PagoEnElBancoRepository } from '../pago-en-el-banco.repository';
import { PagoEnElBancoService } from '../pago-en-el-banco.service';
import { PeopleRepository } from '../people.repository';
import { PeopleService } from '../people.service';
import { ReabrirNominaService } from '../reabrir-nomina.service';
import { porQueNoSeReabre } from '../utils/reabrir-nomina';
import { baseEnMemoria, type Fila } from './base-en-memoria';

/**
 * REABRIR UNA NÓMINA QUE NO SE CARGÓ AL BANCO (doc 10 §29, migración 269).
 * Las nóminas 18 y 23 (18 y 23-12-2026) se generaron sin cargarlas.
 */
const pendiente = { person_id: 1, jornada_paid: false, propina_paid: false };
const felipe = {
  id: 'u-1',
  company_id: 1,
  full_name: 'Felipe',
  email: 'f@demo.cl',
};

describe('porQueNoSeReabre', () => {
  it('con todos pendientes se puede', () => {
    expect(porQueNoSeReabre({ tipo: 'nomina' }, [pendiente])).toBeNull();
  });
  it.each([
    ['pagada', { jornada_paid: true, propina_paid: true }],
    ['pagada a medias', { jornada_paid: true }],
    ['seleccionada', { selected_at: '2026-12-23T12:00:00Z' }],
    ['con hora de pago', { paid_at: '2026-12-23T12:00:00Z' }],
  ])('con una sola persona %s, no', (_n, extra) => {
    expect(
      porQueNoSeReabre({ tipo: 'nomina' }, [
        pendiente,
        { ...pendiente, person_id: 2, ...extra },
      ]),
    ).toMatch(/pagadas o seleccionadas/);
  });
  it('ni un anticipo, ni una ya reabierta', () => {
    expect(porQueNoSeReabre({ tipo: 'anticipo' }, [])).toMatch(/anticipo/);
    expect(porQueNoSeReabre({ reabierta_at: '2026-12-23' }, [])).toMatch(
      /ya se reabrió/,
    );
  });
});

function armar(extra: Partial<Fila> = {}, nomina: Partial<Fila> = {}) {
  const tablas: Record<string, Fila[]> = {
    payrolls: [
      { id: 23, company_id: 1, label: 'Nómina', tipo: 'nomina', ...nomina },
      { id: 80, company_id: 2, label: 'Ajena', tipo: 'nomina' },
    ],
    payroll_people: [
      { id: 1, company_id: 1, payroll_id: 23, ...pendiente, ...extra },
    ],
    event_staff: [],
  };
  const rpc = jest
    .fn()
    .mockResolvedValue({ data: { personas: 1, total: 40000 }, error: null });
  const supabase = baseEnMemoria(tablas);
  Object.assign(supabase.client, { rpc });
  const logger = { setContext: jest.fn(), info: jest.fn(), warn: jest.fn() };
  const people = new PeopleRepository(
    supabase as never,
    logger as never,
    new CandadoDeNominaRepository(supabase as never, logger as never),
  );
  const repo = new PagoEnElBancoRepository(supabase as never, logger as never);
  return {
    rpc,
    reabrir: new ReabrirNominaService(people, repo, logger as never),
    banco: new PagoEnElBancoService(people, repo, logger as never),
    lista: new PeopleService(people, logger as never),
  };
}

describe('ReabrirNominaService', () => {
  it('reabre con la empresa y el nombre de quien lo hizo', async () => {
    const { reabrir, rpc } = armar();
    await expect(reabrir.reabrir(23, felipe)).resolves.toEqual({
      personas: 1,
      total: 40000,
    });
    expect(rpc).toHaveBeenCalledWith('reabrir_nomina', {
      p_company_id: 1,
      p_payroll_id: 23,
      p_usuario_id: 'u-1',
      p_usuario: 'Felipe',
    });
  });

  it('con alguien pagado no llega a la base', async () => {
    const { reabrir, rpc } = armar({ jornada_paid: true, propina_paid: true });
    await expect(reabrir.reabrir(23, felipe)).rejects.toThrow(/pagadas/);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('la de otra empresa no existe', async () => {
    const { reabrir, rpc } = armar();
    await expect(reabrir.reabrir(80, felipe)).rejects.toThrow(/No existe/);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('si la base la frena (otra pestaña pagó), se dice el motivo', async () => {
    const { reabrir, rpc } = armar();
    rpc.mockResolvedValue({
      data: null,
      error: { code: 'P0001', message: 'Hay personas pagadas' },
    });
    await expect(reabrir.reabrir(23, felipe)).rejects.toMatchObject({
      status: 400,
      message: 'Hay personas pagadas',
    });
  });
});

describe('una nómina ya reabierta', () => {
  const reabierta = { reabierta_at: '2026-12-23T23:59:00Z' };
  it('sale en la lista como «reabierta»', async () => {
    const { lista } = armar({}, reabierta);
    const n = (await lista.findPayrolls(1)).find((x) => x.id === 23)!;
    expect(n.estado).toBe('reabierta');
  });
  it('una pestaña vieja no puede pagar en ella', async () => {
    const { banco } = armar({}, reabierta);
    const todo = { person_id: 1, jornada_paid: true, propina_paid: true };
    await expect(banco.marcarPago(23, todo, 1)).rejects.toThrow(/se reabrió/);
    await expect(
      banco.seleccionar(23, { person_ids: [1], seleccionada: true }, 1),
    ).rejects.toThrow(/se reabrió/);
  });
});
