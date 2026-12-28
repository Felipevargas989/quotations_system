import type { ReservaDeAloha } from 'src/aloha/reservas.repository';
import { documentoDeLaReserva } from '../aloha/por-boletear';
import type { PagoDeAlohaDelTurno } from '../caja/caja.repository';
import { entradasDelTurno, estadoDeLaCabana } from '../caja/entradas';

// EL DOCUMENTO DE CADA CABAÑA (doc 26 §7.2) Y LO REGISTRADO EN EL TURNO
// (doc 19 §9.87). Felipe, 16-12-2026.

const HOY = '2026-12-16';
// La 992: $144.738 de Airbnb y $30.000 de extras en recepción.
const la992 = (r: Partial<ReservaDeAloha> = {}) =>
  ({
    reserva_id: 'r1',
    llegada: HOY,
    estado: 'confirmed',
    total: 174738,
    pagado: 144738,
    pagado_antes: 144738,
    moneda: 'CLP',
    ...r,
  }) as ReservaDeAloha;
const PAGO = { reserva_id: 'r1', monto: 30000, registrado_en: `${HOY}T22:40Z` };
const hecho = (monto: number, enCamino = false) => ({
  monto,
  enCamino,
  ultimo: `${HOY}T23:00Z`,
  tipo: 39,
});

describe('el documento de la cabaña (doc 26 §7.2)', () => {
  it('con el pago registrado se pide todo, aunque falte el check-in', () => {
    expect(documentoDeLaReserva(la992(), [], undefined, HOY)).toMatchObject({
      por_pedir: 0,
      pagado: 144738,
    });
    expect(documentoDeLaReserva(la992(), [PAGO], undefined, HOY)).toMatchObject(
      { por_pedir: 174738, en_camino: false },
    );
  });

  it('solicitada, emitida y con un pago nuevo después', () => {
    const d = (b: ReturnType<typeof hecho>) =>
      documentoDeLaReserva(la992(), [PAGO], b, HOY);
    expect(estadoDeLaCabana(d(hecho(174738, true)))).toBe('solicitada');
    expect(estadoDeLaCabana(d(hecho(174738)))).toBe('emitida');
    expect(d(hecho(144738)).por_pedir).toBe(30000);
    expect(estadoDeLaCabana(d(hecho(144738)))).toBe('sin_pedir');
  });

  it('en otra moneda con abono previo, los pesos se escriben', () => {
    const usd = la992({
      moneda: 'USD',
      total: 289,
      pagado: 100,
      pagado_antes: 100,
    });
    expect(documentoDeLaReserva(usd, [PAGO], undefined, HOY)).toMatchObject({
      por_pedir: 0,
      pide_monto: true,
    });
  });
});

describe('lo registrado en el turno, uno por uno (§9.87)', () => {
  const pago = {
    id: 1,
    reserva_id: 'r1',
    turno_de_caja_id: 39,
    codigo: 'VDSQ-000992',
    huesped: 'Roberto',
    cabana: 'Cabaña 4',
    monto: 30000,
    metodo: 'debito',
    medio: 'debito',
    registrado_en: '2026-12-16T22:40:00Z',
  } as PagoDeAlohaDelTurno;
  const doc = (d: object) => ({
    id: 5,
    tipo: 39,
    folio: null,
    estado: 'solicitud_pendiente',
    total: 15000,
    medio_de_pago: 'efectivo',
    emitido_en: '2026-12-16T15:00:00Z',
    detalle: [{ descripcion: 'Vino' }, { descripcion: 'Agua' }],
    ...d,
  });

  it('cabañas y ventas por hora; la boleta de la cabaña no se repite', () => {
    const e = entradasDelTurno(
      [pago],
      [
        doc({ solicitud_id: 5 }),
        doc({ id: 6, aloha_reserva_id: 'r1', total: 174738 }),
        doc({ id: 7, estado: 'rechazado' }),
        doc({
          id: 8,
          estado: 'emitido',
          folio: 812,
          emitido_en: '2026-12-17T01:00:00Z',
        }),
      ],
      () => 'solicitada',
    );
    expect(e.map((x) => [x.clase, x.titulo, x.monto, x.documento])).toEqual([
      ['venta', 'Vino, Agua', 15000, 'solicitada'],
      ['cabana', 'Cabaña 4 · Roberto', 30000, 'solicitada'],
      ['venta', 'Vino, Agua', 15000, 'emitida'],
    ]);
    expect(e[2].folio).toBe(812);
  });

  it('dice qué se cobró en la cabaña; sin extras, la reserva (§7.3)', () => {
    const conceptos = [
      { nombre: 'Tinaja', cantidad: 1, precio: 30000, tarifario_id: 1 },
    ];
    const detalle = (p: PagoDeAlohaDelTurno) =>
      entradasDelTurno([p], [], () => 'solicitada')[0].detalle;
    expect(detalle({ ...pago, conceptos })).toBe('Tinaja');
    expect(detalle(pago)).toBe('VDSQ-000992');
  });

  it('la tarjeta que entró de Aloha se marca; un abono dice «al check-in» (doc 26 §7.5)', () => {
    const una = (p: Partial<PagoDeAlohaDelTurno>) =>
      entradasDelTurno([{ ...pago, ...p }], [], () => 'al_check_in')[0];
    const deAloha = { origen: 'aloha' as const, medio: 'tarjeta' as const };
    expect(una(deAloha)).toMatchObject({
      tarjeta_de: 1,
      documento: 'al_check_in',
    });
    expect(una({ ...deAloha, medio: 'efectivo' }).tarjeta_de).toBeUndefined();
    expect(una({}).tarjeta_de).toBeUndefined();
    const nada = { por_pedir: 0, pide_monto: false, en_camino: false };
    expect(estadoDeLaCabana({ ...nada, boleteado: 0 })).toBe('al_check_in');
    expect(estadoDeLaCabana({ ...nada, boleteado: 1 })).toBe('emitida');
  });
});
