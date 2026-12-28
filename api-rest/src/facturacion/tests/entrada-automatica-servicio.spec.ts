import type { ConfigService } from '@nestjs/config';
import type { PinoLogger } from 'nestjs-pino';
import type { User } from 'src/users/entities/user.entity';
import type {
  AvisoDePago,
  PagoDeAlohaNuevo,
  PagoPorDecidir,
} from '../aloha/entrada-automatica.repository';
import { EntradaAutomaticaService } from '../aloha/entrada-automatica.service';

// La entrada automática de punta a punta (doc 26 §7.5), con una base y un
// Aloha de mentira.

const CAMILA = {
  company_id: 1,
  full_name: 'Camila Carvajal',
} as unknown as User;
const R1 = '01a2a8cb-df1e-7394-97df-497205c07cd4';
const hace = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const HOY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Santiago',
}).format(new Date());

const aviso = (
  t: string,
  min: number,
  evento = 'booking.payment_registered',
  reserva = R1,
): AvisoDePago => ({
  evento,
  cuerpo: JSON.stringify({
    event: evento,
    data: { object: 'booking', id: reserva, code: 'VDSQ-1', transaction_id: t },
  }),
  recibido_en: hace(min),
});

const armar = (desde: string | undefined = hace(600)) => {
  const base = {
    avisos: [] as AvisoDePago[],
    filas: [] as PagoPorDecidir[],
    turno: { id: 50, abierta_en: hace(300), cerrada_en: null } as {
      id: number;
      abierta_en: string;
      cerrada_en: string | null;
    } | null,
    enAloha: {} as Record<string, object[]>,
    caido: false,
  };
  const viva = (p: PagoPorDecidir) => !p.revertido_en;
  const repo = {
    avisos: jest.fn(() => Promise.resolve(base.avisos)),
    porPagoId: jest.fn((_c: number, ids: string[]) =>
      Promise.resolve(base.filas.filter((f) => ids.includes(f.pago_id))),
    ),
    deLaReserva: jest.fn((_c: number, r: string) =>
      Promise.resolve(base.filas.filter((f) => f.reserva_id === r)),
    ),
    transferencias: jest.fn((_c: number, ids: string[]) =>
      Promise.resolve(
        base.filas.filter(
          (f) => ids.includes(f.reserva_id) && f.medio === 'transferencia',
        ),
      ),
    ),
    uno: jest.fn((_c: number, id: number) =>
      Promise.resolve(base.filas.find((f) => f.id === id && viva(f)) ?? null),
    ),
    guardar: jest.fn((_c: number, p: PagoDeAlohaNuevo) => {
      if (base.filas.some((f) => f.pago_id === p.pago_id))
        return Promise.resolve(false);
      base.filas.push({
        id: base.filas.length + 1,
        origen: 'aloha',
        partes: null,
        conceptos: null,
        revertido_en: null,
        anulacion: null,
        ...p,
      });
      return Promise.resolve(true);
    }),
    cambiar: jest.fn((_c: number, id: number, cambio: object) => {
      base.filas = base.filas.map((f) =>
        f.id === id && viva(f) ? { ...f, ...cambio } : f,
      );
      return Promise.resolve(true);
    }),
    porDecidir: jest.fn((_c: number, turnos: number[]) =>
      Promise.resolve(
        base.filas.filter(
          (f) =>
            viva(f) &&
            turnos.includes(f.turno_de_caja_id ?? 0) &&
            (f.entrada === 'por_revisar' || f.anulacion === 'pendiente'),
        ),
      ),
    ),
    sinCaja: jest.fn(() =>
      Promise.resolve(
        base.filas.filter(
          (f) =>
            viva(f) &&
            f.turno_de_caja_id == null &&
            (f.entrada === 'sin_caja' || f.entrada === 'por_revisar'),
        ),
      ),
    ),
  };
  const caja = {
    turnos: jest.fn(() => Promise.resolve(base.turno ? [base.turno] : [])),
    turnoAbierto: jest.fn(() =>
      Promise.resolve(base.turno?.cerrada_en === null ? base.turno : null),
    ),
    turno: jest.fn(() => Promise.resolve(base.turno)),
  };
  const conector = {
    usaAloha: (c: number) => c === 1,
    conAloha: jest.fn(
      async (_c: number, leer: (l: unknown) => Promise<unknown>) => {
        if (base.caido) throw new Error('timeout');
        return leer((_n: string, a: { booking_ids?: string[] }) =>
          Promise.resolve({
            items: Object.entries(base.enAloha)
              .filter(([id]) => !a.booking_ids || a.booking_ids.includes(id))
              .map(([id, payments]) => ({ id, payments })),
          }),
        );
      },
    ),
  };
  const avisos: { alPagar?: (e: number) => Promise<unknown> } = {};
  const s = new EntradaAutomaticaService(
    {
      get: (k: string) => ({ ALOHA_PAGOS_DESDE: desde, ALOHA_EMPRESA: '1' })[k],
    } as unknown as ConfigService,
    repo as never,
    caja as never,
    {
      una: jest.fn().mockResolvedValue({
        reserva_id: R1,
        codigo: 'VDSQ-1',
        huesped: 'Ana',
        cabana: null,
        numero: '7',
        total: 900000,
        pagado: 100000,
        moneda: 'CLP',
      }),
    } as never,
    conector as never,
    { conectado: false } as never,
    avisos as never,
    {
      setContext: jest.fn(),
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    } as unknown as PinoLogger,
  );
  s.onModuleInit();
  return { base, repo, conector, avisos, s };
};

