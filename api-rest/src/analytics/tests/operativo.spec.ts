import {
  armarEventos,
  genteDelEvento,
  hoyEnChile,
  plataDelEvento,
  proveedoresDelEvento,
  sumarDias,
  type ServicioFijoDelCatalogo,
} from '../operativo/operativo';

// Casos tomados de producción el 30-11-2026 (#470 Linde, #388 Tomás Prado,
// #407 CCU): Felipe aprobó la maqueta con esos datos.

const catalogo = new Map<number, ServicioFijoDelCatalogo>([
  [96, { id: 96, no_cost: false }], // Viejito pascuero 2 horas
  [97, { id: 97, no_cost: false }], // Cama elástica (sin receta)
  [98, { id: 98, no_cost: false }], // Juego inflable
  [500, { id: 500, no_cost: true }], // Salón auditorio (propio)
]);
const recetas = [
  { fixed_service_id: 96, supplier_id: 10, proveedor: 'FL Eventos' },
  { fixed_service_id: 98, supplier_id: 11, proveedor: 'Alejandra Flores' },
];

describe('proveedoresDelEvento', () => {
  it('saca el proveedor de la receta, salta lo propio y avisa lo que no tiene', () => {
    const r = proveedoresDelEvento(
      {
        id: 'q470',
        fijos: [
          { codigo: '96', nombre: 'Viejito pascuero 2 horas' },
          { codigo: '97', nombre: 'Cama elastica' },
          { codigo: '98', nombre: 'Juego inflable' },
          { codigo: '500', nombre: 'Salón auditorio medio día' },
        ],
      },
      catalogo,
      recetas,
      [],
      [
        {
          quotation_id: 'q470',
          supplier_id: 10,
          coordinado_por_nombre: 'Camila',
          coordinado_en: '2026-11-30T15:00:00Z',
        },
      ],
    );
    expect(r.proveedores.map((p) => p.proveedor)).toEqual([
      'Alejandra Flores',
      'FL Eventos',
    ]);
    expect(r.proveedores[1].coordinado).toEqual({
      por: 'Camila',
      en: '2026-11-30T15:00:00Z',
    });
    expect(r.proveedores[0].coordinado).toBeNull();
    expect(r.sinProveedor).toEqual(['Cama elastica']);
  });

  it('un mismo proveedor con dos servicios va una sola vez', () => {
    const r = proveedoresDelEvento(
      {
        id: 'q388',
        fijos: [
          { codigo: 1, nombre: 'Flores mesa de novios ' },
          { codigo: 2, nombre: 'Centro de mesa floral' },
        ],
      },
      new Map([
        [1, { id: 1, no_cost: false }],
        [2, { id: 2, no_cost: false }],
      ]),
      [
        { fixed_service_id: 1, supplier_id: 7, proveedor: 'Wildgarden' },
        { fixed_service_id: 2, supplier_id: 7, proveedor: 'Wildgarden' },
      ],
      [],
      [],
    );
    expect(r.proveedores).toHaveLength(1);
    expect(r.proveedores[0].servicios).toEqual([
      'Flores mesa de novios',
      'Centro de mesa floral',
    ]);
  });

  it('un recurso cargado en el evento cuenta aunque el fijo ya no esté (#407)', () => {
    const r = proveedoresDelEvento(
      { id: 'q407', fijos: [{ codigo: '500', nombre: 'Exclusividad' }] },
      catalogo,
      [],
      [
        {
          quotation_id: 'q407',
          origin_fixed_service_id: 999,
          recurso: 'Audiovisual Navidad completa',
          supplier_id: 49,
          proveedor: 'Somos Show',
          telefono: ' +56911112222 ',
        },
        {
          quotation_id: 'otra',
          origin_fixed_service_id: null,
          recurso: 'No es de este evento',
          supplier_id: 50,
          proveedor: 'X',
        },
      ],
      [],
    );
    expect(r.proveedores).toEqual([
      {
        supplierId: 49,
        proveedor: 'Somos Show',
        telefono: '+56911112222',
        servicios: ['Audiovisual Navidad completa'],
        coordinado: null,
      },
    ]);
    expect(r.sinProveedor).toEqual([]);
  });
});

