import { ValidationPipe } from '@nestjs/common';
import { hoyEnChile } from 'src/payments/cuotas-que-se-llenan';
import { CandadoDeNominaRepository } from '../candado-de-nomina.repository';
import { PeopleRepository } from '../people.repository';
import { PeopleService } from '../people.service';
import { MisPagosRepository } from '../turnos/mis-pagos.repository';
import { MisPagosService } from '../turnos/mis-pagos.service';
import {
  masDias,
  mensajeDeTurnos,
  nuevoCodigo,
  rangoEnPalabras,
  tieneFormaDeCodigo,
  whatsappCon,
} from '../turnos/turnos';
import { ResponderTurnosDto } from '../turnos/turnos.dto';
import { TurnosRepository } from '../turnos/turnos.repository';
import { TurnosService } from '../turnos/turnos.service';
import { baseEnMemoria, type Fila } from './base-en-memoria';

/**
 * EL LINK PARA CONFIRMAR TURNOS (doc 10 §27, 12-12-2026). Corre los
 * repositorios de verdad contra una base en memoria con dos empresas.
 */
const HOY = hoyEnChile();
const D1 = masDias(HOY, 1);
const D2 = masDias(HOY, 2);

const MATIAS = { name: 'Matías Zapata', phone: '+56 9 1111 2222' };
const ROSA = { name: 'Rosa Pérez', phone: null };

const jornada = (id: number, mas: Record<string, unknown>): Fila => ({
  id,
  company_id: 1,
  person_id: 16,
  people: MATIAS,
  kind: 'freelance',
  day: D1,
  starts_at: '09:00:00',
  ends_at: '19:00:00',
  amount: 40000,
  status: 'por_confirmar',
  quotation_id: null,
  payroll_id: null,
  tip_payroll_id: null,
  solo_propina: false,
  ajuste: null,
  management_resources: { name: 'Garzón' },
  quotations: null,
  ...mas,
});

function armar() {
  const tablas: Record<string, Fila[]> = {
    people: [
      { id: 16, company_id: 1, status: 'activa', ...MATIAS },
      { id: 17, company_id: 1, status: 'activa', ...ROSA },
      { id: 90, company_id: 2, status: 'activa', name: 'Ajena' },
    ],
    event_staff: [
      jornada(1, {
        quotation_id: 'q1',
        quotations: {
          event_type: 'Paseo',
          quotation_status: 'aceptada',
          clients: { name: 'Ferrocarril' },
        },
      }),
      jornada(2, { day: D2 }),
      jornada(3, { person_id: 17, people: ROSA }),
      jornada(4, {
        person_id: 17,
        people: ROSA,
        day: D2,
        quotation_id: 'q2',
        quotations: {
          event_type: 'Matrimonio',
          quotation_status: 'aceptada',
          clients: { name: 'Juan Soto' },
        },
      }),
      // Lo que NO se confirma: planta, solo propina, evento anulado, pasado.
      jornada(5, { kind: 'planta', amount: null }),
      jornada(6, { solo_propina: true }),
      jornada(7, {
        quotation_id: 'q3',
        quotations: { quotation_status: 'cancelada' },
      }),
      jornada(8, { day: masDias(HOY, -1) }),
      jornada(9, { company_id: 2, person_id: 90, people: { name: 'Ajena' } }),
    ],
    enlaces_de_turnos: [],
    respuestas_de_turnos: [],
    staff_sheets: [],
    tip_pools: [],
    payrolls: [],
  };
  const logger = {
    setContext: jest.fn(),
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  } as never;
  const base = baseEnMemoria(tablas) as never;
  const personas = new PeopleRepository(
    base,
    logger,
    new CandadoDeNominaRepository(base, logger),
  );
  const people = new PeopleService(personas, logger);
  const deTurnos = new TurnosRepository(base, logger);
  const turnos = new TurnosService(
    deTurnos,
    people,
    {
      findOne: () =>
        Promise.resolve({
          data: { name: 'Valle del Sol', whatsapp: '+56 9 4058 8585' },
        }),
    } as never,
    { get: () => 'https://www.eventi-app.com/' } as never,
    new MisPagosService(new MisPagosRepository(base), deTurnos, personas),
    logger,
  );
  const fila = (id: number) => tablas.event_staff.find((f) => f.id === id)!;
  const codigoDe = (persona: number) =>
    String(
      tablas.enlaces_de_turnos.find((e) => e.person_id === persona)?.codigo,
    );
  /** Lo que hace el controller al editar una jornada desde la planificación. */
  const editar = async (id: number, dto: Record<string, unknown>) =>
    turnos.trasElCambio(1, await people.updateStaff(id, dto, 1), dto);
  return { tablas, turnos, fila, codigoDe, editar };
}

