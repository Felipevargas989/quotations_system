import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { PinoLogger } from 'nestjs-pino';
import { mockPinoLogger } from 'src/testing/mocks';
import type { FichaRepository } from '../ficha/ficha.repository';
import type { SeVieneService } from '../historia/se-viene.service';
import {
  LEIDA_SEGUN_LA_LECTURA_CORTA,
  LEIDA_SEGUN_LAS_BASES,
} from '../lectura/reglas';
import type { MercadoPublicoClient } from '../mercado-publico/mercado-publico.client';
import type { OportunidadesRepository } from '../oportunidades.repository';
import { OportunidadesService } from '../oportunidades.service';

const fila = (id: number, fecha_cierre: string | null) => ({
  id,
  codigo: `C-${id}`,
  proceso: {
    fecha_cierre,
    nombre: `Proceso ${id}`,
    organismo_codigo: null as string | null,
    fecha_publicacion: null as string | null,
  },
});

function armar(
  ganada?: { aceptar: jest.Mock },
  mercado?: {
    procesosDeLaZona: jest.Mock;
    historialDeOrganismos?: jest.Mock;
    recientesDeLaZona?: jest.Mock;
  },
  decisiones?: { ponerMotivo: jest.Mock },
  preparar?: { preparar: jest.Mock },
) {
  const repo = {
    listar: jest.fn().mockResolvedValue([]),
    ficha: jest.fn().mockResolvedValue(null),
    cambiosDe: jest.fn().mockResolvedValue([]),
    actualizar: jest.fn().mockResolvedValue({ id: 9, estado: 'en_estudio' }),
    esUsuarioDeLaEmpresa: jest.fn().mockResolvedValue(true),
    configDe: jest.fn().mockResolvedValue(null),
    datosDeEmpresa: jest.fn().mockResolvedValue(null),
    guardarConfig: jest.fn().mockResolvedValue(undefined),
    historialDeOrganismos: jest.fn().mockResolvedValue([]),
    procesosDeLaZona: jest.fn().mockResolvedValue([]),
    itemDeCompraAgil: jest.fn().mockResolvedValue(null),
    guardarProcesos: jest.fn().mockResolvedValue(undefined),
  };
  const fichas = {
    diasDeHistoriaPendientes: jest.fn().mockResolvedValue(900),
    responsableDe: jest.fn().mockResolvedValue(null),
    perfilDe: jest.fn().mockResolvedValue('perfil-felipe'),
    lecturasSolasDesde: jest.fn().mockResolvedValue([]),
  };
  const mp = { detalleCompraAgil: jest.fn().mockResolvedValue(null) };
  // El semáforo de «Se viene» (decisión 62) tiene sus propias pruebas
  // (se-viene.spec.ts): aquí deja pasar las series tal cual.
  const seViene = {
    conSemaforo: jest.fn((_empresa: number, series: unknown[]) =>
      Promise.resolve(series),
    ),
  };
  const servicio = new OportunidadesService(
    repo as unknown as OportunidadesRepository,
    mp as unknown as MercadoPublicoClient,
    mockPinoLogger() as unknown as PinoLogger,
    fichas as unknown as FichaRepository,
    seViene as unknown as SeVieneService,
    ganada as never,
    (mercado
      ? { recientesDeLaZona: jest.fn().mockResolvedValue([]), ...mercado }
      : undefined) as never,
    decisiones as never,
    preparar as never,
  );
  return { repo, mp, fichas, seViene, servicio };
}

