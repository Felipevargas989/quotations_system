import { armarPanel, mesesEntre, type DatosDelPanel } from '../panel';

const cuenta = (
  codigo: string,
  clase: 'activo' | 'pasivo' | 'patrimonio' | 'resultado',
  grupo: string,
  mas = {},
) => ({
  codigo,
  nombre: codigo,
  clase,
  grupo,
  esBanco: false,
  saldoInicial: 0,
  ...mas,
});

// Diciembre: se vende 100 más 19 de IVA y se cobra; se gastan 40, que se
// deben. Enero sigue en curso. En el banco había 50 y salieron 5 sin asiento.
const datos = (): DatosDelPanel => ({
  cuentas: [
    cuenta('banco', 'activo', 'caja_y_bancos', {
      esBanco: true,
      saldoInicial: 50,
    }),
    cuenta('proveedores', 'pasivo', 'proveedores'),
    cuenta('iva', 'pasivo', 'impuestos'),
    cuenta('ventas', 'resultado', 'ingresos'),
    cuenta('comida', 'resultado', 'costo_directo'),
  ],
  meses: [
    { codigo: 'banco', mes: '2026-12', saldo: 119 },
    { codigo: 'ventas', mes: '2026-12', saldo: -100 },
    { codigo: 'iva', mes: '2026-12', saldo: -19 },
    { codigo: 'comida', mes: '2026-12', saldo: 40 },
    { codigo: 'proveedores', mes: '2026-12', saldo: -40 },
    { codigo: 'ventas', mes: '2027-01', saldo: -10 },
    { codigo: 'banco', mes: '2027-01', saldo: 10 },
  ],
  caja: [
    { linea: 'Eventos cobrados', mes: '2026-12', monto: 119 },
    { linea: 'Cargos por conciliar', mes: '2026-12', monto: -5 },
    { linea: 'Una línea nueva', mes: '2027-01', monto: 10 },
  ],
  sinAsiento: [{ codigo: 'banco', mes: '2026-12', monto: -5 }],
  proyeccion: [
    { tipo: 'resultado', clave: 'ventas', mes: '2027-01', monto: 30 },
    { tipo: 'caja', clave: 'Eventos cobrados', mes: '2027-02', monto: 70 },
  ],
  cerrados: [],
  carga: { origen: 'clay', asientos: 3, hechaEn: '2027-01-10T12:00:00Z' },
});

describe('el panel de contabilidad', () => {
  const p = armarPanel(datos());
  const seccion = (clave: string) =>
    p.resultado.find((g) => g.clave === clave)?.valores;

  it('llena los meses sin huecos y cruza el año', () => {
    expect(mesesEntre('2026-11', '2027-02')).toEqual([
      '2026-11',
      '2026-12',
      '2027-01',
      '2027-02',
    ]);
    expect(p.meses).toEqual(['2026-12', '2027-01', '2027-02']);
  });

  it('un mes que pasó y trae ventas por facturar queda por cerrar', () => {
    expect(p.porCerrar).toEqual([]);
    const d = datos();
    d.proyeccion.push({
      tipo: 'resultado',
      clave: 'ventas',
      mes: '2026-12',
      monto: 7,
    });
    const q = armarPanel(d);
    expect(q.porCerrar).toEqual(['2026-12']);
    expect(q.resultado[0].valores).toEqual([107, 40, 0]);
    // El balance sigue siendo solo lo anotado.
    expect(q.balance.totalActivo).toEqual(p.balance.totalActivo);
  });

  it('lo pasado es lo real; el mes en curso suma lo que falta', () => {
    expect(p.mesEnCurso).toBe('2027-01');
    expect(seccion('ingresos')).toEqual([100, 40, 0]);
    expect(seccion('costo_directo')).toEqual([-40, 0, 0]);
    expect(seccion('final')).toEqual([60, 40, 0]);
  });

  it('los ingresos salen por línea y suman lo mismo que la sección', () => {
    const d = datos();
    d.cuentas = d.cuentas.map((c) =>
      c.codigo === 'ventas'
        ? { ...c, codigo: '4.01.01.08', nombre: 'Eventos: alimentación' }
        : c,
    );
    d.meses = d.meses.map((m) =>
      m.codigo === 'ventas' ? { ...m, codigo: '4.01.01.08' } : m,
    );
    d.proyeccion = [];
    const [ingresos] = armarPanel(d).resultado;
    expect(ingresos.valores).toEqual([100, 10]);
    expect(ingresos.filas).toEqual([
      {
        clave: 'eventos',
        nombre: 'Eventos',
        valores: [100, 10],
        filas: [
          { clave: '4.01.01.08', nombre: 'Alimentación', valores: [100, 10] },
        ],
      },
    ]);
  });

  it('la caja parte de lo que había y ninguna línea se pierde', () => {
    expect(p.caja.inicial).toEqual([50, 164, 174]);
    expect(p.caja.flujo).toEqual([114, 10, 70]);
    expect(p.caja.saldo).toEqual([164, 174, 244]);
  });

  it('el balance cuadra cada mes, sin proyectar, con el resultado adentro', () => {
    const b = p.balance;
    expect(b.totalActivo).toEqual([169, 179]);
    b.totalActivo.forEach((x, i) =>
      expect(x).toBe(b.totalPasivo[i] + b.totalPatrimonio[i]),
    );
    const valores = (clave: string) =>
      b.patrimonio.find((g) => g.clave === clave)?.valores;
    expect(valores('resultado_del_ejercicio')).toEqual([60, 10]);
    expect(valores('resultados_anteriores')).toEqual([0, 60]);
    // El banco del balance es el mismo saldo de la caja.
    expect(b.activo[0].valores[0]).toBe(p.caja.saldo[0]);
  });

  it('sin libros no hay meses ni se cae', () => {
    const vacio = armarPanel({
      cuentas: [],
      meses: [],
      caja: [],
      sinAsiento: [],
      proyeccion: [],
      cerrados: [],
      carga: null,
    });
    expect(vacio.meses).toEqual([]);
    expect(vacio.mesEnCurso).toBeNull();
  });
});