const enAloha = (id: string, monto: number, method = 'card') => ({
  id,
  paid_at: `${HOY}T00:00:00Z`,
  direction: { value: 'in' },
  amount: { amount: monto, currency: 'CLP' },
  method: { value: method },
});

describe('los pagos de Aloha entran solos', () => {
  it('apagada no hace nada: ni lee avisos ni se cuelga de ellos', async () => {
    for (const mala of ['', 'mañana']) {
      const { s, repo, avisos, conector } = armar(mala);
      expect(s.activa(1)).toBe(false);
      expect(avisos.alPagar).toBeUndefined();
      expect(await s.ponerAlDia(1, true)).toBe(0);
      await s.alAbrir(1, 50);
      expect(await s.porDecidir(1, [50])).toEqual([]);
      expect(repo.avisos).not.toHaveBeenCalled();
      expect(repo.sinCaja).not.toHaveBeenCalled();
      expect(conector.conAloha).not.toHaveBeenCalled();
    }
  });

  it('el efectivo y la tarjeta entran a la caja abierta, una sola vez', async () => {
    const { s, base, avisos } = armar();
    base.avisos = [aviso('a', 20), aviso('b', 10)];
    base.enAloha[R1] = [enAloha('a', 50000, 'cash'), enAloha('b', 70000)];
    await avisos.alPagar?.(1);
    await s.ponerAlDia(1, true);
    expect(base.filas).toHaveLength(2);
    expect(base.filas).toMatchObject([
      {
        monto: 50000,
        medio: 'efectivo',
        entrada: 'en_caja',
        cabana: 'Cabaña 7',
      },
      { monto: 70000, medio: 'tarjeta', entrada: 'en_caja' },
    ]);
  });

  it('si Aloha no contesta no se pierde: avisa y entra después', async () => {
    const { s, base } = armar();
    base.avisos = [aviso('a', 5)];
    base.enAloha[R1] = [enAloha('a', 50000)];
    base.caido = true;
    expect(await s.ponerAlDia(1, true)).toBe(1);
    expect(base.filas).toHaveLength(0);
    base.caido = false;
    expect(await s.ponerAlDia(1, true)).toBe(0);
    expect(base.filas).toHaveLength(1);
  });

  it('si falla la base tampoco lanza: el cobro a mano sigue', async () => {
    const { s, repo } = armar();
    repo.avisos.mockRejectedValueOnce(new Error('sin base'));
    await expect(s.ponerAlDia(1, true)).resolves.toBe(0);
  });

  it('dos avisos a la vez no lo guardan dos veces', async () => {
    const { s, base } = armar();
    base.avisos = [aviso('a', 5)];
    base.enAloha[R1] = [enAloha('a', 50000)];
    await Promise.all([s.ponerAlDia(1, true), s.ponerAlDia(1, true)]);
    expect(base.filas).toHaveLength(1);
  });

  it('anulado antes de leerlo, no suma nunca', async () => {
    const { s, base } = armar();
    base.avisos = [aviso('a', 20), aviso('a', 10, 'booking.payment_reverted')];
    base.enAloha[R1] = [enAloha('a', 50000)];
    await s.ponerAlDia(1, true);
    expect(base.filas[0]).toMatchObject({ entrada: 'fuera' });
    expect(base.filas[0].revertido_en).toBeTruthy();
  });

  it('con la caja cerrada espera, lo dice, y entra al abrir', async () => {
    const { s, base } = armar();
    base.turno = null;
    base.avisos = [aviso('a', 5), aviso('b', 4), aviso('c', 3)];
    base.enAloha[R1] = [
      enAloha('a', 50000, 'cash'),
      enAloha('b', 70000),
      enAloha('c', 90000, 'bank_transfer'),
    ];
    await s.ponerAlDia(1, true);
    expect(await s.esperando(1)).toEqual({
      cuantos: 3,
      efectivo: 50000,
      tarjetas: 70000,
      transferencias: 90000,
    });
    await s.alAbrir(1, 51);
    expect(base.filas.every((f) => f.turno_de_caja_id === 51)).toBe(true);
    expect(base.filas.every((f) => f.entrada === 'en_caja')).toBe(true);
    expect(await s.esperando(1)).toBeNull();
  });
});