describe('OportunidadesService — el detalle de una compra ágil se pide al abrirla (decisión 20)', () => {
  const compra = (cambios: Record<string, unknown> = {}) => ({
    id: 70,
    codigo: '1234-56-COT26',
    proceso: {
      tipo: 'compra_agil',
      nombre: 'Almuerzo de camaradería',
      descripcion: null,
      productos: [],
      organismo_codigo: null,
      fecha_publicacion: null,
      fecha_cierre: '2026-10-20T15:00:00+00:00',
      ...cambios,
    },
  });
  const ITEM = {
    codigo: '1234-56-COT26',
    nombre: 'Almuerzo de camaradería',
    institucion: { nombre_region: 'Región del Ñuble' },
  };
  const esperar = () => new Promise((listo) => setImmediate(listo));

  it('sin detalle: la ficha sale al tiro con "trayendo" y el detalle se guarda por detrás', async () => {
    const { repo, mp, servicio } = armar();
    repo.ficha.mockResolvedValue(compra());
    repo.itemDeCompraAgil.mockResolvedValue(ITEM);
    mp.detalleCompraAgil.mockResolvedValue({
      descripcion: 'Almuerzo para 80 funcionarios',
      productos_solicitados: [{ nombre: 'Almuerzo', descripcion: '80' }],
    });

    const ficha = await servicio.ficha(1, 70);

    expect(ficha.detalle_mp).toBe('trayendo');
    await esperar();
    expect(mp.detalleCompraAgil).toHaveBeenCalledWith('1234-56-COT26');
    const [[guardados]] = repo.guardarProcesos.mock.calls as [
      [Array<Record<string, unknown>>],
    ];
    expect(guardados[0]).toMatchObject({
      codigo: '1234-56-COT26',
      descripcion: 'Almuerzo para 80 funcionarios',
    });
  });

  it('si Mercado Público no lo entrega, queda "no disponible" y no se vuelve a pedir al tiro', async () => {
    const { repo, mp, servicio } = armar();
    repo.ficha.mockResolvedValue(compra());
    repo.itemDeCompraAgil.mockResolvedValue(ITEM);
    mp.detalleCompraAgil.mockRejectedValue(new Error('504'));

    await servicio.ficha(1, 70);
    await esperar();
    const otraVez = await servicio.ficha(1, 70);

    expect(otraVez.detalle_mp).toBe('no_disponible');
    expect(mp.detalleCompraAgil).toHaveBeenCalledTimes(1);
    expect(repo.guardarProcesos).not.toHaveBeenCalled();
  });

  it('con detalle, o si es una licitación, no se pide nada', async () => {
    const { repo, mp, servicio } = armar();
    repo.ficha.mockResolvedValue(
      compra({ descripcion: 'Ya tiene descripción' }),
    );
    expect((await servicio.ficha(1, 70)).detalle_mp).toBeNull();
    repo.ficha.mockResolvedValue(compra({ tipo: 'licitacion' }));
    expect((await servicio.ficha(1, 70)).detalle_mp).toBeNull();
    await esperar();
    expect(mp.detalleCompraAgil).not.toHaveBeenCalled();
  });
});

