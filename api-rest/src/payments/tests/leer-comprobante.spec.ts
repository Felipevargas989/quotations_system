import {
  instruccionesDelComprobante,
  lecturaDelComprobante,
  medioDelArchivo,
  motivoDelRechazo,
  rutaDelComprobante,
} from '../comprobantes/leer-comprobante';

const HOY = '2026-12-10';

describe('lecturaDelComprobante', () => {
  it('propone monto, fecha y medio', () => {
    expect(
      lecturaDelComprobante(
        {
          es_comprobante_de_pago: true,
          monto: 1376000,
          fecha: '2026-12-01',
          medio: 'Transferencia',
        },
        HOY,
      ),
    ).toEqual({
      propuesta: {
        monto: 1376000,
        fecha: '2026-12-01',
        medio: 'Transferencia',
      },
      avisos: [],
    });
  });

  it('el número de operación se limpia para compararlo; la hora, solo si es una hora', () => {
    const con = (operacion: unknown, hora: unknown) =>
      lecturaDelComprobante(
        {
          es_comprobante_de_pago: true,
          monto: 5000,
          fecha: '2026-12-01',
          medio: 'Transferencia',
          operacion,
          hora,
        },
        HOY,
      );
    expect(con(' 000-153 115 ', '15:41')).toEqual(
      expect.objectContaining({ operacion: '153115', hora: '15:41' }),
    );
    const r = con('08', '25:99');
    expect(r.operacion).toBeUndefined();
    expect(r.hora).toBeUndefined();
  });

  it('un abono visto en el banco vale, sin el número ni la hora (la glosa trae el RUT)', () => {
    expect(
      lecturaDelComprobante(
        {
          movimiento_del_banco: 'abono',
          es_comprobante_de_pago: false,
          monto: 2640600,
          fecha: '2026-11-13',
          medio: 'Transferencia',
          operacion: '0651752396',
          hora: '10:00',
        },
        HOY,
      ),
    ).toEqual({
      propuesta: {
        monto: 2640600,
        fecha: '2026-11-13',
        medio: 'Transferencia',
      },
      avisos: [],
    });
  });

  it('un cargo del banco no vale: es plata que salió', () => {
    const r = lecturaDelComprobante(
      {
        movimiento_del_banco: 'cargo',
        es_comprobante_de_pago: true,
        monto: 450000,
        fecha: '2026-11-14',
        medio: 'Transferencia',
      },
      HOY,
    );
    expect(r.propuesta).toBeNull();
  });

  it('el comprobante «operación Express» del Banco de Chile vale, con su número y su hora (casos 499 y 887)', () => {
    expect(
      lecturaDelComprobante(
        {
          movimiento_del_banco: '',
          es_comprobante_de_pago: true,
          monto: 1446000,
          fecha: '2026-12-09',
          medio: 'Transferencia',
          operacion: '6049149046',
          hora: '20:31',
        },
        HOY,
      ),
    ).toEqual({
      propuesta: {
        monto: 1446000,
        fecha: '2026-12-09',
        medio: 'Transferencia',
      },
      avisos: [],
      operacion: '6049149046',
      hora: '20:31',
    });
    const texto = instruccionesDelComprobante();
    expect(texto).toContain('Comprobante de la operación Express');
    expect(texto).toContain('La operación se ha iniciado');
  });

  it('el motivo de un rechazo no lleva montos ni nombres', () => {
    expect(
      motivoDelRechazo({
        movimiento_del_banco: 'cargo',
        es_comprobante_de_pago: true,
        monto: 1446000,
        operacion: '6049149046',
      }),
    ).toBe('movimiento del banco «cargo», comprobante de pago: sí');
  });

  it('si no es un comprobante, no propone nada y lo dice', () => {
    const r = lecturaDelComprobante(
      {
        es_comprobante_de_pago: false,
        monto: 5000,
        fecha: '2026-12-01',
        medio: '',
      },
      HOY,
    );
    expect(r.propuesta).toBeNull();
    expect(r.avisos[0]).toMatch(/no parece un comprobante/);
  });

  it('fecha del futuro o inválida: no se propone', () => {
    const r = lecturaDelComprobante(
      {
        es_comprobante_de_pago: true,
        monto: 100,
        fecha: '2026-12-11',
        medio: '',
      },
      HOY,
    );
    expect(r.propuesta).toEqual({ monto: 100, fecha: null, medio: null });
    expect(r.avisos.join(' ')).toMatch(/posterior a hoy/);
    expect(
      lecturaDelComprobante(
        {
          es_comprobante_de_pago: true,
          monto: 100,
          fecha: '2026-02-30',
          medio: '',
        },
        HOY,
      ).propuesta?.fecha,
    ).toBeNull();
  });

  it('monto en 0, negativo o con decimales: no se propone', () => {
    for (const monto of [0, -5, 10.5, '100']) {
      expect(
        lecturaDelComprobante(
          {
            es_comprobante_de_pago: true,
            monto,
            fecha: '2026-12-01',
            medio: '',
          },
          HOY,
        ).propuesta?.monto,
      ).toBeNull();
    }
  });

  it('un medio que no es de los cinco no se propone', () => {
    expect(
      lecturaDelComprobante(
        {
          es_comprobante_de_pago: true,
          monto: 100,
          fecha: '2026-12-01',
          medio: 'Bitcoin',
        },
        HOY,
      ).propuesta?.medio,
    ).toBeNull();
  });

  it('nada legible: como si no fuera comprobante', () => {
    expect(
      lecturaDelComprobante(
        { es_comprobante_de_pago: true, monto: 0, fecha: '', medio: '' },
        HOY,
      ).propuesta,
    ).toBeNull();
    expect(lecturaDelComprobante(null, HOY).propuesta).toBeNull();
  });
});

