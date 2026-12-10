import {
  lecturaDelComprobante,
  medioDelArchivo,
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
