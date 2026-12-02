import { elDesgloseDelFormulario } from '../generacion/el-desglose-del-formulario';

// Decisión 157 (01-12). En la 1532886-7-LE26 la IA llenó 6 casillas del
// Formulario N°5 y en las otras 10 escribió «Incluido en Infraestructura».
// En octubre, la columna vacía dejó la oferta fuera de bases.

describe('el desglose del formulario va completo (decisión 157)', () => {
  const conLineas = elDesgloseDelFormulario('las_lineas').join('\n');
  const conElTotal = elDesgloseDelFormulario('el_total').join('\n');

  it('ninguna casilla queda en blanco ni con «Incluido»', () => {
    for (const t of [conLineas, conElTotal]) {
      expect(t).toContain(
        'NINGUNA casilla de precio queda en blanco ni dice «Incluido», «Incluido en…», «—» o «$0»',
      );
      expect(t).not.toContain('déjalo en blanco');
    }
  });

  it('con cotización: cada grupo suma exacto su línea, calculado con código', () => {
    expect(conLineas).toContain(
      'Asigna cada ítem del formulario a la línea de EL PRECIO POR ÍTEM que lo cubre',
    );
    expect(conLineas).toContain(
      'para que el grupo sume EXACTO el total de su línea',
    );
    expect(conLineas).toContain('calculando con código y no de cabeza');
    expect(conLineas).toContain('suma con código todas las casillas');
  });

  it('sin cotización: se reparte el neto de la oferta, sumando exacto', () => {
    expect(conElTotal).toContain('Reparte el neto de la oferta');
    expect(conElTotal).toContain('para que todo sume EXACTO');
    expect(conElTotal).not.toContain('EL PRECIO POR ÍTEM');
  });

  it('el total, el neto y el IVA no cambian, y la empresa lo revisa antes de firmar', () => {
    for (const t of [conLineas, conElTotal]) {
      expect(t).toContain(
        'El total, el neto y el IVA de la oferta no cambian por este reparto',
      );
      expect(t).toContain('revisa el monto de cada ítem antes de firmar');
    }
  });
});