describe('voucher de tarjeta con propina (Felipe, 11-12-2026)', () => {
  // Vouchers inventados: ningún dato de una tarjeta real.
  const voucher = (extra: Record<string, unknown>) =>
    lecturaDelComprobante(
      {
        es_comprobante_de_pago: true,
        fecha: '2026-12-09',
        medio: 'Tarjeta',
        ...extra,
      },
      HOY,
    );

  it('con propina: el monto es el consumo y la propina va aparte', () => {
    expect(
      voucher({ monto: 50000, propina: 5000, total: 55000, tarjeta: 'Débito' }),
    ).toEqual({
      propuesta: {
        monto: 50000,
        fecha: '2026-12-09',
        medio: 'Tarjeta',
        voucher: { propina: 5000, total: 55000, tarjeta: 'Débito' },
      },
      avisos: [],
    });
  });

  it('sin propina: consumo igual al total, sin avisos', () => {
    const r = voucher({
      monto: 120000,
      propina: 0,
      total: 120000,
      tarjeta: 'Crédito',
    });
    expect(r.propuesta?.voucher).toEqual({
      propina: 0,
      total: 120000,
      tarjeta: 'Crédito',
    });
    expect(r.avisos).toEqual([]);
  });

  it('leyó el total como consumo: se descuenta la propina', () => {
    const r = voucher({
      monto: 55000,
      propina: 5000,
      total: 55000,
      tarjeta: '',
    });
    expect(r.propuesta?.monto).toBe(50000);
    expect(r.propuesta?.voucher?.tarjeta).toBeNull();
    expect(r.avisos).toEqual([]);
  });

  it('leyó la propina y el total, pero no el consumo: los resta', () => {
    const r = voucher({ monto: 0, propina: 5000, total: 55000, tarjeta: '' });
    expect(r.propuesta?.monto).toBe(50000);
    expect(r.avisos).toEqual([]);
  });

  it.each([
    ['consumo y propina no dan el total', 48000, 5000],
    ['el consumo es menor que el total y no vio propina', 50000, 0],
    ['no dice la propina', 55000, undefined],
  ])('%s: no propone monto y lo avisa', (_caso, monto, propina) => {
    const r = voucher({ monto, propina, total: 55000, tarjeta: '' });
    expect(r.propuesta?.monto).toBeNull();
    expect(r.avisos).toEqual([
      'El voucher cobra $55.000 y no pude separar la propina: escribe a mano la cuota, sin la propina.',
    ]);
  });

  it('con propina y sin total: propone la cuota y pide revisarla', () => {
    const r = voucher({ monto: 50000, propina: 5000, total: 0, tarjeta: '' });
    expect(r.propuesta?.monto).toBe(50000);
    expect(r.avisos).toHaveLength(1);
  });

  it('no pudo separar la propina: sin monto y pide el consumo a mano', () => {
    const r = voucher({
      monto: 0,
      propina: 0,
      total: 55000,
      tarjeta: 'Débito',
    });
    expect(r.propuesta?.monto).toBeNull();
    expect(r.avisos).toContain(
      'El voucher cobra $55.000 y no pude separar la propina: escribe a mano la cuota, sin la propina.',
    );
  });

  it('una transferencia no trae voucher aunque la IA invente una propina', () => {
    const r = lecturaDelComprobante(
      {
        es_comprobante_de_pago: true,
        monto: 200000,
        fecha: '2026-12-01',
        medio: 'Transferencia',
        propina: 3000,
        total: 203000,
        tarjeta: 'Débito',
      },
      HOY,
    );
    expect(r.propuesta).toEqual({
      monto: 200000,
      fecha: '2026-12-01',
      medio: 'Transferencia',
    });
  });
});

describe('rutaDelComprobante', () => {
  it('la ruta nueva de la empresa', () => {
    expect(rutaDelComprobante('c7/payment-receipts/q1/p/a.jpg', 7, 'q1')).toBe(
      'c7/payment-receipts/q1/p/a.jpg',
    );
  });
  it('otra empresa: no', () => {
    expect(
      rutaDelComprobante('c8/payment-receipts/q1/p/a.jpg', 7, 'q1'),
    ).toBeNull();
  });
  it('la vieja, solo si es de esta cotización', () => {
    expect(rutaDelComprobante('payment-receipts/q1/a.jpg', 7, 'q1')).toBe(
      'payment-receipts/q1/a.jpg',
    );
    expect(rutaDelComprobante('payment-receipts/q2/a.jpg', 7, 'q1')).toBeNull();
  });
  it('la URL pública vieja y otras URL', () => {
    expect(
      rutaDelComprobante(
        'https://x.supabase.co/storage/v1/object/public/payment-receipts/payment-receipts/q1/a%20b.jpg?t=1',
        7,
        'q1',
      ),
    ).toBe('payment-receipts/q1/a b.jpg');
    expect(rutaDelComprobante('https://otro.com/a.jpg', 7, 'q1')).toBeNull();
    expect(rutaDelComprobante('c7/../c8/a.jpg', 7, 'q1')).toBeNull();
    expect(rutaDelComprobante(null, 7, 'q1')).toBeNull();
  });
});

describe('medioDelArchivo', () => {
  it('por tipo o extensión', () => {
    expect(medioDelArchivo('x.PDF')).toBe('application/pdf');
    expect(medioDelArchivo('x', 'image/png')).toBe('image/png');
    expect(medioDelArchivo('x.heic', 'image/heic')).toBeNull();
  });
});
