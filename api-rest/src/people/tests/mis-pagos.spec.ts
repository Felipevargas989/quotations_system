import { hoyEnChile } from 'src/payments/cuotas-que-se-llenan';
import { CandadoDeNominaRepository } from '../candado-de-nomina.repository';
import { PeopleRepository } from '../people.repository';
import { PeopleService } from '../people.service';
import { claveDelRut } from '../turnos/mis-pagos';
import { MisPagosRepository } from '../turnos/mis-pagos.repository';
import { MisPagosService } from '../turnos/mis-pagos.service';
import { firmaDe, masDias } from '../turnos/turnos';
import { TurnosRepository } from '../turnos/turnos.repository';
import { TurnosService } from '../turnos/turnos.service';
import { baseEnMemoria, type Fila } from './base-en-memoria';

/**
 * «MIS PAGOS» EN EL LINK DEL TRABAJADOR (doc 10 §27.1, 13-12-2026). Corre los
 * repositorios de verdad contra una base en memoria con dos empresas.
 */
const HOY = hoyEnChile();
const hace = (n: number) => masDias(HOY, -n);
const ANA = 'anaanaanaa';
const BETO = 'betabetabe';
const AJENA = 'cecacecace';
// RUT inventados para la prueba.
const CLAVE = '5678';

const jornada = (id: number, mas: Record<string, unknown> = {}): Fila => ({
  id,
  company_id: 1,
  person_id: 16,
  kind: 'freelance',
  day: hace(5),
  starts_at: '09:00:00',
  ends_at: '19:00:00',
  amount: 27000,
  tip_amount: null,
  status: 'confirmado',
  quotation_id: 'abierto',
  payroll_id: null,
  tip_payroll_id: null,
  monto_pagado: null,
  propina_pagada: null,
  solo_propina: false,
  ajuste: null,
  management_resources: { name: 'Garzón' },
  quotations: {
    quotation_status: 'realizada',
    clients: { name: 'Ferrocarril' },
  },
  ...mas,
});

const enlace = (id: number, persona: number, codigo: string, empresa = 1) => ({
  id,
  company_id: empresa,
  person_id: persona,
  codigo,
  desde: hace(60),
  hasta: hace(5),
  creado_por: null,
  creado_en: '',
  enviado_en: null,
  abierto_en: null,
  clave_fallos: 0,
  clave_bloqueada_hasta: null as string | null,
});