describe('la transferencia que ya suma por la caja', () => {
  it('no se da también por pagada antes, y apagada no cambia nada', async () => {
    const { s, base } = armar();
    base.avisos = [aviso('a', 5)];
    base.enAloha[R1] = [enAloha('a', 90000, 'bank_transfer')];
    await s.ponerAlDia(1, true);
    expect(base.filas[0]).toMatchObject({
      entrada: 'en_caja',
      medio: 'transferencia',
    });
    const reservas = [{ reserva_id: R1, llegada: '2020-01-01' }];
    const pago = { id: 'a', metodo: 'bank_transfer', dia: '2020-01-02' };
    const enLaCaja = await s.enLaCaja(1, reservas);
    expect(enLaCaja?.(R1, pago as never)).toBe(true);
    expect(enLaCaja?.(R1, { ...pago, id: 'otro' } as never)).toBe(false);
    expect(enLaCaja?.('otra', pago as never)).toBe(false);
    expect(await armar('').s.enLaCaja(1, reservas)).toBeUndefined();
  });
});

describe('débito o crédito', () => {
  const conTarjeta = async () => {
    const a = armar();
    a.base.avisos = [aviso('a', 5), aviso('b', 4)];
    a.base.enAloha[R1] = [enAloha('a', 50000, 'cash'), enAloha('b', 70000)];
    await a.s.ponerAlDia(1, true);
    return a;
  };

  it('se marca la tarjeta, no el efectivo', async () => {
    const { s, base } = await conTarjeta();
    await expect(s.marcarTarjeta(CAMILA, 1, 'debito')).rejects.toThrow(
      'ya no está',
    );
    expect(await s.marcarTarjeta(CAMILA, 2, 'credito')).toBe(R1);
    expect(base.filas[1].medio).toBe('credito');
  });

  it('con la caja cerrada ya no lo cambia recepción', async () => {
    const { s, base } = await conTarjeta();
    base.turno = { ...base.turno!, cerrada_en: hace(1) };
    await expect(s.marcarTarjeta(CAMILA, 2, 'credito')).rejects.toThrow(
      'ya se cerró',
    );
  });

  it('al pedir la boleta queda marcada con lo elegido', async () => {
    const { s, base } = await conTarjeta();
    await s.marcarLasDeLaReserva(1, R1, 'efectivo');
    expect(base.filas[1].medio).toBe('tarjeta');
    await s.marcarLasDeLaReserva(1, R1, 'debito');
    expect(base.filas.map((f) => f.medio)).toEqual(['efectivo', 'debito']);
  });
});

describe('quien revisa decide', () => {
  it('el anulado tarde: se quita del cierre o se queda', async () => {
    const { s, base } = armar();
    base.avisos = [aviso('a', 60)];
    base.enAloha[R1] = [enAloha('a', 50000)];
    await s.ponerAlDia(1, true);
    base.turno = { ...base.turno!, cerrada_en: hace(30) };
    base.avisos.push(aviso('a', 10, 'booking.payment_reverted'));
    await s.ponerAlDia(1, true);
    // Sigue sumando, y pregunta.
    expect(base.filas[0]).toMatchObject({
      entrada: 'en_caja',
      anulacion: 'pendiente',
      revertido_en: null,
    });
    expect(await s.decidir(CAMILA, 50, 1, false)).toBe(true);
    expect(base.filas[0]).toMatchObject({
      anulacion: 'aceptada',
      revertido_por_nombre: 'Camila Carvajal',
    });
    await expect(s.decidir(CAMILA, 50, 1, false)).rejects.toThrow(
      'ya se había decidido',
    );
  });
});
