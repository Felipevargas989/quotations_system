import { ForbiddenException } from '@nestjs/common';
import { parcheDe } from 'src/asistente/propuestas/reglas';
import {
  correoDeCotizacion,
  totalesDeCotizacion,
} from '../../correo-cotizacion';
import type { Quotation } from '../../entities/quotation.entity';
import { listaBlancaDeHoja } from '../../hoja-publica';
import { revisarMontoCerrado } from '../../monto-cerrado';
import { computeMoney, verifyMoney } from '../../utils/money';

// EL MONTO CERRADO (doc 27; Felipe, 17-12-2026), con el caso que lo pidió:
// la 883 baja la cena de 160 a 100 personas y se cobra lo adjudicado.
const CERRADO = 11_890_000;
const la883 = (cena: number) => ({
  items: {
    variable_services: [
      {
        audience: 'adultos',
        people: 160,
        items: [{ precio: 16_800, quantity: 1 }],
      },
      {
        audience: 'adultos',
        people: cena,
        items: [{ precio: 37_400, quantity: 1 }],
      },
    ],
    fixed_services: [{ precio: 3_280_000, quantity: 1 }],
  } as never,
  people_count: 160,
  children_count: 0,
});

describe('la cuenta del monto cerrado', () => {
  it('con menos personas el total no se mueve; se mueve el ajuste', () => {
    const con160 = computeMoney({ ...la883(160), monto_cerrado: CERRADO });
    const con100 = computeMoney({ ...la883(100), monto_cerrado: CERRADO });
    expect(con160.totalAmount).toBe(CERRADO);
    expect(con100.totalAmount).toBe(CERRADO);
    expect(con160.ajusteMontoCerrado).toBe(-62_000);
    expect(con100.subtotalAmount).toBe(9_708_000);
    expect(con100.ajusteMontoCerrado).toBe(2_182_000);
  });

  it('no lleva descuento encima, y la propina va aparte', () => {
    const t = computeMoney({
      ...la883(100),
      discount_percentage: 10,
      tip_percentage: 10,
      monto_cerrado: CERRADO,
    });
    expect(t.discountAmount).toBe(0);
    expect(t.tipAmount).toBeGreaterThan(0);
    expect(t.totalAmount).toBe(CERRADO + t.tipAmount);
  });

  it('vacío o en cero, todo como siempre', () => {
    for (const monto_cerrado of [null, undefined, 0]) {
      const t = computeMoney({ ...la883(100), monto_cerrado });
      expect(t.totalAmount).toBe(9_708_000);
      expect(t.ajusteMontoCerrado).toBe(0);
    }
  });

  it('el motor acepta el total cerrado y rechaza otro, o un descuento que sobra', () => {
    const entrada = { ...la883(100), monto_cerrado: CERRADO };
    const t = computeMoney(entrada);
    const declarado = {
      fixed_value: t.fixedTotal,
      value_per_person: t.valuePerPerson,
      subtotal_amount: t.subtotalAmount,
      discount_percentage: 0,
      discount_amount: 0,
      tip_amount: 0,
      total_amount: CERRADO,
    };
    expect(verifyMoney(declarado, entrada)).toEqual([]);
    expect(
      verifyMoney({ ...declarado, total_amount: 9_708_000 }, entrada),
    ).not.toEqual([]);
    expect(
      verifyMoney({ ...declarado, discount_percentage: 10 }, entrada),
    ).not.toEqual([]);
  });
});

describe('quién lo pone', () => {
  it('administración pone, cambia y quita', () => {
    expect(() => {
      revisarMontoCerrado('administrador', CERRADO, null);
      revisarMontoCerrado('administrador', null, CERRADO);
    }).not.toThrow();
  });

  it('otro cargo no lo cambia, pero guarda lo demás', () => {
    expect(() => revisarMontoCerrado('vendedor', CERRADO)).toThrow(
      ForbiddenException,
    );
    expect(() => revisarMontoCerrado('operaciones', null, CERRADO)).toThrow(
      ForbiddenException,
    );
    expect(() => {
      revisarMontoCerrado('operaciones', CERRADO, String(CERRADO));
      revisarMontoCerrado('operaciones', undefined, CERRADO);
      revisarMontoCerrado('vendedor', null, null);
    }).not.toThrow();
  });
});

describe('BelIA cambia personas sin mover el total', () => {
  it('el parche conserva el monto cerrado', () => {
    const q = {
      ...la883(160),
      discount_percentage: 0,
      discount_amount: 0,
      tip_percentage: null,
      monto_cerrado: CERRADO,
    };
    const { parche } = parcheDe(q as never, la883(100).items, {});
    expect(parche.total_amount).toBe(CERRADO);
    expect(parche.subtotal_amount).toBe(9_708_000);
  });
});

describe('lo que ve el cliente: un solo precio', () => {
  const q = {
    id: 'q-883',
    quotation_number: 883,
    people_count: 160,
    children_count: 0,
    event_type: 'Cena',
    event_date: '2026-12-17',
    total_amount: CERRADO,
    subtotal_amount: 9_708_000,
    monto_cerrado: CERRADO,
    tip_percentage: null,
    items: {
      variable_services: [
        {
          category: 'Cena',
          people: 100,
          audience: 'adultos',
          items: [{ nombre: 'Cena buffet', precio: 37_400, quantity: 1 }],
        },
      ],
      fixed_services: [{ nombre: 'Músicos', precio: 350_000, quantity: 2 }],
    },
    clients: { name: 'Municipalidad' },
  } as unknown as Quotation;

  it('el correo nombra los servicios sin su precio, y trae el total', () => {
    expect(totalesDeCotizacion(q).descuento).toBe(0);
    const { cuerpoHtml } = correoDeCotizacion(q, {
      empresaNombre: 'Empresa',
    } as never);
    expect(cuerpoHtml).toContain('Músicos');
    expect(cuerpoHtml).toContain('11.890.000');
    expect(cuerpoHtml).not.toContain('700.000');
    expect(cuerpoHtml).not.toContain('Valores');
    expect(cuerpoHtml).not.toContain('Descuento');
  });

  it('la hoja y el portal reciben el dato', () => {
    expect(listaBlancaDeHoja(q)).toHaveProperty('monto_cerrado', CERRADO);
  });
});
