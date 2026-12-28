import type { ReservaDeAloha } from 'src/aloha/reservas.repository';
import { filasDeCobro, type PagoRegistrado } from '../aloha/cobro';
import {
  anular,
  reacomodar,
  transferenciaEnLaCaja,
  ubicar,
  yaEnLoDeAntes,
  type PagoGuardado,
  type TurnoParaUbicar,
} from '../aloha/entrada-automatica';
import { conLoRegistrado } from '../aloha/por-boletear';

// LOS PAGOS DE ALOHA ENTRAN SOLOS (doc 26 §7.5), con el caso real de la
// VDSQ-001046, del 26 y 27-12-2026.

const DESDE = '2026-12-20T00:00:00Z';
const T47: TurnoParaUbicar = {
  id: 47,
  abierta_en: '2026-12-26T12:00:00Z',
  cerrada_en: '2026-12-26T23:06:00Z',
  revisado_en: null,
};
const T48: TurnoParaUbicar = {
  id: 48,
  abierta_en: '2026-12-27T11:40:00Z',
  cerrada_en: null,
  revisado_en: null,
};
const TURNOS = [T48, T47];

let ids = 0;
const fila = (p: Partial<PagoGuardado> = {}): PagoGuardado => ({
  id: ++ids,
  pago_id: `t${ids}`,
  origen: 'aloha',
  reserva_id: 'r1',
  monto: 222000,
  metodo: 'card',
  medio: 'tarjeta',
  partes: null,
  conceptos: null,
  registrado_en: '2026-12-26T15:00:00Z',
  pagado_el: '2026-12-26',
  turno_de_caja_id: 47,
  revertido_en: null,
  entrada: 'en_caja',
  motivo: null,
  anulacion: null,
  ...p,
});
const aMano = (p: Partial<PagoGuardado> = {}) =>
  fila({ origen: 'eventia', metodo: 'manual', entrada: null, ...p });

const RESERVA = { total: 252000, pagado: 222000, moneda: 'CLP' };
const llega = (
  p: Partial<Parameters<typeof ubicar>[0]> = {},
  suyos: PagoGuardado[] = [],
  turnos = TURNOS,
  reserva: typeof RESERVA | null = RESERVA,
) =>
  ubicar(
    {
      reserva_id: 'r1',
      monto: 222000,
      metodo: 'card',
      moneda: 'CLP',
      entra: true,
      registrado_en: '2026-12-27T15:00:00Z',
      pagado_el: '2026-12-27',
      ...p,
    },
    suyos,
    turnos,
    reserva,
    DESDE,
  );

describe('dónde cae el pago que llega', () => {
  it('con la caja abierta entra: el efectivo y la transferencia solos, la tarjeta sin marcar', () => {
    expect(llega()).toEqual({
      entrada: 'en_caja',
      turno_de_caja_id: 48,
      motivo: null,
      medio: 'tarjeta',
    });
    expect(llega({ metodo: 'cash' })).toMatchObject({
      entrada: 'en_caja',
      medio: 'efectivo',
    });
    expect(llega({ metodo: 'bank_transfer' })).toEqual({
      entrada: 'en_caja',
      turno_de_caja_id: 48,
      motivo: null,
      medio: 'transferencia',
    });
  });

  it('web, canal, dólares y devoluciones quedan fuera', () => {
    for (const p of [
      { metodo: 'aloha' },
      { metodo: 'channel' },
      { moneda: 'USD' },
      { entra: false },
    ])
      expect(llega(p)).toMatchObject({
        entrada: 'fuera',
        turno_de_caja_id: null,
      });
  });

  it('con la caja cerrada espera a la próxima', () => {
    const cerrada = { ...T48, cerrada_en: '2026-12-27T23:00:00Z' };
    expect(
      llega({ registrado_en: '2026-12-27T23:30:00Z' }, [], [cerrada, T47]),
    ).toMatchObject({ entrada: 'sin_caja', turno_de_caja_id: null });
  });

  it('leído tarde entra a la caja que estaba abierta; aprobada, se pregunta', () => {
    const p = {
      registrado_en: '2026-12-26T20:00:00Z',
      pagado_el: '2026-12-26',
    };
    expect(llega(p)).toMatchObject({
      entrada: 'en_caja',
      turno_de_caja_id: 47,
    });
    const aprobada = { ...T47, revisado_en: '2026-12-27T13:00:00Z' };
    expect(llega(p, [], [T48, aprobada])).toMatchObject({
      entrada: 'por_revisar',
      motivo: 'caja_aprobada',
      turno_de_caja_id: 47,
    });
  });

  it('con fecha de una caja cerrada no suma sola en ninguna', () => {
    expect(llega({ pagado_el: '2026-12-26' })).toMatchObject({
      entrada: 'por_revisar',
      motivo: 'otro_dia',
      turno_de_caja_id: 47,
    });
  });
});