describe('OportunidadesService — la bandeja', () => {
  it('por omisión, solo lo vigente; de lo que cierra antes a lo que cierra después', async () => {
    const { repo, servicio } = armar();
    repo.listar.mockResolvedValue([
      fila(1, null),
      fila(2, '2026-11-20T18:00:00+00:00'),
      fila(3, '2026-10-19T19:00:00+00:00'),
    ]);

    const lista = await servicio.listar(1, {});

    expect(repo.listar).toHaveBeenCalledWith(1, {
      vigentes: true,
      semaforo: undefined,
      parte: undefined,
      estado: undefined,
      tipo: undefined,
      limite: 3000,
    });
    expect(lista.map((f) => f.id)).toEqual([3, 2, 1]);
  });

  it('la bandeja puede pedir todo menos las rojas, y las rojas aparte', async () => {
    const { repo, servicio } = armar();
    await servicio.listar(1, { sin_rojas: true });
    expect(repo.listar).toHaveBeenLastCalledWith(
      1,
      expect.objectContaining({ vigentes: true, parte: 'sin_rojas' }),
    );
    await servicio.listar(1, { semaforo: 'rojo' });
    expect(repo.listar).toHaveBeenLastCalledWith(
      1,
      expect.objectContaining({ semaforo: 'rojo', parte: undefined }),
    );
    // Lo que se ve de partida manda sobre «sin rojas».
    await servicio.listar(1, { de_partida: true, sin_rojas: true });
    expect(repo.listar).toHaveBeenLastCalledWith(
      1,
      expect.objectContaining({ vigentes: true, parte: 'de_partida' }),
    );
  });

  it('el historial se pide con vigentes: false', async () => {
    const { repo, servicio } = armar();
    await servicio.listar(1, { vigentes: false, estado: 'descartada' });
    expect(repo.listar).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ vigentes: false, estado: 'descartada' }),
    );
  });

  it('dice cuáles leyó el análisis de las bases, el revisor de la decisión 129', async () => {
    const { repo, servicio } = armar();
    const filas = () => [
      { ...fila(1, null), leida_con: LEIDA_SEGUN_LAS_BASES },
      { ...fila(2, null), leida_con: 'claude-haiku-5-5, reglas del 11-11' },
    ];
    // Y la lectura corta cuenta igual (decisión 132).
    repo.listar.mockResolvedValueOnce([
      { ...fila(3, null), leida_con: LEIDA_SEGUN_LA_LECTURA_CORTA },
    ]);
    expect((await servicio.listar(1, {}))[0].segun_las_bases).toBe(true);
    repo.listar.mockResolvedValue(filas());
    const vigentes = await servicio.listar(1, {});
    expect(vigentes.map((f) => [f.id, f.segun_las_bases])).toEqual([
      [1, true],
      [2, false],
    ]);
    repo.listar.mockResolvedValue(filas());
    const historial = await servicio.listar(1, { vigentes: false });
    expect(historial.map((f) => f.segun_las_bases)).toEqual([true, false]);
  });
});

describe('OportunidadesService — el año anterior', () => {
  const profesor = {
    id: 9,
    codigo: '4364-13-LE26',
    proceso: {
      fecha_cierre: '2026-10-19T19:00:00+00:00',
      nombre: 'Producción de Evento día del Profesor',
      organismo_codigo: '1234',
      fecha_publicacion: '2026-10-09T18:54:00+00:00',
    },
  };
  const profesor2025 = {
    codigo: '4364-5-LE25',
    nombre: 'Producción de evento día del profesor',
    organismo_codigo: '1234',
    fecha_publicacion: '2025-10-03T15:00:00+00:00',
    monto: null,
    adjudicacion: {
      oferentes: 1,
      ganadores: [
        {
          nombre: 'SOL DE QUILLON SPA',
          cantidad: 1,
          monto_unitario: 12_000_000,
        },
      ],
    },
  };

  it('cada fila de la bandeja trae su compra del año anterior', async () => {
    const { repo, servicio } = armar();
    repo.listar.mockResolvedValue([profesor, fila(2, null)]);
    repo.historialDeOrganismos.mockResolvedValue([profesor2025]);

    const lista = await servicio.listar(1, {});

    expect(repo.historialDeOrganismos).toHaveBeenCalledWith(['1234']);
    expect(lista[0].anterior).toMatchObject({
      codigo: '4364-5-LE25',
      anio: 2025,
      ganadores: [{ nombre: 'SOL DE QUILLON SPA', monto: 12_000_000 }],
    });
    expect(lista[1].anterior).toBeNull();
  });

  it('el historial (lo cerrado) no lo busca', async () => {
    const { repo, servicio } = armar();
    repo.listar.mockResolvedValue([profesor]);
    await servicio.listar(1, { vigentes: false });
    expect(repo.historialDeOrganismos).not.toHaveBeenCalled();
  });

  it('la ficha también', async () => {
    const { repo, servicio } = armar();
    repo.ficha.mockResolvedValue(profesor);
    repo.historialDeOrganismos.mockResolvedValue([profesor2025]);
    const ficha = await servicio.ficha(1, 9);
    expect(ficha.anterior?.codigo).toBe('4364-5-LE25');
  });

  it('desde la 109 sale del mercado, con «la marca» del rubro, y ya no de la historia del radar', async () => {
    const mercado = {
      procesosDeLaZona: jest.fn().mockResolvedValue([]),
      historialDeOrganismos: jest.fn().mockResolvedValue([profesor2025]),
    };
    const { repo, servicio } = armar(undefined, mercado);
    repo.configDe.mockResolvedValue({
      regiones: ['Ñuble'],
      comunas_cercanas: [],
      perfil: null,
    });
    repo.listar.mockResolvedValue([profesor]);
    const lista = await servicio.listar(1, {});
    expect(mercado.historialDeOrganismos).toHaveBeenCalledWith(['1234']);
    expect(repo.historialDeOrganismos).not.toHaveBeenCalled();
    expect(lista[0].anterior?.codigo).toBe('4364-5-LE25');
  });

  it('mientras la capa del mercado esté vacía, sigue con la historia del radar', async () => {
    const mercado = {
      procesosDeLaZona: jest.fn().mockResolvedValue([]),
      historialDeOrganismos: jest.fn().mockResolvedValue(null),
    };
    const { repo, servicio } = armar(undefined, mercado);
    repo.listar.mockResolvedValue([profesor]);
    repo.historialDeOrganismos.mockResolvedValue([profesor2025]);
    const lista = await servicio.listar(1, {});
    expect(repo.historialDeOrganismos).toHaveBeenCalledWith(['1234']);
    expect(lista[0].anterior?.codigo).toBe('4364-5-LE25');
  });
});