function armar(
  filas: Fila[],
  marcas: Record<string, unknown>[] = [],
  rut: string | null = '12345678-5',
) {
  const tablas: Record<string, Fila[]> = {
    people: [
      { id: 16, company_id: 1, name: 'Ana Rojas', status: 'activa', rut },
      { id: 17, company_id: 1, name: 'Beto Díaz', rut: '9876543-2' },
      { id: 90, company_id: 2, name: 'Ceci Mora', rut: '7654321-6' },
    ],
    event_staff: filas,
    enlaces_de_turnos: [
      enlace(1, 16, ANA),
      enlace(2, 17, BETO),
      enlace(3, 90, AJENA, 2),
    ],
    respuestas_de_turnos: [],
    staff_sheets: [
      { id: 1, company_id: 1, quotation_id: 'cerrado', closed_at: 'x' },
      { id: 2, company_id: 1, quotation_id: 'abierto', closed_at: null },
      // El mismo evento cerrado en OTRA empresa no cuenta.
      { id: 3, company_id: 2, quotation_id: 'abierto', closed_at: 'x' },
    ],
    tip_pools: [
      { id: 1, company_id: 1, day: hace(8), distributed_at: 'x' },
      { id: 2, company_id: 1, day: hace(5), distributed_at: null },
    ],
    payroll_people: marcas.map((m, i) => ({
      id: i + 1,
      company_id: 1,
      person_id: 16,
      jornada_paid: false,
      propina_paid: false,
      paid_at: null,
      ...m,
    })),
  };
  const escrito: string[] = [];
  const anotar = (...a: unknown[]) => void escrito.push(JSON.stringify(a));
  const logger = {
    setContext: jest.fn(),
    info: anotar,
    error: anotar,
    warn: anotar,
  } as never;
  const memoria = baseEnMemoria(tablas);
  /** Lo mismo que hace la 247 en la base. */
  const rpc = (_f: string, { p_enlace }: { p_enlace: number }) => {
    const e = tablas.enlaces_de_turnos.find((x) => x.id === p_enlace) as
      | ReturnType<typeof enlace>
      | undefined;
    const ahora = new Date().toISOString();
    if (!e || (e.clave_bloqueada_hasta && e.clave_bloqueada_hasta > ahora))
      return Promise.resolve({ data: false, error: null });
    e.clave_fallos = e.clave_bloqueada_hasta ? 1 : e.clave_fallos + 1;
    e.clave_bloqueada_hasta =
      e.clave_fallos >= 5
        ? new Date(Date.now() + 3_600_000).toISOString()
        : null;
    return Promise.resolve({ data: true, error: null });
  };
  const base = { client: { ...memoria.client, rpc } } as never;
  const personas = new PeopleRepository(
    base,
    logger,
    new CandadoDeNominaRepository(base, logger),
  );
  const deTurnos = new TurnosRepository(base, logger);
  const turnos = new TurnosService(
    deTurnos,
    new PeopleService(personas, logger),
    {
      findOne: () => Promise.resolve({ data: { name: 'Valle del Sol' } }),
    } as never,
    { get: () => 'https://www.eventi-app.com' } as never,
    new MisPagosService(new MisPagosRepository(base), deTurnos),
    logger,
  );
  const link = tablas.enlaces_de_turnos[0] as ReturnType<typeof enlace>;
  return {
    tablas,
    turnos,
    link,
    escrito,
    pagos: (clave = CLAVE, codigo = ANA) => turnos.misPagos(codigo, clave),
  };
}

const PAGADA = {
  payroll_id: 7,
  jornada_paid: true,
  propina_paid: true,
  // 02:00 en Greenwich: en Chile todavía es el día anterior.
  paid_at: '2026-12-06T02:00:00Z',
};