describe('ningún peso cuenta dos veces', () => {
  it('lo que ya se registró a mano no vuelve a sumar', () => {
    expect(llega({}, [aMano({ turno_de_caja_id: 48 })]).entrada).toBe(
      'ya_registrado',
    );
    // Una transferencia a mano no cubre una tarjeta de Aloha.
    expect(
      llega({ monto: 50000 }, [aMano({ medio: 'transferencia' })], TURNOS, {
        ...RESERVA,
        total: 500000,
      }).entrada,
    ).toBe('en_caja');
  });

  it('la transferencia a mano cubre la de Aloha, y no el efectivo del mismo día', () => {
    // Los $546.000 del 26-12: a mano en Eventia y también en Aloha.
    const RESERVA_728 = { total: 728000, pagado: 728000, moneda: 'CLP' };
    const mano = aMano({ monto: 146000, medio: 'transferencia' });
    const efectivo = llega({ monto: 50000, metodo: 'cash' }, [mano], TURNOS, {
      ...RESERVA_728,
      pagado: 232000,
    });
    expect(efectivo.entrada).toBe('en_caja');
    const suyos = [
      mano,
      fila({ monto: 50000, metodo: 'cash', medio: 'efectivo' }),
    ];
    expect(
      llega({ monto: 146000, metodo: 'bank_transfer' }, suyos, TURNOS, {
        ...RESERVA_728,
        pagado: 378000,
      }).entrada,
    ).toBe('ya_registrado');
  });

  it('a mano en partes: cada una cubre lo suyo, y lo aparte sale primero del mesón', () => {
    const mano = aMano({
      monto: 130000,
      medio: 'efectivo',
      partes: [
        { medio: 'efectivo', monto: 30000 },
        { medio: 'transferencia', monto: 100000 },
      ],
      conceptos: [{ cantidad: 1, precio: 30000, aparte: true }],
    });
    const grande = { ...RESERVA, total: 900000 };
    const cae = (monto: number, metodo: string) =>
      llega({ monto, metodo }, [mano], TURNOS, grande).entrada;
    expect(cae(100000, 'bank_transfer')).toBe('ya_registrado');
    expect(cae(30000, 'cash')).toBe('en_caja');
  });

  it('pagada de más: espera a que alguien diga', () => {
    // A mano $100.000 y en Aloha $222.000 de una reserva de $252.000.
    expect(llega({}, [aMano({ monto: 100000 })])).toMatchObject({
      entrada: 'por_revisar',
      motivo: 'doble',
    });
  });

  it('lo comprado aparte no cubre: no está en Aloha', () => {
    const conTinaja = aMano({
      monto: 222000,
      conceptos: [{ cantidad: 1, precio: 30000, aparte: true }],
    });
    expect(llega({}, [conTinaja]).entrada).not.toBe('ya_registrado');
  });

  it('un pago a mano de mucho antes de prenderla no tapa uno nuevo', () => {
    const viejo = aMano({ registrado_en: '2026-12-10T15:00:00Z' });
    expect(
      llega({}, [viejo], TURNOS, { ...RESERVA, total: 900000 }).entrada,
    ).toBe('en_caja');
  });

  it('la 1046 entera: 252 a mano son los 222 y los 30 de Aloha', () => {
    const mano = aMano({ monto: 252000, medio: 'debito' });
    const suyos = [mano];
    const a = llega({ pagado_el: '2026-12-26' }, suyos);
    expect(a.entrada).toBe('ya_registrado');
    suyos.push(fila(a));
    // La anulan al otro día: no estaba sumando, así que solo se quita.
    const [cambio] = anular(suyos[1], [mano], TURNOS);
    expect(cambio.cambio).toEqual({ revertir: true });
    suyos[1].revertido_en = '2026-12-27T16:12:00Z';
    // La vuelven a escribir, y aparte los 30 en efectivo.
    const b = llega(
      { registrado_en: '2026-12-27T16:17:00Z', pagado_el: '2026-12-26' },
      suyos,
    );
    expect(b.entrada).toBe('ya_registrado');
    suyos.push(fila({ registrado_en: '2026-12-27T16:17:00Z', ...b }));
    const treinta = llega(
      { metodo: 'cash', monto: 30000, pagado_el: '2026-12-26' },
      suyos,
      TURNOS,
      { ...RESERVA, pagado: 252000 },
    );
    expect(treinta.entrada).toBe('ya_registrado');
  });
});