describe('OportunidadesService — la ficha y decidir', () => {
  it('una ficha que no es de la empresa es 404', async () => {
    const { servicio } = armar();
    await expect(servicio.ficha(1, 9)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('la ficha trae el historial de cambios del proceso', async () => {
    const { repo, servicio } = armar();
    repo.ficha.mockResolvedValue({
      id: 9,
      codigo: '4364-13-LE26',
      proceso: { nombre: 'x', organismo_codigo: null, fecha_publicacion: null },
    });
    repo.cambiosDe.mockResolvedValue([{ id: 1, tipo: 'fecha_cierre' }]);
    await expect(servicio.ficha(1, 9)).resolves.toMatchObject({
      id: 9,
      cambios: [{ id: 1, tipo: 'fecha_cierre' }],
      historia_pendiente: 900,
    });
    expect(repo.cambiosDe).toHaveBeenCalledWith('4364-13-LE26');
  });

  it('«Me interesa» sin responsable: queda quien la marcó, con su perfil (decisión 21)', async () => {
    const { repo, fichas, servicio } = armar();
    await servicio.actualizar(1, 9, { estado: 'en_estudio' }, 'sesion-felipe');
    expect(fichas.perfilDe).toHaveBeenCalledWith(1, 'sesion-felipe');
    expect(repo.actualizar).toHaveBeenLastCalledWith(1, 9, {
      estado: 'en_estudio',
      responsable_id: 'perfil-felipe',
    });
  });

  it('«Me interesa» con responsable, o eligiéndolo, no lo cambia', async () => {
    const { repo, fichas, servicio } = armar();
    fichas.responsableDe.mockResolvedValue('perfil-camila');
    await servicio.actualizar(1, 9, { estado: 'en_estudio' }, 'sesion-felipe');
    expect(repo.actualizar).toHaveBeenLastCalledWith(1, 9, {
      estado: 'en_estudio',
    });
    await servicio.actualizar(
      1,
      9,
      { estado: 'en_estudio', responsable_id: null },
      'sesion-felipe',
    );
    expect(repo.actualizar).toHaveBeenLastCalledWith(1, 9, {
      estado: 'en_estudio',
      responsable_id: null,
    });
    // Descartar no asigna a nadie.
    fichas.responsableDe.mockResolvedValue(null);
    await servicio.actualizar(1, 9, { estado: 'descartada' }, 'sesion-felipe');
    expect(repo.actualizar).toHaveBeenLastCalledWith(1, 9, {
      estado: 'descartada',
    });
  });

  it('decisión 114: «Me interesa» trae los documentos y analiza por detrás, sin esperar; otro estado no', async () => {
    let soltar: () => void = () => undefined;
    const preparar = {
      preparar: jest.fn(
        () =>
          new Promise<void>((listo) => {
            soltar = listo;
          }),
      ),
    };
    const { servicio } = armar(undefined, undefined, undefined, preparar);
    await expect(
      servicio.actualizar(1, 9, { estado: 'en_estudio' }, 'sesion-felipe'),
    ).resolves.toMatchObject({ id: 9 });
    expect(preparar.preparar).toHaveBeenCalledWith(1, 'sesion-felipe', 9);
    soltar();
    await servicio.actualizar(1, 9, { estado: 'descartada' }, 'sesion-felipe');
    await servicio.actualizar(1, 9, { notas: 'llamar' }, 'sesion-felipe');
    expect(preparar.preparar).toHaveBeenCalledTimes(1);
  });

  it('decisión 104: marcada ganada a mano, su cotización vinculada queda aceptada y la respuesta lo dice', async () => {
    const aceptada = { numero: 679, vence: '2026-11-27', total: 1_136_500 };
    const ganada = { aceptar: jest.fn().mockResolvedValue(aceptada) };
    const { repo, servicio } = armar(ganada);
    repo.actualizar.mockResolvedValue({
      id: 5171,
      codigo: '1030177-85-COT26',
      estado: 'ganada',
      quotation_id: 'q-679',
    });
    await expect(
      servicio.actualizar(1, 5171, { estado: 'ganada' }),
    ).resolves.toMatchObject({ cotizacion_aceptada: aceptada });
    expect(ganada.aceptar).toHaveBeenCalledWith(1, 'q-679', '1030177-85-COT26');
    // Sin cotización vinculada, o con otro estado, no hay nada que aceptar.
    ganada.aceptar.mockClear();
    repo.actualizar.mockResolvedValue({
      id: 5171,
      codigo: '1030177-85-COT26',
      estado: 'ganada',
      quotation_id: null,
    });
    await expect(
      servicio.actualizar(1, 5171, { estado: 'ganada' }),
    ).resolves.toMatchObject({ cotizacion_aceptada: null });
    await servicio.actualizar(1, 5171, { estado: 'perdida' });
    expect(ganada.aceptar).not.toHaveBeenCalled();
  });

  it('el responsable tiene que ser de la empresa', async () => {
    const { repo, servicio } = armar();
    repo.esUsuarioDeLaEmpresa.mockResolvedValue(false);
    await expect(
      servicio.actualizar(1, 9, {
        responsable_id: 'b3c1e0f2-0000-4000-8000-000000000000',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.actualizar).not.toHaveBeenCalled();
  });

  it('las notas se guardan sin espacios de más; vacías quedan en nada', async () => {
    const { repo, servicio } = armar();
    await servicio.actualizar(1, 9, { notas: '  llamar el lunes  ' });
    expect(repo.actualizar).toHaveBeenLastCalledWith(1, 9, {
      notas: 'llamar el lunes',
    });
    await servicio.actualizar(1, 9, { notas: '   ' });
    expect(repo.actualizar).toHaveBeenLastCalledWith(1, 9, { notas: null });
  });

  it('sin nada que cambiar es 400, y si no era de la empresa es 404', async () => {
    const { repo, servicio } = armar();
    await expect(servicio.actualizar(1, 9, {})).rejects.toBeInstanceOf(
      BadRequestException,
    );
    repo.actualizar.mockResolvedValue(null);
    await expect(
      servicio.actualizar(1, 9, { estado: 'descartada' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('OportunidadesService — el porqué de un descarte (decisión 113)', () => {
  it('va al registro de decisiones con el mismo cambio de estado', async () => {
    const decisiones = { ponerMotivo: jest.fn().mockResolvedValue(null) };
    const { repo, servicio } = armar(undefined, undefined, decisiones);
    repo.actualizar.mockResolvedValue({ id: 9, estado: 'descartada' });
    await servicio.actualizar(1, 9, {
      estado: 'descartada',
      motivo: 'muy_lejos',
    });
    expect(repo.actualizar).toHaveBeenCalledWith(1, 9, {
      estado: 'descartada',
    });
    expect(decisiones.ponerMotivo).toHaveBeenCalledWith(
      1,
      9,
      'muy_lejos',
      undefined,
    );
  });

  it('sin motivo, o con otro estado, no se anota ningún porqué', async () => {
    const decisiones = { ponerMotivo: jest.fn() };
    const { servicio } = armar(undefined, undefined, decisiones);
    await servicio.actualizar(1, 9, { estado: 'descartada' });
    await servicio.actualizar(1, 9, { estado: 'seguida', motivo: 'otro' });
    expect(decisiones.ponerMotivo).not.toHaveBeenCalled();
  });
});

describe('OportunidadesService — la configuración', () => {
  it('trae lo de Configuración de empresa a la vista', async () => {
    const { repo, servicio } = armar();
    repo.configDe.mockResolvedValue({
      regiones: ['Ñuble'],
      comunas_cercanas: ['Quillón'],
      perfil: 'Complejo en Quillón',
      monto_minimo: 700_000,
    });
    repo.datosDeEmpresa.mockResolvedValue({
      high_value_threshold: 3_000_000,
      notifications: { replyTo: 'contacto@valledelsolquillon.cl' },
    });
    await expect(servicio.config(1)).resolves.toEqual({
      regiones: ['Ñuble'],
      comunas_cercanas: ['Quillón'],
      perfil: 'Complejo en Quillón',
      monto_minimo: 700_000,
      umbral_alto_valor: 3_000_000,
      correo_avisos: 'contacto@valledelsolquillon.cl',
    });
  });

  it('sin configuración todavía, viene vacía (no rompe)', async () => {
    const { servicio } = armar();
    await expect(servicio.config(52)).resolves.toEqual({
      regiones: [],
      comunas_cercanas: [],
      perfil: '',
      monto_minimo: null,
      umbral_alto_valor: null,
      correo_avisos: null,
    });
  });

  it('al guardar limpia las listas: sin vacías ni repetidas (sin mirar tildes)', async () => {
    const { repo, servicio } = armar();
    await servicio.guardarConfig(1, {
      regiones: [' Ñuble ', 'Biobío', 'biobio', ''],
      comunas_cercanas: ['Quillón', 'Quillon', '  San   Ignacio '],
      perfil: '   ',
    });
    expect(repo.guardarConfig).toHaveBeenCalledWith(1, {
      regiones: ['Ñuble', 'Biobío'],
      comunas_cercanas: ['Quillón', 'San Ignacio'],
      perfil: null,
    });
  });

  it('el monto mínimo se guarda en pesos, y 0 o null lo quitan (decisión 129)', async () => {
    const { repo, servicio } = armar();
    await servicio.guardarConfig(1, { monto_minimo: 700_000 });
    expect(repo.guardarConfig).toHaveBeenLastCalledWith(1, {
      monto_minimo: 700_000,
    });
    await servicio.guardarConfig(1, { monto_minimo: 0 });
    expect(repo.guardarConfig).toHaveBeenLastCalledWith(1, {
      monto_minimo: null,
    });
    await servicio.guardarConfig(1, { monto_minimo: null });
    expect(repo.guardarConfig).toHaveBeenLastCalledWith(1, {
      monto_minimo: null,
    });
  });

  it('guardar sin nada es 400', async () => {
    const { servicio } = armar();
    await expect(servicio.guardarConfig(1, {})).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});

describe('OportunidadesService — Se viene y competidores', () => {
  // Hace un año menos 20 días: debería volver a salir en 20 días.
  const haceCasiUnAnio = () => {
    const d = new Date();
    d.setUTCFullYear(d.getUTCFullYear() - 1);
    d.setUTCDate(d.getUTCDate() + 20);
    return d.toISOString();
  };
  const campo = () => ({
    codigo: '5040-25-LE25',
    nombre: 'Día de campo del dirigente social',
    organismo: 'I MUNICIPALIDAD DE QUILLON',
    organismo_codigo: '5040',
    unidad: null,
    comuna: 'Quillón',
    region: 'Región del Ñuble',
    fecha_publicacion: haceCasiUnAnio(),
    monto: 17_000_000,
    adjudicacion: {
      oferentes: 1,
      ganadores: [
        {
          nombre: 'PARQUE AVENTURAS ANTU S.A.',
          rut: '76154667-8',
          cantidad: 1,
          monto_unitario: 17_000_000,
        },
      ],
    },
  });

  it('Se viene: lo de las regiones de la empresa, marcando comuna cercana y alto valor', async () => {
    const { repo, seViene, servicio } = armar();
    repo.configDe.mockResolvedValue({
      regiones: ['Ñuble'],
      comunas_cercanas: ['Quillón'],
      perfil: null,
    });
    repo.datosDeEmpresa.mockResolvedValue({
      high_value_threshold: 3_000_000,
      notifications: null,
    });
    repo.procesosDeLaZona.mockResolvedValue([campo()]);

    const r = await servicio.calendario(1);

    expect(repo.procesosDeLaZona).toHaveBeenCalledWith(['Ñuble']);
    expect(seViene.conSemaforo).toHaveBeenCalledWith(
      1,
      expect.any(Array),
      [expect.objectContaining({ codigo: '5040-25-LE25' })],
      {
        comunasCercanas: ['Quillón'],
        umbralAltoValor: 3_000_000,
        perfil: null,
      },
    );
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({
      comuna_cercana: true,
      alto_valor: true,
      atrasada: false,
    });
  });

  it('sin configuración, nada (no rompe)', async () => {
    const { repo, servicio } = armar();
    await expect(servicio.calendario(52)).resolves.toEqual([]);
    expect(repo.procesosDeLaZona).toHaveBeenCalledWith([]);
  });

  // Decisión 106: «Se viene» y los competidores leen del mercado de
  // ChileCompra, y «Se viene» muestra solo las grandes.
  const chica = () => ({
    ...campo(),
    codigo: '5040-26-LE25',
    nombre: 'Coffee break para capacitación de funcionarios',
    monto: 900_000,
    adjudicacion: null,
  });

  it('«Se viene» lee del mercado y muestra solo las que superan el umbral de cotización grande de Mi empresa', async () => {
    const mercado = {
      procesosDeLaZona: jest.fn().mockResolvedValue([campo(), chica()]),
    };
    const { repo, servicio } = armar(undefined, mercado);
    repo.configDe.mockResolvedValue({
      regiones: ['Ñuble'],
      comunas_cercanas: [],
      perfil: null,
    });
    repo.datosDeEmpresa.mockResolvedValue({
      high_value_threshold: 3_000_000,
      notifications: null,
    });
    const r = await servicio.calendario(1);
    expect(mercado.procesosDeLaZona).toHaveBeenCalledWith(['Ñuble']);
    expect(repo.procesosDeLaZona).not.toHaveBeenCalled();
    expect(r.map((s) => s.ultima.codigo)).toEqual(['5040-25-LE25']);
  });

  it('lo que el mismo comprador ya publicó este año, aunque sea compra ágil, ya no se viene (decisión 110)', async () => {
    const mercado = {
      procesosDeLaZona: jest.fn().mockResolvedValue([campo()]),
      recientesDeLaZona: jest.fn().mockResolvedValue([
        {
          codigo: '5040-382-COT26',
          nombre:
            'Servicio de producción día de campo del dirigente social 2026',
          organismo: 'ILUSTRE MUNICIPALIDAD DE QUILLON',
          organismo_codigo: null,
          fecha_publicacion: new Date().toISOString(),
        },
      ]),
    };
    const { repo, servicio } = armar(undefined, mercado);
    repo.configDe.mockResolvedValue({
      regiones: ['Ñuble'],
      comunas_cercanas: [],
      perfil: null,
    });
    expect(await servicio.calendario(1)).toEqual([]);
    expect(mercado.recientesDeLaZona).toHaveBeenCalledWith(['Ñuble']);
  });

  it('sin umbral en Mi empresa, «Se viene» muestra todas', async () => {
    const mercado = {
      procesosDeLaZona: jest.fn().mockResolvedValue([campo(), chica()]),
    };
    const { repo, servicio } = armar(undefined, mercado);
    repo.configDe.mockResolvedValue({
      regiones: ['Ñuble'],
      comunas_cercanas: [],
      perfil: null,
    });
    const r = await servicio.calendario(1);
    expect(r).toHaveLength(2);
  });

  it('si el mercado todavía no tiene nada de la zona, se usa la historia del radar', async () => {
    const mercado = { procesosDeLaZona: jest.fn().mockResolvedValue([]) };
    const { repo, servicio } = armar(undefined, mercado);
    repo.configDe.mockResolvedValue({
      regiones: ['Ñuble'],
      comunas_cercanas: [],
      perfil: null,
    });
    repo.procesosDeLaZona.mockResolvedValue([campo()]);
    const ranking = await servicio.competidores(1);
    expect(mercado.procesosDeLaZona).toHaveBeenCalledWith(['Ñuble']);
    expect(repo.procesosDeLaZona).toHaveBeenCalledWith(['Ñuble']);
    expect(ranking.map((c) => c.rut)).toEqual(['76154667-8']);
  });

  it('competidores y la ficha de uno; un RUT raro es 400 y uno sin triunfos 404', async () => {
    const { repo, servicio } = armar();
    repo.configDe.mockResolvedValue({
      regiones: ['Ñuble'],
      comunas_cercanas: [],
      perfil: null,
    });
    repo.procesosDeLaZona.mockResolvedValue([campo()]);

    const ranking = await servicio.competidores(1);
    expect(ranking.map((c) => c.rut)).toEqual(['76154667-8']);

    const ficha = await servicio.competidor(1, '76.154.667-8');
    expect(ficha.triunfos).toBe(1);

    await expect(servicio.competidor(1, 'hola')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(servicio.competidor(1, '11.111.111-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe('OportunidadesService — «Bases leídas solas» (decisiones 131 y 132)', () => {
  // Jueves 12-11-2026, 10:00 en Chile (verano, UTC-3).
  const AHORA = new Date('2026-11-12T13:00:00Z');

  it('cuenta hoy y los últimos 7 días en hora de Chile: las leídas, y el costo de todas', async () => {
    const { fichas, servicio } = armar();
    fichas.lecturasSolasDesde.mockResolvedValue([
      // Hoy, una lectura corta.
      { estado: 'listo', costo_usd: 0.0042, creado_en: '2026-11-12T12:00:00Z' },
      // Hoy, 01:11 en Chile: un análisis de Opus de la 129.
      { estado: 'listo', costo_usd: 0.31, creado_en: '2026-11-12T04:11:47Z' },
      // Hoy: una que falló también costó.
      { estado: 'error', costo_usd: 0.05, creado_en: '2026-11-12T05:00:00Z' },
      // Ayer, 23:30 en Chile: ya no es hoy.
      { estado: 'listo', costo_usd: 0.4, creado_en: '2026-11-12T02:30:00Z' },
      // Hace 5 días, sin costo anotado.
      { estado: 'listo', costo_usd: null, creado_en: '2026-11-07T15:00:00Z' },
    ]);
    await expect(servicio.lecturaSola(1, AHORA)).resolves.toEqual({
      hoy: { bases: 2, usd: 0.36 },
      semana: { bases: 4, usd: 0.76 },
    });
    // Desde la medianoche de Chile de hace 6 días: el viernes 06-11.
    expect(fichas.lecturasSolasDesde).toHaveBeenCalledWith(
      1,
      '2026-11-06T03:00:00.000Z',
    );
  });

  it('sin lecturas solas, todo en cero', async () => {
    const { servicio } = armar();
    await expect(servicio.lecturaSola(1, AHORA)).resolves.toEqual({
      hoy: { bases: 0, usd: 0 },
      semana: { bases: 0, usd: 0 },
    });
  });
});
