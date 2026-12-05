import { CandadoDeNominaRepository } from '../candado-de-nomina.repository';
import { PagoEnElBancoRepository } from '../pago-en-el-banco.repository';
import { PagoEnElBancoService } from '../pago-en-el-banco.service';
import { PeopleRepository } from '../people.repository';
import { PeopleService } from '../people.service';
import { pagadoDePersonalPorMes } from '../utils/pagado-por-mes';
import {
  aQuienAprobar,
  aQuienSeleccionar,
  cambiosDelPago,
  estadoEnElBanco,
} from '../utils/seleccion-del-banco';
import { baseEnMemoria, type Fila } from './base-en-memoria';

/**
 * EL PAGO SIGUE AL BANCO (doc 10 §22, migración 233).
 *
 * El 05-12-2026, en la Nómina 05-12-2026, el banco se cayó a mitad de
 * camino: 7 personas quedaron pagadas en Eventia sin haber recibido nada,
 * porque «Ya la pagué» marcaba pagado al SELECCIONAR en Office Banking.
 * Ahora seleccionar no paga; paga «Aprobé en el banco», y «Se cayó el
 * banco» devuelve todo a pendiente.
 */
const pago = (
  person_id: number,
  extra: Partial<Fila> = {},
  company_id = 1,
  payroll_id = 17,
): Fila => ({
  id: 1000 + person_id,
  company_id,
  payroll_id,
  person_id,
  jornada_paid: false,
  propina_paid: false,
  paid_at: null,
  selected_at: null,
  ...extra,
});

function armar() {
  const tablas: Record<string, Fila[]> = {
    payrolls: [
      {
        id: 17,
        company_id: 1,
        label: 'Nómina 05-12-2026',
        created_at: '2026-12-05T12:00:00Z',
      },
      {
        id: 80,
        company_id: 2,
        label: 'Ajena',
        created_at: '2026-12-05T12:00:00Z',
      },
    ],
    payroll_people: [
      pago(1),
      pago(2),
      pago(3),
      // Ya pagada ayer.
      pago(4, {
        jornada_paid: true,
        propina_paid: true,
        paid_at: '2026-12-04T21:40:00Z',
      }),
      // De otra empresa, con el mismo número de persona.
      pago(1, {}, 2, 80),
    ],
    event_staff: [],
  };
  const supabase = baseEnMemoria(tablas);
  const logger = { setContext: jest.fn(), info: jest.fn(), warn: jest.fn() };
  const candado = new CandadoDeNominaRepository(
    supabase as never,
    logger as never,
  );
  const people = new PeopleRepository(
    supabase as never,
    logger as never,
    candado,
  );
  const banco = new PagoEnElBancoService(
    people,
    new PagoEnElBancoRepository(supabase as never, logger as never),
    logger as never,
  );
  const service = new PeopleService(people, logger as never);
  const de = (personId: number, payrollId = 17) =>
    tablas.payroll_people.find(
      (f) => f.person_id === personId && f.payroll_id === payrollId,
    )!;
  return { tablas, banco, service, de };
}

describe('estadoEnElBanco', () => {
  it('las dos marcas: pagada, aunque tenga hora de selección', () => {
    expect(
      estadoEnElBanco({
        person_id: 1,
        jornada_paid: true,
        propina_paid: true,
        selected_at: '2026-12-05T12:00:00Z',
      }),
    ).toBe('pagada');
  });
  it('con hora de selección y sin pagar: seleccionada', () => {
    expect(
      estadoEnElBanco({
        person_id: 1,
        jornada_paid: false,
        propina_paid: false,
        selected_at: '2026-12-05T12:00:00Z',
      }),
    ).toBe('seleccionada');
  });
  it('sin nada: pendiente; una sola marca tampoco es pagada', () => {
    expect(
      estadoEnElBanco({
        person_id: 1,
        jornada_paid: false,
        propina_paid: false,
      }),
    ).toBe('pendiente');
    expect(
      estadoEnElBanco({
        person_id: 1,
        jornada_paid: true,
        propina_paid: false,
      }),
    ).toBe('pendiente');
  });
});

describe('a quién se le aplica cada botón', () => {
  const pagos = [
    { person_id: 1, jornada_paid: false, propina_paid: false },
    {
      person_id: 2,
      jornada_paid: false,
      propina_paid: false,
      selected_at: 'x',
    },
    { person_id: 3, jornada_paid: true, propina_paid: true },
  ];
  it('seleccionar toma solo lo pendiente', () => {
    expect(aQuienSeleccionar(pagos, [1, 2, 3], true)).toEqual([1]);
  });
  it('soltar toma solo lo seleccionado: lo pagado no se toca', () => {
    expect(aQuienSeleccionar(pagos, [1, 2, 3], false)).toEqual([2]);
  });
  it('aprobar paga solo lo seleccionado, nunca lo que la pantalla mande de más', () => {
    expect(aQuienAprobar(pagos, [1, 2, 3, 99])).toEqual([2]);
  });
});

