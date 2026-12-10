import {
  ladoDeLasLineas,
  ladoDelProducto,
  origenesDe,
} from '../origen-del-documento';

describe('De dónde viene cada documento (§9.70)', () => {
  it('por producto: cabañas, lavado y tinaja a Cabañas; lo demás a Recepción', () => {
    expect(ladoDelProducto('Cabaña 6 personas, temporada media')).toBe(
      'cabanas',
    );
    expect(ladoDelProducto('Tinaja con tabla y espumante')).toBe('cabanas');
    expect(ladoDelProducto('Lavado de toallas')).toBe('cabanas');
    expect(ladoDelProducto('Ticket diario, temporada media')).toBe('recepcion');
    expect(ladoDelProducto('Fullday adulto')).toBe('recepcion');
    expect(ladoDelProducto('Vino reserva')).toBe('recepcion');
  });

  it('lo que mezcla va donde su primer ítem y lo avisa', () => {
    expect(
      ladoDeLasLineas([
        { descripcion: 'Ticket diario' },
        { descripcion: 'Tinaja' },
      ]),
    ).toEqual({ origen: 'recepcion', mezcla: true });
    expect(ladoDeLasLineas([{ descripcion: 'Cabaña 2 personas' }])).toEqual({
      origen: 'cabanas',
      mezcla: false,
    });
  });

  it('§9.73: el origen puesto a mano manda, y la nota lo sigue', () => {
    const o = origenesDe([
      { id: 1, origen: 'eventos' },
      {
        id: 2,
        origen: 'cabanas',
        turno_de_caja_id: 5,
        detalle: [{ descripcion: 'Vino' }],
      },
      { id: 3, origen: 'recepcion', modifica_id: null },
      { id: 4, modifica_id: 1 },
      { id: 5, origen: null },
    ]);
    expect(o.get(1)?.origen).toBe('eventos');
    expect(o.get(2)).toEqual({ origen: 'cabanas', mezcla: false });
    expect(o.get(3)?.origen).toBe('recepcion');
    expect(o.get(4)?.origen).toBe('eventos');
    expect(o.get(5)?.origen).toBe('sin_origen');
  });

  it('eventos por la cotización, Aloha a Cabañas, el resto sin origen', () => {
    const o = origenesDe([
      { id: 1, quotation_id: 772, detalle: [] },
      { id: 2, aloha_reserva_id: 'R-9' },
      {
        id: 3,
        turno_de_caja_id: 5,
        detalle: [{ descripcion: 'Ticket diario' }],
      },
      { id: 4 },
    ]);
    expect(o.get(1)?.origen).toBe('eventos');
    expect(o.get(2)?.origen).toBe('cabanas');
    expect(o.get(3)?.origen).toBe('recepcion');
    expect(o.get(4)?.origen).toBe('sin_origen');
  });

  it('la nota sigue a lo que anula, aunque ella no tenga turno', () => {
    const o = origenesDe([
      {
        id: 10,
        turno_de_caja_id: 5,
        detalle: [{ descripcion: 'Cabaña 4 personas' }],
      },
      { id: 11, modifica_id: 10 },
      { id: 12, modifica_id: 11 },
    ]);
    expect(o.get(11)?.origen).toBe('cabanas');
    expect(o.get(12)?.origen).toBe('cabanas');
  });
});