describe('«Mis pagos»: en qué está cada peso', () => {
  it('trabajado con el evento sin liquidar: es deuda y suma', async () => {
    const p = await armar([jornada(1)]).pagos();
    expect(p).toMatchObject({ saldo: 27000, dias: 1, transferencias: [] });
    expect(p.por_pagar).toEqual([
      {
        dia: hace(5),
        cargo: 'Garzón',
        jornada: 27000,
        propina: 0,
        total: 27000,
      },
    ]);
  });

  it('liquidado y sin pagar suma, también en una nómina sin procesar', async () => {
    const p = await armar(
      [
        jornada(1, { quotation_id: 'cerrado', tip_amount: 8000 }),
        // En una nómina «seleccionada en el banco»: todavía no se paga.
        jornada(2, { day: hace(6), payroll_id: 7, monto_pagado: 30000 }),
        // Un anticipo sin procesar, con el evento todavía abierto.
        jornada(3, { day: hace(7), payroll_id: 8, monto_pagado: 10000 }),
      ],
      [{ payroll_id: 7, selected_at: 'x' }, { payroll_id: 8 }],
    ).pagos();
    expect(p.por_pagar.map((l) => l.total)).toEqual([35000, 30000, 10000]);
    expect(p.por_pagar[0]).toMatchObject({ jornada: 27000, propina: 8000 });
    expect(p).toMatchObject({ saldo: 75000, dias: 3 });
  });

  it('lo pagado muestra la foto y su fecha en Chile, no el monto de hoy', async () => {
    const p = await armar(
      [
        jornada(1, {
          quotation_id: 'cerrado',
          payroll_id: 7,
          tip_payroll_id: 7,
          amount: 20000,
          monto_pagado: 25000,
          tip_amount: 1,
          propina_pagada: 4000,
        }),
      ],
      [PAGADA],
    ).pagos();
    expect(p.saldo).toBe(0);
    expect(p.transferencias).toMatchObject([
      {
        pagado_el: '2026-12-05',
        total: 29000,
        dias: 1,
        lineas: [{ jornada: 25000, propina: 4000, total: 29000 }],
      },
    ]);
  });

  it('una transferencia por nómina: su total calza con el abono', async () => {
    const en = (n: number, dia: number, mas = {}) => ({
      day: hace(dia),
      payroll_id: n,
      monto_pagado: 30000,
      ...mas,
    });
    const p = await armar(
      [
        jornada(1, en(7, 10)),
        jornada(2, en(7, 12)),
        // Pagado aunque después se quitó el día: el banco ya lo abonó.
        jornada(3, en(7, 13, { ajuste: 'descansa' })),
        // La propina de un día de planta, en la misma transferencia.
        jornada(4, {
          kind: 'planta',
          day: hace(14),
          tip_payroll_id: 7,
          propina_pagada: 5000,
        }),
        // Otra nómina pagada el mismo día es otra transferencia.
        jornada(5, en(8, 11, { monto_pagado: 10000 })),
      ],
      [PAGADA, { ...PAGADA, payroll_id: 8 }],
    ).pagos();
    expect(p.transferencias.map((x) => [x.total, x.dias])).toEqual([
      [10000, 1],
      [95000, 4],
    ]);
    expect(p.transferencias[1].lineas.map((l) => l.dia)).toEqual(
      [10, 12, 13, 14].map(hace),
    );
    expect(p.saldo).toBe(0);
  });

  it('la jornada pagada y su propina en otra nómina van por separado', async () => {
    const p = await armar(
      [
        jornada(1, {
          quotation_id: 'cerrado',
          payroll_id: 7,
          monto_pagado: 27000,
          tip_amount: 8000,
          tip_payroll_id: 9,
          propina_pagada: 8000,
        }),
        // Anticipo pagado y el evento aún abierto: su propina, por pagar.
        jornada(2, {
          day: hace(6),
          payroll_id: 7,
          monto_pagado: 27000,
          tip_amount: 5000,
        }),
      ],
      [PAGADA, { payroll_id: 9 }],
    ).pagos();
    expect(
      p.transferencias.flatMap((x) =>
        x.lineas.map((l) => [l.jornada, l.propina]),
      ),
    ).toEqual([
      [27000, 0],
      [27000, 0],
    ]);
    expect(p.por_pagar).toMatchObject([
      { jornada: 0, propina: 8000 },
      { jornada: 0, propina: 5000 },
    ]);
    expect(p.saldo).toBe(13000);
  });

  it('solo propina: va si tiene propina, junto a la jornada de ese día', async () => {
    const p = await armar([
      jornada(1, { solo_propina: true, amount: null, tip_amount: 3000 }),
      jornada(2),
      jornada(3, { solo_propina: true, amount: null, day: hace(9) }),
      jornada(4, {
        solo_propina: true,
        amount: null,
        tip_amount: 2000,
        day: hace(10),
      }),
    ]).pagos();
    expect(p.por_pagar.map((l) => [l.dia, l.total])).toEqual([
      [hace(5), 30000],
      [hace(10), 2000],
    ]);
  });

  it('sin evento también es deuda, con la propina repartida o no', async () => {
    const solo = { quotation_id: null, quotations: null };
    const p = await armar([
      jornada(1, { ...solo, day: hace(8) }),
      jornada(2, { ...solo, day: hace(5) }),
    ]).pagos();
    expect(p.por_pagar.map((l) => l.dia)).toEqual([hace(5), hace(8)]);
  });

  it('fuera: planta, día quitado, evento caído, lo que viene y el «no puedo»', async () => {
    const a = armar([
      jornada(1, { kind: 'planta' }),
      jornada(2, { ajuste: 'descansa' }),
      jornada(3, { quotations: { quotation_status: 'cancelada' } }),
      jornada(4, { quotations: { quotation_status: 'rechazada' } }),
      jornada(5, { day: masDias(HOY, 1) }),
      // El de hoy, aunque esté confirmado, se debe desde mañana.
      jornada(6, { day: HOY }),
      jornada(7, { day: masDias(HOY, 2), status: 'por_confirmar' }),
    ]);
    const { turnos } = await a.turnos.ver(ANA);
    const t = turnos.find((x) => x.turno === 7)!;
    await a.turnos.responder(ANA, [
      { turno: 7, firma: t.firma, respuesta: 'no' },
    ]);
    const p = await a.pagos();
    expect([...p.por_pagar, ...p.transferencias]).toEqual([]);
  });

  it('el «no puedo» de un día que ya pasó no se cobra ni sale trabajado', async () => {
    const a = armar([jornada(1, { status: 'por_confirmar', day: HOY })]);
    const { turnos } = await a.turnos.ver(ANA);
    await a.turnos.responder(ANA, [{ ...turnos[0], respuesta: 'no' }]);
    // Pasa un día: la jornada y su respuesta quedan atrás.
    a.tablas.event_staff = [jornada(1, { status: 'por_confirmar' })];
    expect((await a.pagos()).por_pagar).toHaveLength(1);
    a.tablas.respuestas_de_turnos[0].firma = firmaDe(
      a.tablas.event_staff[0] as never,
    );
    expect((await a.pagos()).por_pagar).toEqual([]);
    expect((await a.turnos.ver(ANA)).trabajados).toEqual([]);
  });

  it('trabajó y su monto no está: «por definir», sin sumar', async () => {
    const p = await armar([jornada(1, { amount: null })]).pagos();
    expect(p.por_pagar).toMatchObject([{ jornada: null, total: null }]);
    expect(p.saldo).toBe(0);
  });
});