const preparado = async () => {
  const a = armar();
  await a.turnos.preparar(1, HOY, D2, 'u1');
  const matias = a.codigoDe(16);
  const ver = () => a.turnos.ver(matias);
  const responder = async (
    cuales: Record<number, 'si' | 'no' | 'pendiente'>,
    codigo = matias,
  ) => {
    const { turnos } = await ver();
    return a.turnos.responder(
      codigo,
      turnos
        .filter((t) => cuales[t.turno])
        .map((t) => ({
          turno: t.turno,
          firma: t.firma,
          respuesta: cuales[t.turno],
        })),
    );
  };
  return { ...a, matias, ver, responder };
};

describe('El link para confirmar turnos', () => {
  it('cada persona ve solo lo suyo, lo freelance y lo que viene', async () => {
    const { ver, turnos, codigoDe } = await preparado();
    const v = await ver();
    expect(v.nombre).toBe('Matías');
    expect(v.turnos.map((t) => t.turno)).toEqual([1, 2]);
    expect(v.turnos[0]).toMatchObject({
      dia: D1,
      entrada: '09:00',
      salida: '19:00',
      monto: 40000,
      estado: 'pendiente',
    });
    const rosa = await turnos.ver(codigoDe(17));
    expect(rosa.turnos.map((t) => t.turno)).toEqual([3, 4]);
    // Ni el evento ni el apellido salen en la página (Felipe, 12-12).
    expect(JSON.stringify([v, rosa])).not.toMatch(
      /Ferrocarril|Juan Soto|Matrimonio|Zapata|Pérez/,
    );
    // El equipo sí ve el evento.
    const { personas } = await turnos.lista(1, HOY, D2);
    expect(personas.find((p) => p.person_id === 16)?.turnos[0].evento).toBe(
      'Ferrocarril',
    );
  });

  it('confirmar deja la jornada confirmada, con la foto de lo que vio', async () => {
    const { responder, fila, tablas } = await preparado();
    const v = await responder({ 1: 'si' });
    expect(fila(1).status).toBe('confirmado');
    expect(fila(2).status).toBe('por_confirmar');
    expect(fila(1)).toMatchObject({ amount: 40000, starts_at: '09:00:00' });
    expect(v.turnos.map((t) => t.estado)).toEqual(['si', 'pendiente']);
    expect(tablas.respuestas_de_turnos[0]).toMatchObject({
      company_id: 1,
      event_staff_id: 1,
      person_id: 16,
      respuesta: 'si',
      foto: { day: D1, amount: 40000 },
    });
  });

  it('«no puedo» avisa sin borrar ni confirmar', async () => {
    const { responder, fila, turnos } = await preparado();
    await responder({ 1: 'no' });
    expect(fila(1)).toMatchObject({ status: 'por_confirmar', person_id: 16 });
    const { personas } = await turnos.lista(1, HOY, D2);
    const matias = personas.find((p) => p.person_id === 16);
    expect(matias?.turnos.map((t) => t.estado)).toEqual(['no', 'pendiente']);
  });

  it('lo confirmado es firme: ni «no puedo» ni «Cambiar», falten otros o no', async () => {
    const { responder, fila, tablas } = await preparado();
    await responder({ 1: 'si' });
    for (const r of ['no', 'pendiente'] as const)
      await expect(responder({ 1: r })).rejects.toThrow('ya quedó confirmado');
    // Si va junto con otra respuesta, no se escribe ninguna.
    await expect(responder({ 1: 'no', 2: 'si' })).rejects.toThrow(
      'ya quedó confirmado',
    );
    expect(fila(2).status).toBe('por_confirmar');
    await responder({ 2: 'si' });
    await expect(responder({ 1: 'no' })).rejects.toThrow('ya quedó confirmado');
    // Apretar dos veces lo mismo no molesta.
    await expect(responder({ 1: 'si' })).resolves.toBeDefined();
    expect(fila(1).status).toBe('confirmado');
    expect(tablas.respuestas_de_turnos.map((r) => r.respuesta)).toEqual([
      'si',
      'si',
    ]);
  });

  it('el «no puedo» sí se cambia mientras le falte alguno por responder', async () => {
    const { responder, fila } = await preparado();
    await responder({ 1: 'no' });
    const v = await responder({ 1: 'pendiente' });
    expect(v.turnos.find((t) => t.turno === 1)?.estado).toBe('pendiente');
    await responder({ 1: 'no' });
    await responder({ 1: 'si' });
    expect(fila(1).status).toBe('confirmado');
    // Respondidos todos, se cierra, como siempre.
    await responder({ 2: 'no' });
    await expect(responder({ 2: 'si' })).rejects.toThrow('Ya respondiste');
  });

  it('lo que confirmó el equipo tampoco se deshace desde el link', async () => {
    const { responder, editar, fila } = await preparado();
    await editar(1, { status: 'confirmado' });
    await expect(responder({ 1: 'no' })).rejects.toThrow('ya quedó confirmado');
    expect(fila(1).status).toBe('confirmado');
  });

  it('si el equipo la reabre o cambia el horario, se responde de nuevo', async () => {
    const { responder, editar, fila, ver } = await preparado();
    await responder({ 1: 'si', 2: 'si' });
    await editar(1, { status: 'por_confirmar' });
    expect((await ver()).turnos[0].estado).toBe('pendiente');
    await responder({ 1: 'no' });
    expect(fila(1).status).toBe('por_confirmar');
    await editar(2, { starts_at: '08:00' });
    await responder({ 2: 'no' });
    expect((await ver()).turnos.map((t) => t.estado)).toEqual(['no', 'no']);
  });

  it('un código no responde por el turno de otra persona ni de otra empresa', async () => {
    const { turnos, matias, fila, codigoDe } = await preparado();
    const rosa = await turnos.ver(codigoDe(17));
    const ajeno = { ...rosa.turnos[0], respuesta: 'si' as const };
    await expect(turnos.responder(matias, [ajeno])).rejects.toThrow(
      'ya no está',
    );
    await expect(
      turnos.responder(matias, [{ ...ajeno, turno: 9 }]),
    ).rejects.toThrow('ya no está');
    expect(fila(3).status).toBe('por_confirmar');
    expect(fila(9).status).toBe('por_confirmar');
  });

  it('si el monto cambió mientras miraba, no acepta nada', async () => {
    const { turnos, ver, matias, editar, fila } = await preparado();
    const antes = (await ver()).turnos;
    await editar(1, { amount: 35000 });
    await expect(
      turnos.responder(
        matias,
        antes.map((t) => ({
          turno: t.turno,
          firma: t.firma,
          respuesta: 'si' as const,
        })),
      ),
    ).rejects.toThrow('cambió recién');
    expect(fila(1).status).toBe('por_confirmar');
    expect(fila(2).status).toBe('por_confirmar');
  });

  it('cambiar el horario de lo confirmado lo deja por confirmar otra vez', async () => {
    const { responder, editar, fila, ver } = await preparado();
    await responder({ 1: 'si', 2: 'si' });
    await editar(1, { starts_at: '08:00' });
    expect(fila(1).status).toBe('por_confirmar');
    expect((await ver()).turnos.map((t) => t.estado)).toEqual([
      'pendiente',
      'si',
    ]);
    // Lo que no es horario, día ni monto no la reabre.
    await editar(2, { notes: 'trae zapatos' });
    expect(fila(2).status).toBe('confirmado');
    // Si el equipo la cambia y la confirma en el mismo gesto, manda el equipo.
    await editar(2, { amount: 45000, status: 'confirmado' });
    expect(fila(2).status).toBe('confirmado');
    expect((await ver()).turnos[1].estado).toBe('si');
  });

  it('lo que el equipo confirmó por teléfono no se reabre al editarlo', async () => {
    const { editar, fila } = await preparado();
    await editar(2, { status: 'confirmado' });
    await editar(2, { amount: 50000 });
    expect(fila(2).status).toBe('confirmado');
  });

  it('sin monto no se puede confirmar, pero sí decir que no', async () => {
    const { responder, editar, fila } = await preparado();
    await editar(1, { amount: null });
    await expect(responder({ 1: 'si' })).rejects.toThrow('no tiene monto');
    await responder({ 1: 'no' });
    expect(fila(1).status).toBe('por_confirmar');
  });

  it('vencido, inventado o de alguien bloqueado: no abre', async () => {
    const { turnos, tablas, matias } = await preparado();
    await expect(turnos.ver('aaaaaaaaaa')).rejects.toThrow('no está');
    await expect(turnos.ver('../../x')).rejects.toThrow('no está');
    tablas.people[0].status = 'bloqueada';
    await expect(turnos.ver(matias)).rejects.toThrow('no está');
    tablas.people[0].status = 'activa';
    // 30 días de gracia después del último turno (§27.1).
    const e = tablas.enlaces_de_turnos.find((x) => x.codigo === matias)!;
    tablas.event_staff = [];
    e.hasta = masDias(HOY, -30);
    await expect(turnos.ver(matias)).resolves.toBeDefined();
    e.hasta = masDias(HOY, -31);
    await expect(turnos.ver(matias)).rejects.toThrow('no está');
  });

  it('el link vigente se alarga con el mismo código; el vencido cambia', async () => {
    const { turnos, tablas, matias, codigoDe } = await preparado();
    const D5 = masDias(HOY, 5);
    tablas.event_staff.push(jornada(10, { day: D5 }));
    const { personas } = await turnos.lista(1, HOY, D5);
    expect(personas.find((p) => p.person_id === 16)?.enlace).toBeNull();
    expect(personas.find((p) => p.person_id === 17)?.enlace).not.toBeNull();
    await turnos.preparar(1, HOY, D5, 'u1');
    expect(codigoDe(16)).toBe(matias);
    // Terminó hace poco: sigue vivo y conserva el código.
    tablas.event_staff = tablas.event_staff.filter((f) => f.id !== 8);
    const hasta = (n: number) =>
      tablas.enlaces_de_turnos.forEach((e) => (e.hasta = masDias(HOY, n)));
    hasta(-30);
    await turnos.preparar(1, HOY, D5, 'u1');
    expect(codigoDe(16)).toBe(matias);
    hasta(-31);
    await turnos.preparar(1, HOY, D5, 'u1');
    expect(codigoDe(16)).not.toBe(matias);
    expect(tablas.enlaces_de_turnos).toHaveLength(2);
  });

  it('la ficha prepara solo el link de esa persona, hasta su último turno', async () => {
    const { turnos, tablas } = armar();
    const { personas } = await turnos.preparar(
      1,
      HOY,
      masDias(HOY, 60),
      'u1',
      16,
    );
    expect(personas.map((p) => p.person_id)).toEqual([16]);
    expect(tablas.enlaces_de_turnos).toHaveLength(1);
    expect(tablas.enlaces_de_turnos[0]).toMatchObject({
      person_id: 16,
      hasta: personas[0].turnos[personas[0].turnos.length - 1].day,
    });
  });

  it('todos tienen link, también sin turnos, y no cambia al pedirlo de nuevo', async () => {
    const { turnos, tablas, codigoDe } = armar();
    tablas.people.push({
      id: 18,
      company_id: 1,
      status: 'activa',
      name: 'Ana Ruiz',
      phone: null,
    });
    const { url } = await turnos.linkDe(1, 18, 'u1');
    expect(url).toBe(`https://www.eventi-app.com/t/${codigoDe(18)}`);
    expect((await turnos.linkDe(1, 18, 'u1')).url).toBe(url);
    const v = await turnos.ver(codigoDe(18));
    expect(v).toMatchObject({ nombre: 'Ana', turnos: [], trabajados: [] });
    // Enviarlo le da 30 días desde hoy; vencido, nace otro.
    const e = tablas.enlaces_de_turnos.find((x) => x.person_id === 18)!;
    e.hasta = masDias(HOY, -29);
    await turnos.marcarEnviado(1, 18);
    expect(e.hasta).toBe(HOY);
    e.hasta = masDias(HOY, -31);
    expect((await turnos.linkDe(1, 18, 'u1')).url).not.toBe(url);
    // Con turnos, es el mismo link de la planificación, hasta el último.
    const deMatias = await turnos.linkDe(1, 16, 'u1');
    expect(deMatias.url).toContain(codigoDe(16));
    expect(
      tablas.enlaces_de_turnos.find((x) => x.person_id === 16)?.hasta,
    ).toBe(D2);
    await turnos.marcarEnviado(1, 16);
    expect(
      tablas.enlaces_de_turnos.find((x) => x.person_id === 16)?.hasta,
    ).toBe(D2);
  });

  it('sin link para alguien bloqueado ni de otra empresa', async () => {
    const { turnos, tablas } = armar();
    tablas.people[0].status = 'bloqueada';
    await expect(turnos.linkDe(1, 16, 'u1')).rejects.toThrow('bloqueada');
    await expect(turnos.linkDe(1, 90, 'u1')).rejects.toThrow('No encontramos');
    expect(tablas.enlaces_de_turnos).toHaveLength(0);
  });

  it('la lista trae el WhatsApp escrito, y sabe si lo abrió', async () => {
    const { turnos, ver } = await preparado();
    const de = async (id: number) =>
      (await turnos.lista(1, HOY, D2)).personas.find((p) => p.person_id === id);
    const m = await de(16);
    expect(m?.enlace?.abierto_en).toBeNull();
    expect(m?.enlace?.whatsapp).toContain('https://wa.me/56911112222?text=');
    expect(decodeURIComponent(m?.enlace?.whatsapp ?? '')).toContain(
      'https://www.eventi-app.com/t/',
    );
    // Sin teléfono: hay link para copiar, no WhatsApp.
    expect((await de(17))?.enlace).toMatchObject({ whatsapp: null });
    await ver();
    expect((await de(16))?.enlace?.abierto_en).not.toBeNull();
    // La otra empresa no aparece.
    expect(await de(90)).toBeUndefined();
  });

  it('el motor rechaza un horario o un monto en la respuesta', async () => {
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    });
    const con = (extra: object) =>
      pipe.transform(
        {
          codigo: 'abcdefghjk',
          respuestas: [{ turno: 1, firma: 'x', respuesta: 'si', ...extra }],
        },
        { type: 'body', metatype: ResponderTurnosDto },
      );
    await expect(con({})).resolves.toBeDefined();
    await expect(con({ monto: 90000 })).rejects.toThrow();
    await expect(con({ amount: 90000 })).rejects.toThrow();
    await expect(con({ starts_at: '12:00' })).rejects.toThrow();
  });
});

