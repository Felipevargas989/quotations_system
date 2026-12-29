import { enLineas } from '../lineas';
import { porCabana, porCargo, type ReservaParaRepartir } from '../reparto';

const reserva = (mas: Partial<ReservaParaRepartir>): ReservaParaRepartir => ({
  llegada: '2026-12-10',
  estado: 'checked_out',
  cabana: 'Cabaña para 4 personas',
  numero: '1',
  noches: 1,
  total: 100,
  moneda: 'CLP',
  ...mas,
});
const linea = (mes: string, monto: number, proyectado = false) => ({
  nombre: 'Un huésped',
  mes,
  monto,
  proyectado,
});
const suma = (v: { monto: number }[]) => v.reduce((s, x) => s + x.monto, 0);

describe('las líneas del negocio', () => {
  const fila = (clave: string, valor: number) => ({
    clave,
    nombre: clave,
    valores: [valor],
  });

  it('junta las cuentas en su línea y no pierde ninguna', () => {
    const filas = enLineas('ingresos', [
      fila('4.01.01.02', 5),
      fila('4.01.01.05', 10),
      fila('4.01.01.12', 20),
      fila('4.01.01.08', 40),
      fila('4.01.01.99', 3),
    ]);
    expect(filas.map((f) => [f.nombre, f.valores[0]])).toEqual([
      ['Hospedaje', 5],
      ['Restaurante', 30],
      ['Eventos', 40],
      ['4.01.01.99', 3],
    ]);
    expect(filas[0]).toMatchObject({ clave: '4.01.01.02', por: 'cabana' });
    expect(filas[1].filas?.map((f) => f.cerrada)).toEqual([true, true]);
  });

  it('una sección sin líneas queda igual', () => {
    const filas = [fila('3.01.01.01', 1)];
    expect(enLineas('costo_directo', filas)).toBe(filas);
  });
});

describe('el hospedaje por cabaña', () => {
  it('reparte lo de los libros según las reservas de ese mes', () => {
    const r = porCabana(
      [linea('2026-12', 300), linea('2026-12', 100, true)],
      [
        reserva({ numero: '1', total: 300 }),
        reserva({ numero: '4', total: 100, cabana: 'Cabaña para 2  Personas' }),
        reserva({ numero: '9', total: 900, estado: 'cancelled' }),
        reserva({ numero: '9', total: 900, llegada: '2026-11-10' }),
      ],
    );
    const de = (nombre: string) => suma(r.filter((l) => l.nombre === nombre));
    expect(de('Cabaña 1')).toBe(300);
    expect(de('Cabaña 4')).toBe(100);
    expect(de('Cabaña 9')).toBe(0);
    expect(r.find((l) => l.nombre === 'Cabaña 4')?.dentro).toBe(
      'Cabañas para 2',
    );
  });

  it('una reserva en dólares pesa sus noches, no sus dólares', () => {
    const r = porCabana(
      [linea('2026-12', 300)],
      [
        reserva({ numero: '1', total: 100 }),
        reserva({ numero: '2', total: 111, moneda: 'USD', noches: 2 }),
      ],
    );
    expect(r.map((l) => [l.nombre, l.monto])).toEqual([
      ['Cabaña 1', 100],
      ['Cabaña 2', 200],
    ]);
  });

  it('antes de diciembre de 2026 el número no es de fiar: queda el tipo', () => {
    const r = porCabana(
      [linea('2026-11', 50)],
      [reserva({ llegada: '2026-11-30' })],
    );
    expect(r).toMatchObject([
      { nombre: 'Sin número', dentro: 'Cabañas para 4', monto: 50 },
    ]);
  });

  it('un mes sin reservas se muestra sin cabaña', () => {
    expect(porCabana([linea('2026-03', 50)], [])).toEqual([
      { nombre: 'Sin cabaña', mes: '2026-03', monto: 50, proyectado: false },
    ]);
  });
});

describe('el staff por cargo', () => {
  const personas = [
    {
      id: 1,
      nombre: 'Ana Pérez Soto',
      rut: '11.111.111-1',
      cargo: 'Garzón',
    },
    { id: 2, nombre: 'Luis Rojas', rut: null, cargo: 'Guardia' },
    { id: 3, nombre: 'Eva Díaz Mora', rut: '22.222.222-2', cargo: 'Garzón' },
    { id: 4, nombre: 'Eva Díaz Vera', rut: null, cargo: 'Cocina' },
  ];
  const pago = (nombre: string, rut: string | null, monto = -100) => ({
    nombre,
    rut,
    mes: '2026-01',
    monto,
  });
  const cargosDe = (r: { nombre: string; monto: number }[]) =>
    Object.fromEntries(r.map((l) => [l.nombre, l.monto]));

  it('reconoce por RUT, por nombre y por el RUT escrito en el nombre', () => {
    const r = porCargo(
      [
        pago('Otra forma', '11111111'),
        pago('202601 ANA PEREZ', null),
        pago('202601 RUT 11111111-1', null),
        pago('Luis Alberto Rojas', '9999999'),
      ],
      [],
      personas,
      [],
    );
    expect(cargosDe(r)).toEqual({ Garzón: -300, Guardia: -100 });
  });

  it('no adivina: nombre repetido, otro RUT o nadie quedan sin cargo', () => {
    const r = porCargo(
      [
        pago('Eva Díaz', null),
        pago('Ana Pérez Soto', '33333333'),
        pago('Nadie Conocido', null),
      ],
      [],
      personas,
      [],
    );
    expect(cargosDe(r)).toEqual({ 'Sin cargo': -300 });
  });

  it('quien hizo dos cargos se reparte por lo ganado, y cuadra', () => {
    const r = porCargo(
      [pago('Ana Pérez Soto', '11111111')],
      [linea('2027-01', -40, true)],
      personas,
      [
        { persona: 1, cargo: 'Garzón', monto: 30 },
        { persona: 1, cargo: 'Cocina', monto: 10 },
        { persona: 1, cargo: 'Aseo', monto: 0 },
      ],
    );
    expect(cargosDe(r)).toEqual({
      'Por asignar': -40,
      Garzón: -75,
      Cocina: -25,
    });
    expect(suma(r)).toBe(-140);
  });
});
