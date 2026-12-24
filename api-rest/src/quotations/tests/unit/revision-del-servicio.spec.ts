import { temporadaDe } from '../../generar/fechas';
import {
  revisarServicios,
  type SeccionesDelCatalogo,
} from '../../revision-del-servicio';

// El catálogo de prueba: los ids son los `codigo` de los ítems de la caja.
const secciones: SeccionesDelCatalogo = new Map([
  [
    'Almuerzo',
    new Map([
      ['1', 'Fijos'], // pan y bebida
      ['2', 'Principales'], // asado a la olla
      ['3', 'Guarniciones'], // puré
      ['4', 'Ensaladas'],
      ['5', 'Postres'], // flan
      ['6', 'Platos únicos'],
    ]),
  ],
  [
    'Cena',
    new Map([
      ['2', 'Principales'],
      ['3', 'Guarniciones'],
      ['4', 'Ensaladas'],
      ['5', 'Postres'],
    ]),
  ],
  [
    'Desayuno',
    new Map([
      ['10', 'Fijo (Té twinings, café, leche)'],
      ['11', 'Bebestibles'],
      ['12', 'Salado'],
      ['13', 'Dulces'],
    ]),
  ],
  [
    'Once',
    new Map([
      ['20', 'Fijos'],
      ['21', 'Salado'],
      ['22', 'Dulce'],
    ]),
  ],
  [
    'Servicios de Ingreso',
    new Map([
      ['30', 'Alojamiento'],
      ['31', 'Ticket de ingreso'],
    ]),
  ],
  ['Coffee & Cóctel', new Map([['40', 'Bocados dulces']])],
]);

const it_ = (codigo: string, nombre = `servicio ${codigo}`) => ({
  codigo,
  nombre,
});
const almuerzoCompleto = (day = 1, people = 40) => ({
  day,
  category: 'Almuerzo',
  people,
  audience: 'adultos',
  items: ['1', '2', '3', '4', '5'].map((c) => it_(c)),
});
const HOY = '2026-12-08';
const base = {
  event_date: '2026-12-14T00:00:00.000Z',
  event_end_date: '2026-12-14T00:00:00.000Z',
  people_count: 40,
  children_count: 0,
  observations: '',
  comentario_interno: '',
};