describe('lo que se anula en Aloha', () => {
  it('con su caja abierta sale; con la caja cerrada lo decide quien revisa', () => {
    const abierto = fila({ turno_de_caja_id: 48 });
    expect(anular(abierto, [], TURNOS)).toEqual([
      { id: abierto.id, cambio: { revertir: true } },
    ]);
    const cerrado = fila();
    expect(anular(cerrado, [], TURNOS)).toEqual([
      { id: cerrado.id, cambio: { anulacion: 'pendiente' } },
    ]);
    // Dos avisos de lo mismo no hacen nada nuevo.
    expect(anular({ ...cerrado, anulacion: 'pendiente' }, [], TURNOS)).toEqual(
      [],
    );
  });

  it('anulado y vuelto a escribir: la caja cerrada no se mueve', () => {
    const primero = fila({ anulacion: 'pendiente', medio: 'credito' });
    expect(llega({ pagado_el: '2026-12-26' }, [primero]).entrada).toBe(
      'reemplaza',
    );
    // Y si el segundo llegó antes que la anulación, queda igual.
    const uno = fila({ medio: 'credito' });
    const dos = fila({
      registrado_en: '2026-12-27T16:17:00Z',
      entrada: 'por_revisar',
      motivo: 'otro_dia',
    });
    expect(anular(uno, [dos], TURNOS)).toEqual([
      { id: uno.id, cambio: { anulacion: 'descartada' } },
      {
        id: dos.id,
        cambio: { entrada: 'reemplaza', turno_de_caja_id: null, motivo: null },
      },
    ]);
  });

  it('vuelto a escribir en el mismo turno, conserva débito o crédito', () => {
    const marcado = fila({
      medio: 'credito',
      turno_de_caja_id: 48,
      revertido_en: '2026-12-27T14:00:00Z',
    });
    expect(llega({}, [marcado])).toMatchObject({
      entrada: 'en_caja',
      medio: 'credito',
    });
  });
});