describe('genteDelEvento', () => {
  const silla = (o: Partial<Parameters<typeof genteDelEvento>[0][0]>) => ({
    quotation_id: 'q',
    person_id: 1,
    status: 'confirmado',
    solo_propina: false,
    ...o,
  });
  it('sin puestos es «sin gente»; las filas solo de propina no cuentan', () => {
    expect(genteDelEvento([silla({ solo_propina: true })]).estado).toBe(
      'sin_gente',
    );
  });
  it('una silla vacía manda sobre lo por confirmar', () => {
    const g = genteDelEvento([
      silla({ person_id: null }),
      silla({ status: 'por_confirmar' }),
      silla({}),
    ]);
    expect(g).toEqual({
      estado: 'faltan',
      puestos: 3,
      vacias: 1,
      porConfirmar: 1,
    });
  });
  it('por confirmar y completo', () => {
    expect(genteDelEvento([silla({ status: 'por_confirmar' })]).estado).toBe(
      'por_confirmar',
    );
    expect(genteDelEvento([silla({})]).estado).toBe('con_gente');
  });
});

describe('plataDelEvento', () => {
  it('cuenta solo las vencidas con saldo y avisa si no hay ningún abono', () => {
    const r = plataDelEvento(
      [
        {
          quotation_id: 'q',
          amount: '100000',
          status: 'vencido',
          due_date: '2026-11-20T00:00:00+00',
          abonado: 0,
        },
        {
          quotation_id: 'q',
          amount: 50000,
          status: 'pendiente',
          due_date: '2026-11-29',
          abonado: 50000,
        },
        {
          quotation_id: 'q',
          amount: 80000,
          status: 'pendiente',
          due_date: '2026-12-10',
          abonado: 0,
        },
      ],
      '2026-11-30',
    );
    expect(r).toEqual({ cuotasVencidas: 1, sinAbono: false });
    expect(
      plataDelEvento(
        [
          {
            quotation_id: 'q',
            amount: 1,
            status: 'pendiente',
            due_date: null,
            abonado: 0,
          },
        ],
        '2026-11-30',
      ).sinAbono,
    ).toBe(true);
    expect(plataDelEvento([], '2026-11-30').sinAbono).toBe(false);
  });
});

describe('armarEventos', () => {
  it('ordena por fecha y trata un término anterior al inicio como de un día (#498)', () => {
    const r = armarEventos({
      eventos: [
        {
          id: 'b',
          quotation_number: 498,
          event_date: '2026-12-04T00:00:00+00',
          event_end_date: '2026-11-04T00:00:00+00',
          people_count: 14,
          cliente: 'Lucerito',
          fijos: [],
        },
        {
          id: 'a',
          quotation_number: 771,
          event_date: '2026-12-01T00:00:00+00',
          event_end_date: null,
          people_count: 50,
          cliente: 'Sagrado Corazón',
          fijos: [],
        },
      ],
      catalogo: new Map(),
      recetas: [],
      recursos: [],
      sillas: [],
      coordinaciones: [],
      cuotas: [],
      hoy: '2026-11-30',
    });
    expect(r.map((e) => e.numero)).toEqual([771, 498]);
    expect(r[1].desde).toBe('2026-12-04');
    expect(r[1].hasta).toBe('2026-12-04');
  });
});

describe('fechas', () => {
  it('hoy es el día de Chile, no el de UTC', () => {
    // 30-11 a las 23:30 en Chile ya es 1-12 en UTC.
    expect(hoyEnChile(new Date('2026-12-01T02:30:00Z'))).toBe('2026-11-30');
  });
  it('suma días cruzando el mes', () => {
    expect(sumarDias('2026-11-30', 15)).toBe('2026-12-15');
  });
});