describe('revisarServicios — la revisión antes del envío', () => {
  it('una cotización bien armada pasa limpia', () => {
    const r = revisarServicios(
      { ...base, items: { variable_services: [almuerzoCompleto()] } },
      secciones,
      HOY,
    );
    expect(r).toEqual({ graves: [], avisos: [] });
  });

  it('la C-833: almuerzo sin plato de fondo frena el envío', () => {
    const r = revisarServicios(
      {
        ...base,
        items: {
          variable_services: [
            {
              ...almuerzoCompleto(),
              items: ['1', '3', '4', '5'].map((c) => it_(c)),
            },
          ],
        },
      },
      secciones,
      HOY,
    );
    expect(r.graves).toEqual([
      'Almuerzo del día 1 (14-12) sin plato de fondo: falta un Principal o un Plato único.',
    ]);
  });

  it('un plato único cuenta como plato de fondo y no pide ensalada ni guarnición', () => {
    const r = revisarServicios(
      {
        ...base,
        items: {
          variable_services: [
            { ...almuerzoCompleto(), items: [it_('1'), it_('6'), it_('5')] },
          ],
        },
      },
      secciones,
      HOY,
    );
    expect(r).toEqual({ graves: [], avisos: [] });
  });

  it('las secciones se comparan sin tildes ni mayúsculas (catálogo viejo del lab)', () => {
    const viejo: SeccionesDelCatalogo = new Map([
      [
        'Almuerzo',
        new Map([
          ['1', 'Fijos'],
          ['6', 'Platos unicos'],
          ['5', 'postres'],
        ]),
      ],
    ]);
    const r = revisarServicios(
      {
        ...base,
        items: {
          variable_services: [
            { ...almuerzoCompleto(), items: [it_('1'), it_('6'), it_('5')] },
          ],
        },
      },
      viejo,
      HOY,
    );
    expect(r).toEqual({ graves: [], avisos: [] });
  });

  it('avisa sin postre, sin ensalada y fondo sin guarnición, pero no frena', () => {
    const r = revisarServicios(
      {
        ...base,
        items: {
          variable_services: [
            { ...almuerzoCompleto(), items: [it_('1'), it_('2')] },
          ],
        },
      },
      secciones,
      HOY,
    );
    expect(r.graves).toEqual([]);
    expect(r.avisos).toHaveLength(3);
  });

  it('desayuno sin salado y sin bebida es grave', () => {
    const r = revisarServicios(
      {
        ...base,
        items: {
          variable_services: [
            { day: 1, category: 'Desayuno', people: 40, items: [it_('13')] },
          ],
        },
      },
      secciones,
      HOY,
    );
    expect(r.graves).toEqual([
      'Desayuno del día 1 (14-12) sin té, café ni jugo.',
      'Desayuno del día 1 (14-12) sin nada salado (pan, huevo, jamón, queso).',
    ]);
  });

  it('una caja con todo fuera del catálogo solo avisa', () => {
    const r = revisarServicios(
      {
        ...base,
        items: {
          variable_services: [{ ...almuerzoCompleto(), items: [it_('999')] }],
        },
      },
      secciones,
      HOY,
    );
    expect(r.graves).toEqual([]);
    expect(r.avisos[0]).toMatch(/ya no están en el catálogo actual/);
  });

  it('fecha pasada, término antes que inicio y caja en un día que no existe', () => {
    const pasada = revisarServicios(
      {
        ...base,
        event_date: '2026-12-01T00:00:00Z',
        event_end_date: null,
        items: { variable_services: [almuerzoCompleto()] },
      },
      secciones,
      HOY,
    );
    expect(pasada.graves).toEqual(['La fecha del evento (01-12) ya pasó.']);

    const alReves = revisarServicios(
      {
        ...base,
        event_date: '2026-12-24T00:00:00Z',
        event_end_date: '2026-12-15T00:00:00Z',
        items: { variable_services: [almuerzoCompleto()] },
      },
      secciones,
      HOY,
    );
    expect(alReves.graves).toEqual([
      'La fecha de término (15-12) queda antes que la de inicio (24-12).',
    ]);

    const diaDeMas = revisarServicios(
      {
        ...base,
        items: {
          variable_services: [almuerzoCompleto(1), almuerzoCompleto(3)],
        },
      },
      secciones,
      HOY,
    );
    expect(diaDeMas.graves).toEqual([
      'Almuerzo en el día 3, y el evento dura 1 día.',
    ]);
  });

  it('dos almuerzos el mismo día es grave; dos coffees, aviso', () => {
    const coffee = {
      day: 1,
      category: 'Coffee & Cóctel',
      people: 40,
      items: [it_('40')],
    };
    const r = revisarServicios(
      {
        ...base,
        items: {
          variable_services: [
            almuerzoCompleto(),
            almuerzoCompleto(),
            coffee,
            coffee,
          ],
        },
      },
      secciones,
      HOY,
    );
    expect(r.graves).toEqual(['Almuerzo dos veces el día 1 (14-12).']);
    expect(r.avisos).toContain('Coffee & Cóctel dos veces el día 1 (14-12).');
  });

  it('más personas que el evento y niños sin caja de niños', () => {
    const r = revisarServicios(
      {
        ...base,
        people_count: 40,
        children_count: 5,
        items: { variable_services: [almuerzoCompleto(1, 45)] },
      },
      secciones,
      HOY,
    );
    expect(r.graves).toEqual([
      'Almuerzo del día 1 (14-12) con 45 personas, y el evento es de 40.',
      'Hay 5 niños y ninguna caja de niños.',
    ]);
  });

  it('desayuno del día 2 sin alojamiento la noche anterior', () => {
    const desayuno = {
      day: 2,
      category: 'Desayuno',
      people: 40,
      items: [it_('10'), it_('12')],
    };
    const r = revisarServicios(
      {
        ...base,
        event_end_date: '2026-12-15T00:00:00Z',
        items: { variable_services: [almuerzoCompleto(), desayuno] },
      },
      secciones,
      HOY,
    );
    expect(r.graves).toEqual([
      'Desayuno del día 2 sin alojamiento la noche anterior.',
    ]);
    expect(r.avisos).toContain('Evento de 2 días sin alojamiento.');
  });

  it('la temporada del alojamiento tiene que calzar con la noche (C-782, C-722)', () => {
    expect(temporadaDe('2026-12-14')).toBe('media');
    expect(temporadaDe('2026-12-23')).toBe('alta');
    expect(temporadaDe('2027-02-28')).toBe('alta');
    expect(temporadaDe('2026-08-01')).toBe('baja');
    // Marzo, como Aloha: de viernes a domingo es media (C-898).
    expect(temporadaDe('2027-03-04')).toBe('baja');
    expect(temporadaDe('2027-03-05')).toBe('media');
    expect(temporadaDe('2027-03-07')).toBe('media');
    expect(temporadaDe('2027-04-23')).toBe('baja');
    const ingreso = {
      day: 1,
      category: 'Servicios de Ingreso',
      people: 40,
      items: [it_('30', 'Alojamiento temporada baja')],
    };
    const r = revisarServicios(
      {
        ...base,
        event_end_date: '2026-12-15T00:00:00Z',
        items: { variable_services: [almuerzoCompleto(), ingreso] },
      },
      secciones,
      HOY,
    );
    expect(r.graves).toEqual([
      '«Alojamiento temporada baja» y la noche del 14-12 es temporada media.',
    ]);
  });

  it('exclusividad de lunes a jueves en un sábado', () => {
    const r = revisarServicios(
      {
        ...base,
        event_date: '2026-12-19T00:00:00Z', // sábado
        event_end_date: null,
        items: {
          variable_services: [almuerzoCompleto()],
          fixed_services: [{ day: 1, nombre: 'Exclusividad lunes a jueves' }],
        },
      },
      secciones,
      HOY,
    );
    expect(r.graves).toEqual([
      '«Exclusividad lunes a jueves» y el 19-12 es sábado.',
    ]);
  });

  it('lo pidieron y no está: muestra la frase (C-784)', () => {
    const r = revisarServicios(
      {
        ...base,
        observations: 'Necesitamos desayuno almuerzo y cena para el grupo',
        items: {
          variable_services: [
            almuerzoCompleto(),
            {
              day: 1,
              category: 'Desayuno',
              people: 40,
              items: [it_('10'), it_('12')],
            },
          ],
        },
      },
      secciones,
      HOY,
    );
    expect(r.graves).toHaveLength(1);
    expect(r.graves[0]).toMatch(/^Lo pidieron y no está: cena \(«…/);
  });

  it('no lee las notas de la IA ni lo negado', () => {
    const r = revisarServicios(
      {
        ...base,
        observations: 'Sin cena, solo almuerzo',
        comentario_interno:
          'Llamar el lunes. — Generada con IA: otros clientes pidieron once y desayuno',
        items: { variable_services: [almuerzoCompleto()] },
      },
      secciones,
      HOY,
    );
    expect(r.graves).toEqual([]);
  });
});
