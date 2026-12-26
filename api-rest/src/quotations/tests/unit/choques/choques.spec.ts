import type { PinoLogger } from 'nestjs-pino';
import type { QuotationFollowupsService } from 'src/quotation-followups/quotation-followups.service';
import type { User } from 'src/users/entities/user.entity';
import { mockPinoLogger } from '../../../../testing/mocks';
import {
  choquesDe,
  type CotizacionDelChoque,
  diasCerrados,
  esExclusiva,
  notaDelChoque,
  rangoDe,
  tieneExclusividad,
} from '../../../choques/choques';
import type {
  ChoquesRepository,
  FilaDelChoque,
} from '../../../choques/choques.repository';
import { ChoquesDeFechaService } from '../../../choques/choques.service';

// Los topes de calendario (Felipe, 18-10-2026; mapa 02 §5.6): cuando una
// cotización se acepta, las vivas que caen en sus fechas llevan el tope
// hasta que deja de existir o alguien aprieta «Sí, puede seguir». Sin atajo
// por evento. Datos de prueba con las formas de los casos reales de ese día.

const HOY = '2026-10-18';
const cot = (
  id: string,
  n: number,
  desde: string,
  hasta: string | null = null,
  extra: Partial<CotizacionDelChoque> = {},
): CotizacionDelChoque => ({
  id,
  quotation_number: n,
  event_date: `${desde}T00:00:00+00:00`,
  event_end_date: hasta ? `${hasta}T00:00:00+00:00` : null,
  cliente: `Cliente ${n}`,
  ...extra,
});