describe('Las palabras del link', () => {
  it('rango, código y teléfono', () => {
    expect(rangoEnPalabras('2026-12-13', '2026-12-21')).toBe(
      'del 13 al 21 de diciembre',
    );
    expect(rangoEnPalabras('2026-12-30', '2027-01-02')).toBe(
      'del 30 de diciembre al 2 de enero',
    );
    expect(tieneFormaDeCodigo(nuevoCodigo())).toBe(true);
    expect(whatsappCon('950955947')).toBe('https://wa.me/56950955947');
    expect(whatsappCon('123')).toBeNull();
  });

  it('el mensaje: la primera vez y el recordatorio', () => {
    const base = {
      nombre: 'Matías Zapata',
      empresa: 'Valle del Sol',
      dias: ['2026-12-13', '2026-12-21'],
      faltan: 1,
      enlace: 'https://x/t/abc',
    };
    expect(mensajeDeTurnos({ ...base, yaEnviado: false })).toBe(
      'Hola Matías, estos son tus turnos del 13 al 21 de diciembre en Valle del Sol. Revísalos y confírmanos si puedes venir:\nhttps://x/t/abc',
    );
    expect(mensajeDeTurnos({ ...base, yaEnviado: true })).toContain(
      'te falta 1 turno por responder',
    );
  });
});