describe('La clave de «Mis pagos»', () => {
  it('son los 4 últimos números antes del guion', () => {
    expect(claveDelRut('12.345.678-5')).toBe('5678');
    expect(claveDelRut('9876543-K')).toBe('6543');
    expect(claveDelRut('')).toBeNull();
    expect(claveDelRut(null)).toBeNull();
  });

  it('sin la clave no viaja ningún monto trabajado, ni el nombre del evento', async () => {
    const { turnos, pagos, escrito } = armar([jornada(1, { amount: 27123 })]);
    const v = await turnos.ver(ANA);
    expect(v.trabajados).toEqual([hace(5)]);
    expect(v.turnos).toEqual([]);
    const NADA = /27123|Ferrocarril|Rojas|12345678|5678/;
    expect(JSON.stringify(v)).not.toMatch(NADA);
    await expect(pagos('0000')).rejects.toThrow('No pudimos mostrar');
    const p = await pagos();
    expect(JSON.stringify(p)).not.toMatch(/Ferrocarril|Rojas|12345678/);
    // La clave no queda en los registros, ni la buena ni la mala.
    expect(escrito.join()).not.toMatch(/5678|0000/);
  });

  it('5 fallos: una hora sin poder probar, ni con la buena', async () => {
    const { pagos, link } = armar([jornada(1)]);
    for (let i = 0; i < 5; i++)
      await expect(pagos('0000')).rejects.toThrow('No pudimos mostrar');
    await expect(pagos()).rejects.toThrow('Demasiados intentos');
    // Pasó la hora: cuenta nueva.
    link.clave_bloqueada_hasta = new Date(Date.now() - 1000).toISOString();
    await expect(pagos('0000')).rejects.toThrow('No pudimos mostrar');
    await expect(pagos()).resolves.toBeDefined();
    expect(link).toMatchObject({
      clave_fallos: 0,
      clave_bloqueada_hasta: null,
    });
  });

  it('el acierto, también al quinto, deja la cuenta en cero', async () => {
    const { pagos, link } = armar([jornada(1)]);
    for (let i = 0; i < 4; i++) await pagos('0000').catch(() => undefined);
    await expect(pagos()).resolves.toBeDefined();
    expect(link.clave_fallos).toBe(0);
    await expect(pagos()).resolves.toBeDefined();
  });

  it('bloquear un link no bloquea el de otra persona', async () => {
    const { pagos } = armar([
      jornada(1),
      jornada(2, { person_id: 17, amount: 11111 }),
    ]);
    for (let i = 0; i < 6; i++) await pagos('0000').catch(() => undefined);
    const beto = await pagos('6543', BETO);
    expect(beto.por_pagar.map((l) => l.total)).toEqual([11111]);
  });

  it('cada link ve solo lo suyo y solo lo de su empresa', async () => {
    const { pagos } = armar(
      [
        jornada(1),
        jornada(2, { person_id: 17, amount: 11111 }),
        jornada(3, { company_id: 2, amount: 99999 }),
        jornada(4, { company_id: 2, person_id: 90, amount: 22222 }),
      ],
      [{ ...PAGADA, person_id: 17 }],
    );
    expect((await pagos()).por_pagar.map((l) => l.total)).toEqual([27000]);
    // La clave de otra persona no abre este link.
    await expect(pagos('6543')).rejects.toThrow('No pudimos mostrar');
    const ceci = await pagos('4321', AJENA);
    expect(ceci.por_pagar.map((l) => l.total)).toEqual([22222]);
  });

  it('sin RUT en la ficha: que lo complete el equipo, sin mostrar nada', async () => {
    const { turnos, pagos, link } = armar([jornada(1)], [], null);
    expect((await turnos.ver(ANA)).tiene_rut).toBe(false);
    await expect(pagos('0000')).rejects.toThrow('complete tu RUT');
    expect(link.clave_fallos).toBe(0);
  });
});