describe('qué choca (mapa 02 §5.6)', () => {
  it('una viva que cae dentro de una estadía aceptada choca (la forma de la 500 de Rudel)', () => {
    const r = choquesDe({
      vivas: [cot('v', 634, '2026-11-09'), cot('w', 586, '2026-11-25')],
      aceptadas: [cot('a', 500, '2026-11-09', '2026-11-22')],
      decisiones: [],
      hoy: HOY,
    });
    expect(r).toEqual([
      {
        quotation_id: 'v',
        quotation_number: 634,
        aceptada: {
          id: 'a',
          numero: 500,
          cliente: 'Cliente 500',
          desde: '2026-11-09',
          hasta: '2026-11-22',
          exclusiva: false,
        },
      },
    ]);
  });

  it('una viva de varios días choca si se topa en cualquier día', () => {
    expect(
      choquesDe({
        vivas: [cot('v', 569, '2026-11-24', '2026-11-27')],
        aceptadas: [cot('a', 384, '2026-11-27', null, { exclusiva: true })],
        decisiones: [],
        hoy: HOY,
      })[0].aceptada,
    ).toMatchObject({ numero: 384, exclusiva: true });
  });

  it('lo que ya pasó no choca, y una cotización no choca consigo misma', () => {
    expect(
      choquesDe({
        vivas: [cot('v', 1, '2026-10-10'), cot('a', 2, '2026-11-01')],
        aceptadas: [cot('x', 3, '2026-10-10'), cot('a', 2, '2026-11-01')],
        decisiones: [],
        hoy: HOY,
      }),
    ).toEqual([]);
  });

  it('lo decidido con esas fechas no vuelve; si una cambia de fecha, vuelve', () => {
    const base = {
      vivas: [cot('v', 634, '2026-11-12')],
      aceptadas: [cot('a', 500, '2026-11-09', '2026-11-22')],
      hoy: HOY,
    };
    const decidida = {
      quotation_id: 'v',
      aceptada_id: 'a',
      decision: 'puede_seguir' as const,
      fechas_viva: '2026-11-12..2026-11-12',
      fechas_aceptada: '2026-11-09..2026-11-22',
    };
    expect(choquesDe({ ...base, decisiones: [decidida] })).toEqual([]);
    // La viva se movió un día, pero sigue dentro de la estadía: se revisa
    // de nuevo, porque la decisión fue sobre "esa fecha".
    expect(
      choquesDe({
        ...base,
        vivas: [cot('v', 634, '2026-11-13')],
        decisiones: [decidida],
      }),
    ).toHaveLength(1);
  });

  it('una decisión vieja de «gestionar» (del laboratorio) no saca el tope', () => {
    expect(
      choquesDe({
        vivas: [cot('v', 459, '2026-11-27')],
        aceptadas: [cot('a', 384, '2026-11-27', null, { exclusiva: true })],
        decisiones: [
          {
            quotation_id: 'v',
            aceptada_id: 'a',
            decision: 'gestionar',
            fechas_viva: '2026-11-27..2026-11-27',
            fechas_aceptada: '2026-11-27..2026-11-27',
          },
        ],
        hoy: HOY,
      }),
    ).toHaveLength(1);
  });

  it('un fin anterior al inicio (error de datos, como la 498) cuenta como un día', () => {
    expect(
      rangoDe({
        event_date: '2026-12-04T00:00:00+00:00',
        event_end_date: '2026-11-04T00:00:00+00:00',
      }),
    ).toEqual({ desde: '2026-12-04', hasta: '2026-12-04' });
  });

  it('un «puede seguir» de antes no vale si después quedó exclusiva', () => {
    const p = {
      vivas: [cot('v', 634, '2026-11-27')],
      decisiones: [
        {
          quotation_id: 'v',
          aceptada_id: 'a',
          decision: 'puede_seguir' as const,
          fechas_viva: '2026-11-27..2026-11-27',
          fechas_aceptada: '2026-11-27..2026-11-27',
        },
      ],
      hoy: '2026-11-01',
    };
    const con = (exclusiva: boolean) =>
      choquesDe({
        ...p,
        aceptadas: [cot('a', 384, '2026-11-27', null, { exclusiva })],
      });
    expect(con(false)).toHaveLength(0);
    expect(con(true)).toHaveLength(1);
  });

  it('la exclusividad sale del ítem del catálogo', () => {
    expect(
      tieneExclusividad({
        fixed_services: [{ name: 'Exclusividad Vie a Dom (Empresas)' }],
      }),
    ).toBe(true);
    expect(tieneExclusividad({ fixed_services: [{ name: 'Salón' }] })).toBe(
      false,
    );
  });

  it('la exclusividad también sale del interruptor, aunque no la traigan los servicios', () => {
    expect(esExclusiva({ exclusividad: true, items: {} })).toBe(true);
    expect(esExclusiva({ exclusividad: false, items: {} })).toBe(false);
    expect(esExclusiva({ items: { fixed_services: ['Exclusividad'] } })).toBe(
      true,
    );
  });

  it('los días cerrados: desde hoy, en orden y solo de los exclusivos', () => {
    const e = (desde: string, hasta: string | null, exclusividad: boolean) => ({
      event_date: `${desde}T00:00:00+00:00`,
      event_end_date: hasta && `${hasta}T00:00:00+00:00`,
      exclusividad,
    });
    expect(
      diasCerrados(
        [
          e('2027-01-06', '2027-01-08', true),
          e('2026-12-25', '2026-12-27', true),
          e('2026-12-27', null, true),
          e('2026-12-29', null, false),
        ],
        '2026-12-26',
      ),
    ).toEqual([
      '2026-12-26',
      '2026-12-27',
      '2027-01-06',
      '2027-01-07',
      '2027-01-08',
    ]);
  });

  it('la línea de la bitácora, sin cifras', () => {
    const a = {
      id: 'a',
      numero: 500,
      cliente: 'Rudel S.A.',
      desde: '2026-11-09',
      hasta: '2026-11-22',
      exclusiva: false,
    };
    expect(notaDelChoque(a)).toBe(
      'Revisado el choque de fecha con la N° 500 (Rudel S.A.), aceptada del 09-11 al 22-11: puede seguir con su fecha.',
    );
    expect(
      notaDelChoque({
        ...a,
        numero: 384,
        cliente: 'Jabones Maritano',
        desde: '2026-11-27',
        hasta: '2026-11-27',
        exclusiva: true,
      }),
    ).toBe(
      'Revisado el choque de fecha con la N° 384 (Jabones Maritano), aceptada el 27-11, con exclusividad: puede seguir con su fecha.',
    );
  });
});

