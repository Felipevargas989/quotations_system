import {
  conceptosDelPago,
  conceptosSinDocumento,
  lineasDeLaReserva,
  sumaDe,
  textoDeLosConceptos,
} from '../aloha/conceptos';
import { facturaDeLaReserva } from '../aloha/por-boletear';
import { revisarDte } from '../facturas/borrador';

// QUÉ SE COBRÓ (doc 26 §7.3). Felipe, 17-12-2026: *"¿cómo podemos
// identificar a qué corresponden esos 30?"*.

const TARIFARIO = [
  { id: 1, nombre: 'Tinaja con tabla', precio: 30000, unidad: 'unidad' },
  { id: 2, nombre: 'Vino moscatel', precio: 11000, unidad: 'unidad' },
].map((t) => ({ ...t, activo: true }));
const RESERVA = {
  reserva_id: 'r1',
  numero: '4',
  cabana: null,
  codigo: 'VDSQ-000992',
  llegada: '2026-12-16',
  salida: '2026-12-18',
};
const tinaja = {
  nombre: 'Tinaja con tabla',
  cantidad: 1,
  precio: 30000,
  tarifario_id: 1,
};
const tour = {
  nombre: 'Tour a la viña',
  cantidad: 1,
  precio: 25000,
  tarifario_id: null,
};

describe('lo elegido en la ventana', () => {
  it('el nombre y el precio son los del tarifario', () => {
    expect(
      conceptosDelPago(
        [{ tarifario_id: 2, cantidad: 2, nombre: 'X', monto: 1 }],
        TARIFARIO,
        22000,
        true,
      ),
    ).toEqual([
      {
        nombre: 'Vino moscatel',
        cantidad: 2,
        precio: 11000,
        tarifario_id: 2,
      },
    ]);
  });

  it('«Otro» lleva su nombre y su monto', () => {
    expect(
      conceptosDelPago(
        [{ nombre: ' Tour  a la viña ', monto: 25000 }],
        [],
        25000,
        true,
      ),
    ).toEqual([tour]);
    expect(() =>
      conceptosDelPago([{ nombre: ' ', monto: 5 }], [], 5, true),
    ).toThrow('Falta qué se cobró');
  });

  it('no cabe más que el pago; en solo extras, suma justo', () => {
    const p = [{ tarifario_id: 1 }];
    expect(() => conceptosDelPago(p, TARIFARIO, 29000, false)).toThrow(
      'suma $30.000',
    );
    expect(() => conceptosDelPago(p, TARIFARIO, 31000, true)).toThrow(
      'suma $30.000',
    );
    expect(conceptosDelPago(p, TARIFARIO, 130000, false)).toHaveLength(1);
    expect(conceptosDelPago([], TARIFARIO, 130000, true)).toBeNull();
  });

  it('un ítem apagado del tarifario no pasa', () => {
    expect(() =>
      conceptosDelPago(
        [{ tarifario_id: 1 }],
        [{ ...TARIFARIO[0], activo: false }],
        30000,
        true,
      ),
    ).toThrow('desactivado');
  });
});

describe('las líneas del documento', () => {
  it('la 992: el alojamiento y la tinaja, por el total', () => {
    const l = lineasDeLaReserva(RESERVA, 174738, [tinaja]);
    expect(l).toEqual([
      {
        descripcion: 'Alojamiento Cabaña 4 · VDSQ-000992 · 16-12 al 18-12',
        cantidad: 1,
        precio: 144738,
      },
      {
        descripcion: 'Tinaja con tabla · Cabaña 4',
        cantidad: 1,
        precio: 30000,
        tarifario_id: 1,
      },
    ]);
    expect(sumaDe(l)).toBe(174738);
  });

  it('solo extras: sin línea de alojamiento, tampoco por $1 de redondeo', () => {
    expect(lineasDeLaReserva(RESERVA, 30000, [tinaja])).toHaveLength(1);
    for (const monto of [29999, 30001]) {
      const l = lineasDeLaReserva(RESERVA, monto, [tinaja], 144738);
      expect(l).toHaveLength(1);
      expect(l[0].descripcion).toMatch(/^Tinaja/);
    }
  });

  it('si los extras no caben en el monto, va una sola línea', () => {
    expect(lineasDeLaReserva(RESERVA, 20000, [tinaja])).toEqual([
      expect.objectContaining({ precio: 20000, cantidad: 1 }),
    ]);
  });

  it('la factura con las dos líneas suma lo mismo', () => {
    const receptor = {
      rut: '76.086.428-5',
      razon_social: 'Empresa',
      giro: 'Servicios',
      direccion: 'Calle 1',
      comuna: 'Quillón',
      ciudad: null,
      correo: null,
    };
    const p = facturaDeLaReserva(RESERVA, 174738, {
      receptor,
      correo: 'a@b.cl',
      medioDePago: 'debito',
      lineas: lineasDeLaReserva(RESERVA, 174738, [tinaja]),
    });
    const r = revisarDte(
      p,
      { evento: null, oc: null } as never,
      1,
      '2026-12-17',
    );
    expect(r.montos?.total).toBe(174738);
    expect(r.lineas).toHaveLength(2);
  });

  it('solo los extras de después del último documento', () => {
    const pagos = [
      {
        reserva_id: 'r1',
        registrado_en: '2026-12-16T20:00:00Z',
        conceptos: [tinaja],
      },
      {
        reserva_id: 'r1',
        registrado_en: '2026-12-17T20:00:00Z',
        conceptos: [tour],
      },
      { reserva_id: 'r2', registrado_en: '2026-12-17T21:00:00Z' },
    ];
    expect(conceptosSinDocumento(pagos, 'r1', null)).toEqual([tinaja, tour]);
    expect(
      conceptosSinDocumento(pagos, 'r1', '2026-12-16T20:00:01+00:00'),
    ).toEqual([tour]);
  });
});

it('en la caja se lee qué fue', () => {
  expect(textoDeLosConceptos([tinaja, { ...tour, cantidad: 2 }])).toBe(
    'Tinaja con tabla, 2 × Tour a la viña',
  );
  expect(textoDeLosConceptos(null)).toBeNull();
});