describe('Hasta cuándo sirve el link', () => {
  const pagadaHace = (n: number) => [
    { ...PAGADA, paid_at: `${hace(n)}T15:00:00Z` },
  ];
  const vieja = { quotation_id: 'cerrado', payroll_id: 7, monto_pagado: 27000 };

  it('30 días después del último pago, aunque el turno sea más viejo', async () => {
    const con = (n: number) => {
      const a = armar([jornada(1, { ...vieja, day: hace(90) })], pagadaHace(n));
      a.link.hasta = hace(90);
      return a.turnos.ver(ANA);
    };
    await expect(con(30)).resolves.toMatchObject({ turnos: [] });
    await expect(con(31)).rejects.toThrow('no está');
  });

  it('30 días después del último turno si es posterior al pago', async () => {
    const con = (n: number) => {
      const a = armar([jornada(1, { ...vieja, day: hace(n) })], pagadaHace(80));
      a.link.hasta = hace(80);
      return a.turnos.ver(ANA);
    };
    await expect(con(30)).resolves.toBeDefined();
    await expect(con(31)).rejects.toThrow('no está');
  });

  it('no vence mientras tenga algo por pagar', async () => {
    for (const q of ['cerrado', 'abierto']) {
      const a = armar([jornada(1, { quotation_id: q, day: hace(200) })]);
      a.link.hasta = hace(200);
      await expect(a.turnos.ver(ANA)).resolves.toBeDefined();
    }
  });

  it('a quien está bloqueado no le abre, ni con la clave', async () => {
    const { tablas, turnos, pagos } = armar([jornada(1)]);
    tablas.people[0].status = 'bloqueada';
    await expect(turnos.ver(ANA)).rejects.toThrow('no está');
    await expect(pagos()).rejects.toThrow('no está');
  });
});