describe('cuando se quita el pago a mano', () => {
  const cubierto = (p: Partial<PagoGuardado> = {}) =>
    fila({
      entrada: 'ya_registrado',
      turno_de_caja_id: 48,
      registrado_en: '2026-12-27T15:00:00Z',
      pagado_el: '2026-12-27',
      ...p,
    });

  it('el de Aloha entra en su lugar', () => {
    const p = cubierto();
    const mano = aMano({ revertido_en: '2026-12-27T16:00:00Z' });
    expect(reacomodar([mano, p], TURNOS, RESERVA, DESDE)).toEqual([
      {
        id: p.id,
        cambio: { entrada: 'en_caja', motivo: null, turno_de_caja_id: 48 },
      },
    ]);
    // Con el de a mano todavía puesto no cambia nada.
    expect(reacomodar([aMano(), p], TURNOS, RESERVA, DESDE)).toEqual([]);
  });

  it('en una caja cerrada no entra solo', () => {
    const p = cubierto({
      registrado_en: '2026-12-26T15:00:00Z',
      pagado_el: '2026-12-26',
      turno_de_caja_id: 47,
    });
    expect(reacomodar([p], TURNOS, RESERVA, DESDE)[0].cambio).toMatchObject({
      entrada: 'por_revisar',
      motivo: 'manual_quitado',
      turno_de_caja_id: 47,
    });
  });

  it('al anularse el repetido, el que esperaba entra', () => {
    const p = fila({
      entrada: 'por_revisar',
      motivo: 'doble',
      turno_de_caja_id: 48,
      registrado_en: '2026-12-27T15:00:00Z',
      pagado_el: '2026-12-27',
    });
    expect(reacomodar([p], TURNOS, RESERVA, DESDE)[0].cambio.entrada).toBe(
      'en_caja',
    );
  });
});

describe('lo que falta cobrar', () => {
  const reserva = {
    reserva_id: 'r1',
    llegada: '2026-12-27',
    salida: '2026-12-28',
    estado: 'checked_in',
    total: 200000,
    pagado: 200000,
    moneda: 'CLP',
    canal: 'direct',
    pagado_antes: 80000,
    cobro_cerrado_en: null,
  } as unknown as ReservaDeAloha;
  const p = (x: Partial<PagoRegistrado>) =>
    ({
      id: 1,
      reserva_id: 'r1',
      medio: 'efectivo',
      registrado_por_nombre: null,
      turno_de_caja_id: 48,
      origen: 'aloha',
      ...x,
    }) as PagoRegistrado;
  const abono = p({ monto: 80000, registrado_en: '2026-12-26T15:00:00Z' });
  const saldo = p({
    id: 2,
    monto: 120000,
    registrado_en: '2026-12-27T15:00:00Z',
  });

  it('el abono de antes de llegar no se resta dos veces', () => {
    expect(yaEnLoDeAntes(reserva, abono)).toBe(true);
    expect(yaEnLoDeAntes(reserva, { ...abono, origen: 'eventia' })).toBe(false);
    const falta = (pagos: PagoRegistrado[]) =>
      filasDeCobro([reserva], pagos, new Map(), '2026-12-27', 48)[0].falta;
    expect(falta([abono])).toBe(120000);
    expect(falta([abono, saldo])).toBe(0);
  });

  it('ni en la boleta: se boletea lo pagado, una vez', () => {
    expect(
      conLoRegistrado({ ...reserva, pagado: 80000 }, [abono, saldo]).pagado,
    ).toBe(200000);
  });

  it('la transferencia del día suma por la caja: no va también en lo de antes', () => {
    const r = { llegada: '2026-12-27' };
    const de = (
      dia: string,
      f?: Partial<PagoGuardado>,
      metodo = 'bank_transfer',
    ) =>
      transferenciaEnLaCaja(
        r,
        { metodo, dia },
        f && fila({ medio: 'transferencia', ...f }),
        DESDE,
      );
    const hoy = { registrado_en: '2026-12-27T15:00:00Z' };
    // Hecha ayer y anotada al llegar: suma por la caja.
    expect(de('2026-12-26', hoy)).toBe(true);
    expect(de('2026-12-27', { ...hoy, entrada: 'ya_registrado' })).toBe(true);
    // El abono de antes de llegar ya está en lo de antes.
    expect(de('2026-12-26', { registrado_en: '2026-12-26T15:00:00Z' })).toBe(
      false,
    );
    expect(de('2026-12-27', { ...hoy, entrada: 'fuera' })).toBe(false);
    // Con el aviso en camino decide el día.
    expect(de('2026-12-27')).toBe(true);
    expect(de('2026-12-26')).toBe(false);
    expect(de('2026-12-27', undefined, 'aloha')).toBe(false);
  });
});