describe('ChoquesDeFechaService.seguir', () => {
  const usuario = {
    id: 'u1',
    company_id: 1,
    role: 'administrador',
    email: 'felipe@valledelsolquillon.cl',
  } as unknown as User;
  const fila = (
    id: string,
    n: number,
    estado: string,
    desde: string,
    hasta: string | null = null,
    items: unknown = {},
  ): FilaDelChoque => ({
    id,
    quotation_number: n,
    quotation_status: estado,
    event_date: `${desde}T00:00:00+00:00`,
    event_end_date: hasta ? `${hasta}T00:00:00+00:00` : null,
    items,
    clients: { name: `Cliente ${n}` },
  });
  // Fechas lejanas: la prueba no caduca.
  const armar = (viva: FilaDelChoque, aceptada: FilaDelChoque) => {
    const repositorio = {
      una: jest.fn((_: number, id: string) =>
        Promise.resolve(id === viva.id ? viva : aceptada),
      ),
      guardar: jest.fn().mockResolvedValue(undefined),
    };
    const bitacora = { create: jest.fn().mockResolvedValue({ id: 900 }) };
    const servicio = new ChoquesDeFechaService(
      repositorio as unknown as ChoquesRepository,
      bitacora as unknown as QuotationFollowupsService,
      mockPinoLogger() as unknown as PinoLogger,
    );
    return { servicio, repositorio, bitacora };
  };

  it('«Sí, puede seguir»: línea en la bitácora y la decisión con las fechas de ahora', async () => {
    const { servicio, repositorio, bitacora } = armar(
      fila('v', 634, 'enviada', '2099-11-12'),
      fila('a', 500, 'aceptada', '2099-11-09', '2099-11-22'),
    );

    await servicio.seguir(usuario, 'v', 'a');

    expect(bitacora.create).toHaveBeenCalledWith(usuario, {
      quotation_id: 'v',
      tipo: 'otro',
      note: 'Revisado el choque de fecha con la N° 500 (Cliente 500), aceptada del 09-11 al 22-11: puede seguir con su fecha.',
    });
    expect(repositorio.guardar).toHaveBeenCalledWith({
      company_id: 1,
      quotation_id: 'v',
      aceptada_id: 'a',
      decision: 'puede_seguir',
      fechas_viva: '2099-11-12..2099-11-12',
      fechas_aceptada: '2099-11-09..2099-11-22',
      followup_id: 900,
      decidido_por: 'u1',
    });
  });

  it('si la aceptada es exclusiva no se puede seguir, y dice de quién es', async () => {
    const { servicio, repositorio, bitacora } = armar(
      fila('v', 634, 'enviada', '2099-11-12'),
      { ...fila('a', 481, 'aceptada', '2099-11-12'), exclusividad: true },
    );
    await expect(servicio.seguir(usuario, 'v', 'a')).rejects.toThrow(
      'exclusivo de Cliente 481 (N° 481)',
    );
    expect(bitacora.create).not.toHaveBeenCalled();
    expect(repositorio.guardar).not.toHaveBeenCalled();
  });

  it('exclusividad: no se prende con otro aceptado esos días, y consigo misma no choca', async () => {
    const mia = fila('m', 481, 'aceptada', '2099-11-12');
    const con = (otras: FilaDelChoque[]) =>
      new ChoquesDeFechaService(
        {
          una: () => Promise.resolve(mia),
          cotizaciones: () => Promise.resolve([mia, ...otras]),
        } as unknown as ChoquesRepository,
        {} as unknown as QuotationFollowupsService,
        mockPinoLogger() as unknown as PinoLogger,
      ).exigirSinOtroEvento(1, 'm');
    await expect(
      con([fila('a', 500, 'aceptada', '2099-11-09', '2099-11-22')]),
    ).rejects.toThrow('Cliente 500 (N° 500), del 09-11 al 22-11');
    await expect(
      con([fila('b', 501, 'aceptada', '2099-11-13')]),
    ).resolves.toBeUndefined();
  });

  it('si ya no chocan o cambió un estado, 409 sin tocar la bitácora', async () => {
    const corrida = armar(
      fila('v', 634, 'enviada', '2099-12-01'),
      fila('a', 500, 'aceptada', '2099-11-09', '2099-11-22'),
    );
    await expect(corrida.servicio.seguir(usuario, 'v', 'a')).rejects.toThrow(
      'Ya no chocan',
    );
    expect(corrida.bitacora.create).not.toHaveBeenCalled();

    const cerrada = armar(
      fila('v', 634, 'rechazada', '2099-11-12'),
      fila('a', 500, 'aceptada', '2099-11-09', '2099-11-22'),
    );
    await expect(cerrada.servicio.seguir(usuario, 'v', 'a')).rejects.toThrow(
      'cambió de estado',
    );
    expect(cerrada.bitacora.create).not.toHaveBeenCalled();
  });
});
