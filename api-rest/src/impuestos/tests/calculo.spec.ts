import { leerArchivo } from '../archivo';
import { calcularMeses, type MesDeImpuestos, vencimiento } from '../calculo';

const mes = (m: string, x: Partial<MesDeImpuestos> = {}): MesDeImpuestos => ({
  mes: m,
  ventas: [],
  compras: [],
  sin_aceptar: [],
  anticipos: [],
  honorarios: [],
  utm: 50_000,
  utm_siguiente: 50_000,
  declarado: null,
  pagado: null,
  registro_al: null,
  impuesto_unico: null,
  ...x,
});
const doc = (tipo: number, iva: number, exento = 0) => ({
  tipo,
  n: 1,
  neto: Math.round(iva / 0.19),
  exento,
  iva,
});
const anticipo = (monto: number) => ({
  proveedor: 'Carnes',
  folio: 1,
  fecha: '2026-01-10',
  monto,
});
/** Fija la tasa del PPM en 0,125%. */
const presentado = { '537': 0, '62': 1250, '563': 1_000_000, total: 1250 };

describe('el F29 del mes', () => {
  it('las notas de crédito restan y lo que sobra pasa al mes siguiente', () => {
    const [a, b] = calcularMeses([
      mes('2026-01', {
        ventas: [doc(33, 1000), doc(61, 200)],
        compras: [doc(33, 51_000), doc(61, 200)],
      }),
      mes('2026-02', { ventas: [doc(39, 90_000)] }),
    ]);
    expect(a).toMatchObject({ debito: 800, compras: 50_800, iva: 0 });
    expect(a.saldoSiguiente).toBe(50_000);
    expect(b).toMatchObject({ saldoAnterior: 50_000, iva: 40_000 });
  });

  it('el saldo se reajusta en UTM con dos decimales, como el SII', () => {
    const [, b] = calcularMeses([
      mes('2026-03', { compras: [doc(33, 3_297_018)] }),
      mes('2026-04', { utm: 69_889, utm_siguiente: 70_588 }),
    ]);
    expect(b.saldoAnterior).toBe(3_330_342);
  });

  it('el anticipo baja el IVA, nunca más de lo que hay que pagar', () => {
    const [a, b] = calcularMeses([
      mes('2026-01', {
        ventas: [doc(33, 300)],
        anticipos: [anticipo(100_500), anticipo(-200)],
      }),
      mes('2026-02', { ventas: [doc(33, 150_000)] }),
    ]);
    expect(a).toMatchObject({ anticipoUsado: 300, anticipoSiguiente: 100_000 });
    expect(b).toMatchObject({ anticipoUsado: 100_000, total: 50_000 });
  });

  it('suma PPM, honorarios e impuesto de los sueldos', () => {
    const r = calcularMeses([
      mes('2026-01', { declarado: presentado }),
      mes('2026-02', {
        ventas: [doc(33, 190_000, 1_000_000)],
        honorarios: [
          {
            nombre: 'Ana',
            folio: 1,
            fecha: '2026-02-01',
            bruto: 10_000,
            retencion: 1500,
          },
        ],
        impuesto_unico: 700,
      }),
    ])[1];
    expect(r.tasa).toBe(0.00125);
    expect(r.base).toBe(2_000_000);
    expect(r.total).toBe(190_000 + 2500 + 1500 + 700);
  });

  it('avisa cuando se presentó sin el saldo a favor, y cuánto cambia', () => {
    const r = calcularMeses([
      mes('2026-08', {
        compras: [doc(33, 500_000)],
        declarado: { '537': 500_000, '77': 500_000, total: 0 },
      }),
      mes('2026-09', {
        compras: [doc(33, 100_000)],
        declarado: { '537': 100_000, '77': 100_000, total: 0 },
      }),
      mes('2026-10', { ventas: [doc(33, 400_000)] }),
    ]);
    expect(r.map((m) => m.saldoSinUsar)).toEqual([0, 500_000, 0]);
    expect(r[2].total).toBe(300_000);
    expect(r[2].siSeCorrige).toEqual({ total: 0, saldoSiguiente: 200_000 });
  });

  it('una diferencia chica no es un aviso', () => {
    const r = calcularMeses([
      mes('2026-08', { compras: [doc(33, 50_000)] }),
      mes('2026-09', { declarado: { '537': 0, '77': 0, total: 0 } }),
    ]);
    expect(r[1].saldoSinUsar).toBe(0);
    expect(r[1].siSeCorrige).toBeNull();
  });

  it('con un mes faltante no inventa el saldo', () => {
    const r = calcularMeses([
      mes('2026-01', { compras: [doc(33, 50_000)] }),
      mes('2026-03'),
    ]);
    expect(r[1].saldoAnterior).toBe(0);
  });

  it('sin el detalle del F29 muestra lo pagado', () => {
    const [r] = calcularMeses([
      mes('2026-01', { pagado: { monto: 900, fecha: '2026-03-09' } }),
    ]);
    expect(r).toMatchObject({ estado: 'pagado', declarado: 900 });
  });

  it('vence el 20; en fin de semana, el lunes', () => {
    expect(vencimiento('2026-12')).toBe('2027-01-20');
    expect(vencimiento('2026-01')).toBe('2026-02-20');
    expect(vencimiento('2026-05')).toBe('2026-06-22');
    expect(vencimiento('2026-08')).toBe('2026-09-21');
  });
});

describe('el archivo del SII', () => {
  const con = (m: object) => JSON.stringify({ impuestos: [m] });
  it('lee un mes', () => {
    expect(
      leerArchivo(con({ mes: '2026-01', ventas: [], compras: [] }))[0],
    ).toMatchObject({ mes: '2026-01', declarado: null, pagado: null });
  });
  it.each([
    ['otra cosa'],
    ['{}'],
    [con({ mes: '2026-13', ventas: [], compras: [] })],
    [con({ mes: '2026-01', ventas: [{ tipo: 33 }], compras: [] })],
  ])('rechaza %s', (x) => {
    expect(() => leerArchivo(x)).toThrow();
  });
});
