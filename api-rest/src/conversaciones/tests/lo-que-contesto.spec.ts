import { seguimientosDe } from 'src/quotations/seguimiento/cuantos-van';
import {
  conversacionMarcada,
  hayQueMoverlo,
  notaDeLoQueDijo,
  yaSePuedeLeer,
  type LoQueDijo,
} from '../seguimiento/lo-que-contesto';
import { NO_SIGUE } from '../seguimiento/reglas';

const HOY = '2026-12-27';
const dijo = (d: Partial<LoQueDijo> = {}): LoQueDijo => ({
  cotizacion: 900,
  clase: 'lo_esta_viendo',
  avisa: '',
  resumen: 'Lo conversa con el curso y quizás cambia la fecha.',
  ...d,
});
const nota = (evento: string, d: Partial<LoQueDijo> = {}) =>
  notaDeLoQueDijo({ event_date: evento }, 'messenger', dijo(d), HOY);

describe('la respuesta mueve el próximo seguimiento (§92)', () => {
  it('según cuánto falta, o el día que dijo', () => {
    expect(nota('2027-06-01')?.next_contact_date).toBe('2027-01-17');
    expect(nota('2027-01-12')?.next_contact_date).toBe('2027-01-01');
    expect(nota('2027-06-01', { avisa: '2027-01-04' })).toMatchObject({
      next_contact_date: '2027-01-04',
      note: expect.stringContaining('cuando dijo que avisaba') as string,
    });
  });
  it('una fecha imposible no se cree', () => {
    expect(nota('2027-01-12', { avisa: '2027-03-01' })?.next_contact_date).toBe(
      '2027-01-10',
    );
    expect(nota('2027-06-01', { avisa: '2026-01-04' })?.next_contact_date).toBe(
      '2027-01-17',
    );
    expect(nota('2026-12-28', { avisa: '2027-01-04' })?.next_contact_date).toBe(
      null,
    );
  });
  it('si la quiere, mañana se llama; si no sigue, hoy se decide', () => {
    expect(nota('2027-06-01', { clase: 'la_quiere' })).toMatchObject({
      tipo: 'llamada',
      next_contact_date: '2026-12-28',
    });
    const no = nota('2027-06-01', { clase: 'no_sigue' });
    expect(no?.next_contact_date).toBe('2026-12-26');
    expect(no?.note.startsWith(NO_SIGUE)).toBe(true);
  });
  it('si hablaba de otra cosa, no se anota', () =>
    expect(nota('2027-06-01', { clase: 'otra_cosa' })).toBeNull());

  const cuenta = (n: ReturnType<typeof nota>) =>
    seguimientosDe([
      {
        created_at: '2026-12-10T12:00:00Z',
        note: 'Se realiza seguimiento.',
        tipo: 'correo',
      },
      { created_at: '2026-12-27T12:00:00Z', note: n!.note, tipo: n!.tipo },
    ]);
  it('parte la cuenta de cero, y solo un cambio pedido la frena', () => {
    expect(cuenta(nota('2027-06-01'))).toMatchObject({
      van: 0,
      pidioCambio: false,
    });
    expect(cuenta(nota('2027-06-01', { clase: 'la_quiere' })).van).toBe(0);
    expect(
      cuenta(nota('2027-06-01', { clase: 'pide_un_cambio' })).pidioCambio,
    ).toBe(true);
  });

  it('marca dónde recibió la cotización: lo de antes no es respuesta (§94)', () => {
    const m = (enviado_en: string, texto: string, sentido = 'entra') =>
      ({ enviado_en, texto, sentido, estado: 'recibido' }) as never;
    const lineas = conversacionMarcada(
      [
        m('2026-12-27T13:50:00Z', 'Mejor con almuerzo'),
        m('2026-12-27T14:15:22Z', 'Aquí va tu cotización', 'sale'),
        m('2026-12-27T14:50:00Z', '¿Aceptan mascotas?'),
      ],
      [
        { quotation_number: 902, sent_at: '2026-12-27T14:15:25.043+00:00' },
        { quotation_number: 880, sent_at: '2026-11-01T12:00:00+00:00' },
        { quotation_number: 890, sent_at: null },
      ],
    );
    expect(lineas).toEqual([
      '=== AQUÍ SE LE ENVIÓ LA COTIZACIÓN N° 880 ===',
      '[2026-12-27] CLIENTE: Mejor con almuerzo',
      '[2026-12-27] NOSOTROS: Aquí va tu cotización',
      '=== AQUÍ SE LE ENVIÓ LA COTIZACIÓN N° 902 ===',
      '[2026-12-27] CLIENTE: ¿Aceptan mascotas?',
    ]);
  });

  it('espera a que termine la conversación', () => {
    const ahora = Date.parse('2026-12-27T20:00:00Z');
    const c = {
      ultimo_sentido: 'sale' as const,
      ultimo_mensaje_en: '2026-12-27T16:00:00Z',
      espera_equipo_en: null,
    };
    expect(yaSePuedeLeer(c, ahora)).toBe(true);
    expect(yaSePuedeLeer({ ...c, ultimo_sentido: 'entra' }, ahora)).toBe(false);
    expect(
      yaSePuedeLeer({ ...c, ultimo_mensaje_en: '2026-12-27T18:00:00Z' }, ahora),
    ).toBe(false);
  });

  it('no pisa lo que fijó una persona', () => {
    const n = (author_name: string, mas: object = {}) => [
      {
        created_at: '2026-12-20T12:00:00Z',
        tipo: 'reunion',
        note: 'Vienen a conocer',
        author_name,
        next_contact_date: '2027-01-15',
        next_contact_done_at: null,
        ...mas,
      },
    ];
    const escribio = '2026-12-26T12:00:00Z';
    expect(hayQueMoverlo(n('Camila'), escribio, HOY)).toBe(false);
    expect(hayQueMoverlo(n('Bela'), escribio, HOY)).toBe(true);
    expect(
      hayQueMoverlo(
        n('Camila', { note: 'Cotización enviada por correo a a@x.cl' }),
        escribio,
        HOY,
      ),
    ).toBe(true);
    expect(
      hayQueMoverlo(
        n('Camila', { next_contact_date: '2026-12-22' }),
        escribio,
        HOY,
      ),
    ).toBe(true);
    // Ya se anotó después de que escribió.
    expect(
      hayQueMoverlo(
        n('Bela', { created_at: '2026-12-26T18:00:00Z' }),
        escribio,
        HOY,
      ),
    ).toBe(false);
    expect(hayQueMoverlo([], escribio, HOY)).toBe(true);
  });
});
