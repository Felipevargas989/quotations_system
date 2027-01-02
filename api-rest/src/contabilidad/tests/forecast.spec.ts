import { comprasPorEvento } from '../compras-de-eventos';
import { cuentasDeHoy } from '../cuentas';
import {
  calcularForecast,
  sumarDias,
  sumarMeses,
  type EntradaDelForecast,
  type EventoCerrado,
} from '../forecast';
import { diasConComida, repartirEvento } from '../lineas-de-evento';

const evento = (mas: Partial<EventoCerrado> = {}): EventoCerrado => ({
  id: 'e1',
  numero: 1,
  cliente: 'Club',
  fecha: '2027-01-10',
  hasta: '2027-01-10',
  total: 1_190_000,
  personas: 50,
  porFacturar: 1_190_000,
  porCobrar: 1_190_000,
  ...mas,
});
const cuenta = (codigo: string, grupo: string) => ({
  codigo,
  nombre: codigo,
  clase: 'resultado' as const,
  grupo,
  esBanco: false,
  saldoInicial: 0,
});

// Libros cargados el 10 de diciembre; nada cerrado hacia adelante.
const entrada = (): EntradaDelForecast => ({
  hoy: '2026-12-10',
  reglas: {
    costos: {},
    personal: { cuenta: 'staff', tasa: 0.1 },
    contratos: [],
    previred: 0.2,
    anticipos: { normal: 0 },
    fijos: {},
    mismoMesDelAnioAnterior: [],
    noSeProyectan: [],
    arriendoEnCaja: 0,
    convenioTgr: 0,
  },
  libros: {
    dia: '2026-12-10',
    cuentas: [],
    meses: [],
    caja: [],
    ventasPorCotizacion: [],
    deudas: [],
    cerrados: [],
  },
  eventos: [],
  cabanas: [],
  pagos: {},
  turnos: [],
});

const sumas = (e: EntradaDelForecast, clave: string) => {
  const t: Record<string, number> = {};
  for (const f of calcularForecast(e))
    if (f.clave === clave) t[f.mes] = (t[f.mes] ?? 0) + f.monto;
  return t;
};