describe('cambiosDelPago (zona de riesgo 14 del mapa 08)', () => {
  const ahora = '2026-12-05T15:00:00Z';
  it('marcar pagado pone paid_at y termina la selección', () => {
    expect(
      cambiosDelPago({ jornada_paid: true, propina_paid: true }, ahora),
    ).toEqual({
      jornada_paid: true,
      propina_paid: true,
      paid_at: ahora,
      selected_at: null,
    });
  });
  it('desmarcar las dos deja paid_at NULO: sale del panel de caja', () => {
    expect(
      cambiosDelPago({ jornada_paid: false, propina_paid: false }, ahora),
    ).toEqual({
      jornada_paid: false,
      propina_paid: false,
      paid_at: null,
      selected_at: null,
    });
  });
  it('desmarcar una sola no toca paid_at: la otra sigue en su mes', () => {
    expect(cambiosDelPago({ jornada_paid: false }, ahora)).toEqual({
      jornada_paid: false,
      selected_at: null,
    });
  });
});

describe('el recorrido completo con la nómina 17', () => {
  it('seleccionar NO paga: la nómina sigue en el banco y nada entra a la caja', async () => {
    const { banco, service, de } = armar();
    await banco.seleccionar(17, { person_ids: [1, 2], seleccionada: true }, 1);
    expect(de(1).selected_at).not.toBeNull();
    expect(de(1).jornada_paid).toBe(false);
    expect(de(1).paid_at).toBeNull();
    const n = (await service.findPayrolls(1)).find((x) => x.id === 17)!;
    expect(n).toMatchObject({
      personas: 4,
      pagadas: 1,
      seleccionadas: 2,
      estado: 'banco',
    });
  });

  it('«Aprobé en el banco» paga a todas las seleccionadas con la misma hora', async () => {
    const { banco, de } = armar();
    await banco.seleccionar(17, { person_ids: [1, 2], seleccionada: true }, 1);
    const r = await banco.aprobar(17, { person_ids: [1, 2, 3] }, 1);
    expect(r.pagadas).toBe(2);
    expect(de(1)).toMatchObject({
      jornada_paid: true,
      propina_paid: true,
      paid_at: r.paid_at,
      selected_at: null,
    });
    expect(de(2).paid_at).toBe(r.paid_at);
    // La 3 no estaba seleccionada: sigue pendiente.
    expect(de(3).jornada_paid).toBe(false);
    // La 4 ya estaba pagada ayer: su fecha no cambia.
    expect(de(4).paid_at).toBe('2026-12-04T21:40:00Z');
  });

  it('«Se cayó el banco» devuelve las seleccionadas a pendiente y nadie queda pagado', async () => {
    const { banco, service, de } = armar();
    await banco.seleccionar(
      17,
      { person_ids: [1, 2, 3], seleccionada: true },
      1,
    );
    await banco.seleccionar(
      17,
      { person_ids: [1, 2, 3, 4], seleccionada: false },
      1,
    );
    for (const id of [1, 2, 3]) {
      expect(de(id)).toMatchObject({
        selected_at: null,
        jornada_paid: false,
        paid_at: null,
      });
    }
    // La pagada no se suelta por error.
    expect(de(4).jornada_paid).toBe(true);
    const n = (await service.findPayrolls(1)).find((x) => x.id === 17)!;
    expect(n).toMatchObject({ pagadas: 1, seleccionadas: 0 });
  });

  it('aprobar sin nadie seleccionado se rechaza', async () => {
    const { banco } = armar();
    await expect(banco.aprobar(17, { person_ids: [1, 2] }, 1)).rejects.toThrow(
      'No hay nadie seleccionado',
    );
  });

  it('todas pagadas: la nómina pasa a «pagada»', async () => {
    const { banco, service } = armar();
    await banco.seleccionar(
      17,
      { person_ids: [1, 2, 3], seleccionada: true },
      1,
    );
    await banco.aprobar(17, { person_ids: [1, 2, 3] }, 1);
    const n = (await service.findPayrolls(1)).find((x) => x.id === 17)!;
    expect(n.estado).toBe('pagada');
  });

  it('desmarcar una pagada la deja pendiente y fuera del panel de caja', async () => {
    const { banco, de } = armar();
    await banco.marcarPago(
      17,
      { person_id: 4, jornada_paid: false, propina_paid: false },
      1,
    );
    expect(de(4)).toMatchObject({
      jornada_paid: false,
      propina_paid: false,
      paid_at: null,
      selected_at: null,
    });
    const caja = pagadoDePersonalPorMes(
      [de(4) as never],
      [
        {
          person_id: 4,
          payroll_id: 17,
          tip_payroll_id: null,
          amount: 25000,
          tip_amount: null,
        },
      ],
    );
    expect(caja).toEqual({});
  });

  it('no toca la nómina de otra empresa', async () => {
    const { banco, de } = armar();
    await expect(
      banco.seleccionar(80, { person_ids: [1], seleccionada: true }, 1),
    ).rejects.toThrow();
    await expect(banco.aprobar(80, { person_ids: [1] }, 1)).rejects.toThrow();
    expect(de(1, 80).selected_at).toBeNull();
  });
});