describe('calcularForecast', () => {
  it('suma días y meses al cambiar de año', () => {
    expect(sumarDias('2026-12-10', 30)).toBe('2027-01-09');
    expect(sumarMeses('2026-12', 2)).toBe('2027-02');
    expect(sumarMeses('2027-01', -12)).toBe('2026-01');
  });

  it('vende sin IVA el mes del evento y cobra 30 días después de su último día', () => {
    const e = entrada();
    e.eventos = [evento({ fecha: '2027-01-28', hasta: '2027-02-03' })];
    expect(sumas(e, '4.01.01.01')).toEqual({ '2027-01': 1_000_000 });
    expect(sumas(e, 'Eventos cobrados')).toEqual({ '2027-03': 1_190_000 });
  });

  it('lo vencido se espera dentro de 15 días', () => {
    const e = entrada();
    e.hoy = '2026-12-20';
    e.eventos = [
      evento({ fecha: '2026-10-01', hasta: '2026-10-01', porFacturar: 0 }),
    ];
    expect(sumas(e, 'Eventos cobrados')).toEqual({ '2027-01': 1_190_000 });
    expect(sumas(e, '4.01.01.01')).toEqual({});
  });

  it('no repite la venta que los libros ya traen', () => {
    const e = entrada();
    e.eventos = [
      evento({ numero: 7, fecha: '2026-12-05', hasta: '2026-12-05' }),
    ];
    e.libros.ventasPorCotizacion = [{ numero: 7, neto: 600_000 }];
    expect(sumas(e, '4.01.01.01')).toEqual({ '2026-12': 400_000 });
  });

  it('un evento sin facturar sigue en su mes hasta que ese mes se cierra', () => {
    const e = entrada();
    e.hoy = '2027-01-02';
    e.libros.dia = '2027-01-02';
    e.libros.meses = [{ codigo: 'x', mes: '2026-11', saldo: 1 }];
    e.eventos = [evento({ fecha: '2026-12-11', hasta: '2026-12-11' })];
    expect(sumas(e, '4.01.01.01')).toEqual({ '2026-12': 1_000_000 });
    // Se cobra de aquí en adelante, aunque la venta sea de diciembre.
    expect(sumas(e, 'Eventos cobrados')).toEqual({ '2027-01': 1_190_000 });
    e.libros.cerrados = ['2026-12'];
    expect(sumas(e, '4.01.01.01')).toEqual({ '2027-01': 1_000_000 });
    e.libros.cerrados = ['2026-12', '2027-01'];
    expect(sumas(e, '4.01.01.01')).toEqual({ '2027-02': 1_000_000 });
    // Antes del primer mes de los libros no hay dónde ponerla.
    e.libros.cerrados = [];
    e.eventos = [evento({ fecha: '2026-10-11', hasta: '2026-10-11' })];
    expect(sumas(e, '4.01.01.01')).toEqual({ '2027-01': 1_000_000 });
  });

  it('lo por facturar va a su línea según los servicios, y suma lo mismo', () => {
    const e = entrada();
    e.eventos = [
      evento({
        porFacturar: 595_000,
        personas: 10,
        servicios: {
          variable_services: [
            {
              people: 20,
              items: [
                { nombre: 'Almuerzo', precio: 30_000 },
                { nombre: 'Alojamiento temporada alta', precio: 10_000 },
              ],
            },
            // Sin personas: las del evento.
            { items: [{ nombre: 'Ticket Diario', precio: 5_000 }] },
          ],
          fixed_services: [
            { codigo: '40', nombre: 'Salón', precio: 50_000 },
            { codigo: '157', nombre: 'Navidad', precio: 100_000 },
          ],
        },
      }),
    ];
    const ventas = calcularForecast(e).filter((f) =>
      f.clave.startsWith('4.01.01.'),
    );
    expect(ventas.map((f) => [f.clave, f.monto])).toEqual([
      ['4.01.01.08', 300_000],
      ['4.01.01.09', 100_000],
      ['4.01.01.11', 50_000],
      ['4.01.01.10', 50_000],
    ]);
  });

  it('el peso del redondeo va a la línea más grande', () => {
    const partes = repartirEvento(100, 1, {
      fixed_services: [
        { codigo: '40', precio: 1 },
        { codigo: '157', precio: 1 },
      ],
      variable_services: [{ items: [{ nombre: 'Once', precio: 1 }] }],
    });
    expect([...partes.values()]).toEqual([34, 33, 33]);
    expect(repartirEvento(100, 1, { fixed_services: [] })).toEqual(
      new Map([['4.01.01.01', 100]]),
    );
  });

  it('las cabañas ponen solo su saldo', () => {
    const e = entrada();
    e.cabanas = [
      {
        llegada: '2027-01-02',
        salida: '2027-01-04',
        total: 238_000,
        saldo: 119_000,
      },
    ];
    expect(sumas(e, '4.01.01.02')).toEqual({ '2027-01': 100_000 });
    expect(sumas(e, 'Cabañas por transferencia y agencias')).toEqual({
      '2027-01': 119_000,
    });
  });

  it('el costo sale de la venta completa, y el mobiliario sube con la gente', () => {
    const e = entrada();
    e.reglas.costos = { carne: { eventos: 0.1 } };
    e.reglas.mobiliario = {
      cuenta: 'sillas',
      desde: 120,
      grande: 0.09,
      chico: 0.01,
    };
    e.eventos = [
      evento({ porFacturar: 0 }),
      evento({ numero: 2, personas: 200, porFacturar: 0 }),
    ];
    expect(sumas(e, 'carne')).toEqual({ '2027-01': -200_000 });
    expect(sumas(e, 'sillas')).toEqual({ '2027-01': -100_000 });
    expect(sumas(e, 'Proveedores: costo directo')).toEqual({
      '2027-01': -357_000,
    });
  });

  it('cuenta el costo desde la última carga aunque el evento ya pasó', () => {
    const e = entrada();
    e.hoy = '2027-01-15';
    e.reglas.costos = { carne: { eventos: 0.1 } };
    e.eventos = [evento()];
    expect(sumas(e, 'carne')).toEqual({ '2027-01': -100_000 });
  });

  it('el personal de eventos es lo mayor entre los turnos y la regla', () => {
    const e = entrada();
    e.eventos = [evento()];
    e.turnos = [{ dia: '2027-01-10', monto: 30_000 }];
    expect(sumas(e, 'staff')).toEqual({ '2027-01': -100_000 });
    e.turnos = [{ dia: '2027-01-10', monto: 250_000 }];
    expect(sumas(e, 'Personal de eventos')).toEqual({ '2027-01': -250_000 });
  });

  it('un contrato para en su último mes y un bono no descuenta el sueldo', () => {
    const e = entrada();
    e.reglas.contratos = [
      { cuenta: 'planta', nombre: 'Uno', monto: 500_000, hasta: '2027-01' },
    ];
    e.libros.meses = [{ codigo: 'planta', mes: '2026-12', saldo: 50_000 }];
    expect(sumas(e, 'planta')).toEqual({
      '2026-12': -500_000,
      '2027-01': -500_000,
    });
    e.libros.meses = [{ codigo: 'planta', mes: '2026-12', saldo: 500_000 }];
    expect(sumas(e, 'planta')).toEqual({ '2027-01': -500_000 });
  });

  it('los gastos se promedian y en el mes en curso va solo lo que falta', () => {
    const e = entrada();
    e.libros.cuentas = [cuenta('luz', 'administracion')];
    e.libros.meses = [
      { codigo: 'luz', mes: '2026-10', saldo: 100 },
      { codigo: 'luz', mes: '2026-11', saldo: 300 },
      { codigo: 'luz', mes: '2026-12', saldo: 50 },
    ];
    const luz = sumas(e, 'luz');
    expect(luz['2026-12']).toBe(-150);
    expect(luz['2027-01']).toBe(-200);
  });

  it('desde el 26 no queda pago del mes por hacer', () => {
    const e = entrada();
    e.reglas.arriendoEnCaja = 1000;
    expect(sumas(e, 'Arriendo')['2026-12']).toBe(-1000);
    e.hoy = '2026-12-28';
    expect(sumas(e, 'Arriendo')['2026-12']).toBeUndefined();
    expect(sumas(e, 'Arriendo')['2027-01']).toBe(-1000);
  });

  it('el IVA se paga el mes siguiente y lo que sobra se arrastra', () => {
    const e = entrada();
    e.reglas.costos = { carne: { eventos: 1 } };
    e.eventos = [
      // Enero: compra y no factura, quedan 190.000 a favor.
      evento({ porFacturar: 0, porCobrar: 0 }),
      // Febrero: factura 380.000 de IVA y compra con 190.000.
      evento({
        fecha: '2027-02-10',
        hasta: '2027-02-10',
        porFacturar: 2_380_000,
        porCobrar: 0,
      }),
      // Marzo: factura 190.000 y no compra (total 0).
      evento({ fecha: '2027-03-10', hasta: '2027-03-10', total: 0 }),
    ];
    expect(sumas(e, 'Impuestos y convenio TGR')).toEqual({
      '2027-04': -190_000,
    });
  });

  it('las compras salen de las recetas, y sin receta, del porcentaje', () => {
    const e = entrada();
    e.reglas.costos = {
      carne: { eventos: 0.15 },
      verdura: { eventos: 0.05 },
      aseo: { eventos: 0.01 },
    };
    e.reglas.porReceta = ['carne', 'verdura'];
    e.eventos = [evento({ compras: 400_000 }), evento({ numero: 2 })];
    expect(sumas(e, 'carne')).toEqual({ '2027-01': -450_000 });
    expect(sumas(e, 'verdura')).toEqual({ '2027-01': -150_000 });
    expect(sumas(e, 'aseo')).toEqual({ '2027-01': -20_000 });
  });

  it('suma los insumos de la receta por persona, con su merma', () => {
    const compras = comprasPorEvento(
      [
        {
          service_type: 'variable',
          service_id: 9,
          item_kind: 'insumo',
          supply_id: 1,
          qty_per_person: '200',
          unit: 'gr',
        },
      ],
      [{ id: 1, price: '8000', waste_pct: '20' }],
      { variable: [], fixed: [] },
    );
    const items = [{ codigo: '9', nombre: 'Asado' }];
    expect(compras({ variable_services: [{ people: 5, items }] }, 10)).toBe(
      10_000,
    );
    expect(compras(null, 10)).toBe(0);
  });

  it('la cuadrilla va por día con comida: la cocina una vez, los garzones por cliente', () => {
    const e = entrada();
    e.reglas.personal.cuadrilla = {
      porCliente: [{ cargo: 'Garzón', personas: 2, monto: 30 }],
      porDia: [{ cargo: 'Cocina', personas: 1, monto: 40 }],
    };
    const caja = (day: number, nombre = 'Almuerzo') => ({
      day,
      items: [{ nombre, precio: 1 }],
    });
    const servicios = {
      variable_services: [caja(1), caja(1), caja(2), caja(3, 'Alojamiento')],
    };
    const dias = { fecha: '2027-01-30', hasta: '2027-02-01', servicios };
    expect(diasConComida(dias.fecha, dias.hasta, servicios)).toEqual([
      '2027-01-30',
      '2027-01-31',
    ]);
    e.eventos = [
      evento(dias),
      // Mismo cliente: el 31 sale un grupo y entra otro.
      evento({ ...dias, numero: 2, fecha: '2027-01-31' }),
      evento({ ...dias, numero: 3, cliente: 'Otro', hasta: '2027-01-30' }),
    ];
    // 30: 40 + 2 clientes × 60. 31: 40 + 60. 1 de febrero: 40 + 60.
    expect(sumas(e, 'staff')).toEqual({ '2027-01': -260, '2027-02': -100 });
  });

  it('un costo parejo va todos los meses y también sale de la caja', () => {
    const e = entrada();
    e.reglas.parejos = ['gas'];
    e.libros.cuentas = [cuenta('gas', 'costo_directo')];
    e.libros.meses = [
      { codigo: 'gas', mes: '2026-10', saldo: 100 },
      { codigo: 'gas', mes: '2026-11', saldo: 300 },
    ];
    expect(sumas(e, 'gas')['2027-12']).toBe(-200);
    expect(sumas(e, 'Proveedores: costo directo')['2027-12']).toBe(-238);
  });

  it('suma las compras decididas y llega hasta el diciembre que viene', () => {
    const e = entrada();
    e.eventos = [evento({ fecha: '2028-06-01', hasta: '2028-06-01' })];
    e.reglas.puntuales = [
      {
        tipo: 'caja',
        mes: '2027-03',
        clave: 'Inversión',
        detalle: 'Sillas',
        monto: -500_000,
      },
    ];
    e.reglas.arriendoEnCaja = 1;
    expect(sumas(e, 'Inversión')).toEqual({ '2027-03': -500_000 });
    expect(Object.keys(sumas(e, 'Arriendo')).sort().pop()).toBe('2027-12');
  });

  it('la deuda se paga el mes elegido, y sin fecha no entra a la caja', () => {
    const e = entrada();
    e.libros.deudas = ['a', 'b', 'c', 'd'].map((clave) => ({
      clave,
      nombre: clave,
      monto: 1000,
    }));
    // «c» eligió un mes que ya pasó: vuelve a los 15 días.
    e.pagos = { a: '2027-03', b: '', c: '2026-11' };
    expect(sumas(e, 'Deuda actual con proveedores')).toEqual({
      '2026-12': -2000,
      '2027-03': -1000,
    });
    expect(cuentasDeHoy(e, '2026-01-01').porPagar.map((p) => p.mes)).toEqual([
      '2027-03',
      '',
      '2026-12',
      '2026-12',
    ]);
  });

  it('por cobrar son los eventos hechos, con su factura y su vencimiento', () => {
    const e = entrada();
    const hecho = { fecha: '2026-11-20', hasta: '2026-11-21' };
    e.eventos = [
      evento({ ...hecho, numero: 1, porFacturar: 0, porCobrar: 400 }),
      evento({ ...hecho, numero: 2, porFacturar: 5000, porCobrar: 5000 }),
      evento({ ...hecho, numero: 3, porFacturar: 5000, porCobrar: 9000 }),
      evento({ ...hecho, numero: 4, fecha: '2026-01-01', porCobrar: 100 }),
      evento({ numero: 5 }),
      evento({ ...hecho, numero: 6, porCobrar: 0 }),
    ];
    e.reglas.provisiones = [{ cuenta: 'prov', nombre: 'Arriendo' }];
    e.libros.meses = [
      { codigo: 'prov', mes: '2026-10', saldo: -700 },
      { codigo: 'prov', mes: '2026-11', saldo: 200 },
    ];
    const c = cuentasDeHoy(e, '2026-09-01');
    expect(c.porCobrar.map((x) => [x.numero, x.factura])).toEqual([
      [3, 'parcial'],
      [2, 'pendiente'],
      [1, 'facturado'],
      [4, null],
    ]);
    expect(c.porCobrar[0].vence).toBe('2026-12-21');
    expect(c.provisiones).toEqual([{ nombre: 'Arriendo', monto: 500 }]);
  });
});
