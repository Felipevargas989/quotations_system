import type { PinoLogger } from 'nestjs-pino';
import { mockPinoLogger } from 'src/testing/mocks';
import { CompetenciaCronService } from '../competencia/competencia-cron.service';
import type { CompetenciaRepository } from '../competencia/competencia.repository';
import {
  resultadoDeCompraAgil,
  resultadoParaLaEmpresa,
  resultadoPublicoDeCompraAgil,
  resultadoPublicoDeLicitacion,
} from '../competencia/resultado-compra-agil';
import type {
  PorResolver,
  ResultadosRepository,
} from '../competencia/resultados.repository';
import { ResultadosDePostuladasService } from '../competencia/resultados.service';
import {
  type MercadoPublicoClient,
  MercadoPublicoError,
} from '../mercado-publico/mercado-publico.client';
import type { OferenteRepository } from '../oferente/oferente.repository';
import type { OportunidadesRepository } from '../oportunidades.repository';

// EL RESULTADO DE LAS COMPRAS ÁGILES POSTULADAS (decisión 92 del doc 17,
// 27-10). Felipe perdió la del catamarán (1346350-37-COT26) y Eventia no le
// avisó. Cuando el comprador elige, el detalle oficial trae todas las
// ofertas; se comparan como manda la ley en una compra ágil (decisión 93):
// por precio.

type Cotizacion = Record<string, unknown>;

const BPM: Cotizacion = {
  id_oc: 55732521,
  estado: 2,
  valor_neto: 5714286,
  monto_total: 6800000,
  razon_social: 'BPM EVENTOS SPA',
  rut_proveedor: '76.430.926-k',
  nombre_impuesto: 'IVA',
  proveedor_seleccionado: 1,
  justificacion_inadmisibilidad: null,
};

const VDS: Cotizacion = {
  id_oc: null,
  estado: 2,
  valor_neto: 5957983,
  monto_total: 7090000,
  razon_social: 'VALLE DEL SOL QUILLON SPA',
  rut_proveedor: '77.701.305-K',
  nombre_impuesto: 'IVA',
  proveedor_seleccionado: 0,
  justificacion_inadmisibilidad: null,
};

/** El detalle del catamarán con «Proveedor seleccionado», como llegó el
 *  27-10 (recortado): `id_orden_compra` es un número interno. */
const detalleCon = (...cotizaciones: Cotizacion[]) => ({
  estado: {
    glosa: 'Proveedor seleccionado',
    codigo: 'proveedor_seleccionado',
    id_estado: 4,
  },
  id_orden_compra: 55732521,
  proveedores_cotizando: cotizaciones,
});

const CATAMARAN = detalleCon(BPM, VDS);

describe('el resultado de una compra ágil (decisión 92)', () => {
  it('perdida: quién ganó, por cuánto y en qué lugar quedó la empresa por precio', () => {
    expect(resultadoDeCompraAgil(CATAMARAN, '77.701.305-K')).toEqual({
      tipo: 'compra_agil',
      estado: 'perdida',
      proveedor: 'BPM EVENTOS SPA',
      rut_proveedor: '76.430.926-k',
      monto: 6800000,
      mas_elegidos: 0,
      mi_monto: 7090000,
      lugar: 2,
      ofertas: 2,
      era_la_mas_barata: false,
      inadmisible: null,
    });
  });

  it('ganada si eligieron a la empresa, aunque el RUT venga escrito distinto', () => {
    expect(
      resultadoDeCompraAgil(
        detalleCon(
          { ...BPM, proveedor_seleccionado: 0 },
          { ...VDS, proveedor_seleccionado: 1 },
        ),
        '77701305-k',
      ),
    ).toMatchObject({
      estado: 'ganada',
      proveedor: 'VALLE DEL SOL QUILLON SPA',
      monto: 7090000,
      lugar: 2,
      era_la_mas_barata: false,
    });
  });

  it('si la empresa tenía el menor precio y eligieron a otro, queda marcado', () => {
    expect(
      resultadoDeCompraAgil(
        detalleCon(BPM, { ...VDS, monto_total: 6500000 }),
        '77.701.305-K',
      ),
    ).toMatchObject({ estado: 'perdida', lugar: 1, era_la_mas_barata: true });
  });

  it('una oferta inadmisible no se compara: la de la empresa dice por qué', () => {
    expect(
      resultadoDeCompraAgil(
        detalleCon(BPM, {
          ...VDS,
          monto_total: 6500000,
          justificacion_inadmisibilidad: 'No adjunta la cotización formal',
        }),
        '77.701.305-K',
      ),
    ).toMatchObject({
      estado: 'perdida',
      mi_monto: 6500000,
      lugar: null,
      ofertas: 1,
      era_la_mas_barata: false,
      inadmisible: 'No adjunta la cotización formal',
    });
  });

  it('mientras no eligen, o sin el RUT de la empresa, no hay resultado', () => {
    expect(
      resultadoDeCompraAgil(
        {
          estado: { glosa: 'Cerrada', id_estado: 3 },
          id_orden_compra: null,
          proveedores_cotizando: [],
        },
        '77.701.305-K',
      ),
    ).toBeNull();
    expect(
      resultadoDeCompraAgil(
        detalleCon({ ...BPM, proveedor_seleccionado: 0 }, VDS),
        '77.701.305-K',
      ),
    ).toBeNull();
    expect(resultadoDeCompraAgil(CATAMARAN, null)).toBeNull();
    expect(resultadoDeCompraAgil(null, '77.701.305-K')).toBeNull();
  });

  it('lo público es igual para todos; cada empresa ve el suyo con su RUT', () => {
    const publico = resultadoPublicoDeCompraAgil(CATAMARAN);
    expect(publico).toEqual({
      tipo: 'compra_agil',
      elegidos: [
        { rut: '76.430.926-k', proveedor: 'BPM EVENTOS SPA', monto: 6800000 },
      ],
      ofertas: [
        {
          rut: '76.430.926-k',
          proveedor: 'BPM EVENTOS SPA',
          monto: 6800000,
          inadmisible: null,
        },
        {
          rut: '77.701.305-K',
          proveedor: 'VALLE DEL SOL QUILLON SPA',
          monto: 7090000,
          inadmisible: null,
        },
      ],
    });
    // BPM, si usara Eventia, la vería ganada; una empresa que no cotizó,
    // perdida y sin su monto.
    expect(resultadoParaLaEmpresa(publico, '76430926-K')).toMatchObject({
      estado: 'ganada',
      mi_monto: 6800000,
      lugar: 1,
    });
    expect(resultadoParaLaEmpresa(publico, '11.111.111-1')).toMatchObject({
      estado: 'perdida',
      mi_monto: null,
      lugar: null,
    });
    // Lo guardado sin a quién eligieron no da resultado.
    expect(
      resultadoParaLaEmpresa(
        { tipo: 'compra_agil', elegidos: [], ofertas: [] },
        '77.701.305-K',
      ),
    ).toBeNull();
  });
});

/** Una fila por resolver de compra ágil. */
const compraAgil = (
  x: Pick<PorResolver, 'id' | 'codigo' | 'estado' | 'anotada'>,
): PorResolver => ({
  ...x,
  tipo: 'compra_agil',
  proceso: { estado: null, adjudicacion: null },
});

/** La adjudicación del Día del Profesor, como la guarda el radar
 *  (`mapeo.ts`): una línea, a Sol de Quillón (ficticia: aún sin adjudicar
 *  el 27-10). */
const ADJUDICADA = {
  estado: 'Adjudicada',
  adjudicacion: {
    tipo: 1,
    numero: 'D.A. 3.500',
    oferentes: 2,
    url_acta: null,
    ganadores: [
      {
        producto: 'Producción de eventos',
        rut: '77.067.895-1',
        nombre: 'Sol de Quillón',
        cantidad: 1,
        monto_unitario: 13352941,
      },
    ],
  },
};

const licitacion = (
  x: Pick<PorResolver, 'id' | 'codigo' | 'estado' | 'anotada'>,
  proceso: PorResolver['proceso'] = ADJUDICADA,
): PorResolver => ({ ...x, tipo: 'licitacion', proceso });

describe('el resultado de una licitación (decisión 92)', () => {
  it('adjudicada a otro: perdida, con a quién y por cuánto, sin lugar por precio', () => {
    const publico = resultadoPublicoDeLicitacion(ADJUDICADA);
    expect(publico).toEqual({
      tipo: 'licitacion',
      elegidos: [
        { rut: '77067895-1', proveedor: 'Sol de Quillón', monto: 13352941 },
      ],
      ofertas: [],
    });
    expect(resultadoParaLaEmpresa(publico, '77.701.305-K')).toMatchObject({
      tipo: 'licitacion',
      estado: 'perdida',
      proveedor: 'Sol de Quillón',
      monto: 13352941,
      mas_elegidos: 0,
      lugar: null,
      era_la_mas_barata: false,
    });
  });

  it('adjudicada a la empresa, aunque sea por líneas con otro: ganada, con lo suyo', () => {
    const publico = resultadoPublicoDeLicitacion({
      estado: 'Adjudicada',
      adjudicacion: {
        ganadores: [
          {
            rut: '77.067.895-1',
            nombre: 'Sol de Quillón',
            cantidad: 1,
            monto_unitario: 9_000_000,
          },
          {
            rut: '77.701.305-K',
            nombre: 'Centro de Eventos Valle del Sol',
            cantidad: 2,
            monto_unitario: 2_000_000,
          },
        ],
      },
    });
    expect(resultadoParaLaEmpresa(publico, '77701305-k')).toMatchObject({
      estado: 'ganada',
      proveedor: 'Centro de Eventos Valle del Sol',
      monto: 4_000_000,
      mi_monto: 4_000_000,
      mas_elegidos: 1,
    });
  });

  it('desierta o revocada: perdida, sin adjudicar y con el motivo (decisión 124)', () => {
    // La 1532886-5-LE26 del Día del Funcionario: desierta, siguió
    // «postulada» y Felipe la marcó a mano el 10-11.
    const desierta = resultadoPublicoDeLicitacion({
      ...ADJUDICADA,
      estado: 'Desierta (o art. 3 ó 9 Ley 19.886)',
    });
    expect(desierta).toEqual({
      tipo: 'licitacion',
      elegidos: [],
      ofertas: [],
      sin_adjudicar: 'desierta',
    });
    expect(resultadoParaLaEmpresa(desierta, '77.701.305-K')).toEqual({
      tipo: 'licitacion',
      estado: 'perdida',
      proveedor: null,
      rut_proveedor: null,
      monto: null,
      mas_elegidos: 0,
      mi_monto: null,
      lugar: null,
      ofertas: 0,
      era_la_mas_barata: false,
      inadmisible: null,
      sin_adjudicar: 'desierta',
    });
    expect(
      resultadoPublicoDeLicitacion({ estado: 'Revocada', adjudicacion: null })
        ?.sin_adjudicar,
    ).toBe('revocada');
    // Una suspendida puede volver: no hay resultado.
    expect(
      resultadoPublicoDeLicitacion({
        estado: 'Suspendida',
        adjudicacion: null,
      }),
    ).toBeNull();
    // Sin el RUT de la empresa, tampoco.
    expect(resultadoParaLaEmpresa(desierta, null)).toBeNull();
  });

  it('sin ganadores con RUT o todavía sin adjudicar: no hay resultado', () => {
    expect(
      resultadoPublicoDeLicitacion({
        estado: 'Adjudicada',
        adjudicacion: { ganadores: [] },
      }),
    ).toBeNull();
    expect(
      resultadoPublicoDeLicitacion({ estado: 'Cerrada', adjudicacion: null }),
    ).toBeNull();
  });
});

function armar(ganada?: { aceptar: jest.Mock }) {
  const resultados = {
    porResolver: jest.fn().mockResolvedValue([
      compraAgil({
        id: 3219,
        codigo: '1346350-37-COT26',
        estado: 'postulada',
        anotada: false,
      }),
    ]),
    marcarResultado: jest.fn().mockResolvedValue(true),
    registrarResultado: jest.fn().mockResolvedValue(undefined),
  };
  const competencia = {
    guardarCotizantes: jest.fn().mockResolvedValue(undefined),
  };
  const oferente = {
    oferente: jest.fn().mockResolvedValue({ rut: '77.701.305-K' }),
  };
  const mp = {
    detalleCompraAgil: jest.fn().mockResolvedValue(CATAMARAN),
  };
  const servicio = new ResultadosDePostuladasService(
    resultados as unknown as ResultadosRepository,
    competencia as unknown as CompetenciaRepository,
    oferente as unknown as OferenteRepository,
    mp as unknown as MercadoPublicoClient,
    mockPinoLogger() as unknown as PinoLogger,
    ganada as never,
  );
  return { resultados, competencia, oferente, mp, servicio };
}

const enUnRato = () => Date.now() + 60_000;

describe('ResultadosDePostuladasService — revisar', () => {
  it('eligieron a otro: perdida, con quién ganó, por cuánto y tu lugar, una sola vez', async () => {
    const { resultados, competencia, servicio } = armar();

    await expect(servicio.revisar(1, enUnRato())).resolves.toBe(1);

    expect(competencia.guardarCotizantes).toHaveBeenCalledWith(
      '1346350-37-COT26',
      expect.objectContaining({ id_orden_compra: 55732521 }),
      // Decisión 150: el estado de hoy queda en el proceso.
      expect.objectContaining({ estado: 'Proveedor seleccionado' }),
    );
    expect(resultados.marcarResultado).toHaveBeenCalledWith(1, 3219, 'perdida');
    // Lo que se anota es lo público, igual para cualquier empresa.
    expect(resultados.registrarResultado).toHaveBeenCalledTimes(1);
    expect(resultados.registrarResultado).toHaveBeenCalledWith(
      '1346350-37-COT26',
      resultadoPublicoDeCompraAgil(CATAMARAN),
    );
  });

  it('eligieron a la empresa: ganada', async () => {
    const { resultados, mp, servicio } = armar();
    mp.detalleCompraAgil.mockResolvedValue(
      detalleCon(
        { ...BPM, proveedor_seleccionado: 0 },
        { ...VDS, proveedor_seleccionado: 1 },
      ),
    );
    await servicio.revisar(1, enUnRato());
    expect(resultados.marcarResultado).toHaveBeenCalledWith(1, 3219, 'ganada');
  });

  it('decisión 104: al salir ganada, su cotización vinculada queda aceptada; una perdida, no', async () => {
    const ganada = { aceptar: jest.fn().mockResolvedValue({ numero: 679 }) };
    const { resultados, mp, servicio } = armar(ganada);
    resultados.porResolver.mockResolvedValue([
      {
        ...compraAgil({
          id: 3219,
          codigo: '1346350-37-COT26',
          estado: 'postulada',
          anotada: false,
        }),
        quotation_id: 'q-679',
      },
    ]);
    // Perdida: la cotización no se toca.
    await servicio.revisar(1, enUnRato());
    expect(ganada.aceptar).not.toHaveBeenCalled();
    mp.detalleCompraAgil.mockResolvedValue(
      detalleCon(
        { ...BPM, proveedor_seleccionado: 0 },
        { ...VDS, proveedor_seleccionado: 1 },
      ),
    );
    await servicio.revisar(1, enUnRato());
    expect(ganada.aceptar).toHaveBeenCalledWith(1, 'q-679', '1346350-37-COT26');
  });

  it('cerrada y sin elegir todavía: se guarda lo leído y se espera a la próxima pasada', async () => {
    const { resultados, competencia, mp, servicio } = armar();
    mp.detalleCompraAgil.mockResolvedValue({
      estado: { glosa: 'Cerrada' },
      id_orden_compra: null,
      proveedores_cotizando: [],
    });
    await expect(servicio.revisar(1, enUnRato())).resolves.toBe(0);
    expect(competencia.guardarCotizantes).toHaveBeenCalled();
    expect(resultados.marcarResultado).not.toHaveBeenCalled();
  });

  it('la que la empresa marcó a mano no cambia, pero se anota a quién eligieron', async () => {
    const { resultados, servicio } = armar();
    resultados.porResolver.mockResolvedValue([
      compraAgil({
        id: 3219,
        codigo: '1346350-37-COT26',
        estado: 'perdida',
        anotada: false,
      }),
    ]);
    await expect(servicio.revisar(1, enUnRato())).resolves.toBe(1);
    expect(resultados.marcarResultado).not.toHaveBeenCalled();
    expect(resultados.registrarResultado).toHaveBeenCalledTimes(1);
  });

  it('ya anotada por otra empresa: no se anota otra vez, pero se marca la de esta', async () => {
    const { resultados, servicio } = armar();
    resultados.porResolver.mockResolvedValue([
      compraAgil({
        id: 3219,
        codigo: '1346350-37-COT26',
        estado: 'postulada',
        anotada: true,
      }),
    ]);
    await expect(servicio.revisar(1, enUnRato())).resolves.toBe(1);
    expect(resultados.registrarResultado).not.toHaveBeenCalled();
    expect(resultados.marcarResultado).toHaveBeenCalledWith(1, 3219, 'perdida');
  });

  it('una licitación postulada ya adjudicada se marca sola, sin preguntarle a Mercado Público', async () => {
    const { resultados, mp, servicio } = armar();
    resultados.porResolver.mockResolvedValue([
      licitacion({
        id: 84,
        codigo: '4364-13-LE26',
        estado: 'postulada',
        anotada: false,
      }),
    ]);
    await expect(servicio.revisar(1, enUnRato())).resolves.toBe(1);
    expect(mp.detalleCompraAgil).not.toHaveBeenCalled();
    expect(resultados.registrarResultado).toHaveBeenCalledWith(
      '4364-13-LE26',
      resultadoPublicoDeLicitacion(ADJUDICADA),
    );
    expect(resultados.marcarResultado).toHaveBeenCalledWith(1, 84, 'perdida');
  });

  it('una licitación desierta se anota y queda perdida, sin adjudicar (decisión 124)', async () => {
    const { resultados, servicio } = armar();
    resultados.porResolver.mockResolvedValue([
      licitacion(
        {
          id: 40,
          codigo: '1532886-5-LE26',
          estado: 'postulada',
          anotada: false,
        },
        {
          estado: 'Desierta (o art. 3 ó 9 Ley 19.886)',
          adjudicacion: { ganadores: [] },
        },
      ),
    ]);
    await expect(servicio.revisar(1, enUnRato())).resolves.toBe(1);
    expect(resultados.registrarResultado).toHaveBeenCalledWith(
      '1532886-5-LE26',
      {
        tipo: 'licitacion',
        elegidos: [],
        ofertas: [],
        sin_adjudicar: 'desierta',
      },
    );
    expect(resultados.marcarResultado).toHaveBeenCalledWith(1, 40, 'perdida');
  });

  it('una compra ágil desierta queda perdida, con por qué dejaron fuera la oferta (decisión 124)', async () => {
    // Como la 3904-996-COT26 de Bulnes: desierta y las dos ofertas
    // inadmisibles por «se cambiará la descripción».
    const { resultados, mp, servicio } = armar();
    mp.detalleCompraAgil.mockResolvedValue({
      estado: { glosa: 'Desierta', codigo: 'desierta', id_estado: 6 },
      id_orden_compra: null,
      proveedores_cotizando: [
        {
          ...VDS,
          monto_total: 570000,
          justificacion_inadmisibilidad: 'SE CAMBIARÁ LA DESCRIPCION',
        },
        {
          ...BPM,
          proveedor_seleccionado: 0,
          monto_total: 575999,
          justificacion_inadmisibilidad: 'SE CAMBIARA LA ESPECIFICACIÓN.',
        },
      ],
    });
    await expect(servicio.revisar(1, enUnRato())).resolves.toBe(1);
    expect(resultados.marcarResultado).toHaveBeenCalledWith(1, 3219, 'perdida');
    const [, publico] = resultados.registrarResultado.mock.calls[0];
    expect(publico).toMatchObject({ sin_adjudicar: 'desierta', elegidos: [] });
    expect(resultadoParaLaEmpresa(publico, '77.701.305-K')).toMatchObject({
      estado: 'perdida',
      sin_adjudicar: 'desierta',
      mi_monto: 570000,
      inadmisible: 'SE CAMBIARÁ LA DESCRIPCION',
      proveedor: null,
    });
  });

  it('sin postuladas no pregunta nada; sin cupo de Mercado Público, para', async () => {
    const vacio = armar();
    vacio.resultados.porResolver.mockResolvedValue([]);
    await expect(vacio.servicio.revisar(1, enUnRato())).resolves.toBe(0);
    expect(vacio.mp.detalleCompraAgil).not.toHaveBeenCalled();

    const { resultados, mp, servicio } = armar();
    resultados.porResolver.mockResolvedValue([
      compraAgil({
        id: 1,
        codigo: 'A-1-COT26',
        estado: 'postulada',
        anotada: false,
      }),
      compraAgil({
        id: 2,
        codigo: 'A-2-COT26',
        estado: 'postulada',
        anotada: false,
      }),
    ]);
    mp.detalleCompraAgil.mockRejectedValue(
      new MercadoPublicoError('sin cupo', 429),
    );
    await expect(servicio.revisar(1, enUnRato())).resolves.toBe(0);
    expect(mp.detalleCompraAgil).toHaveBeenCalledTimes(1);
  });
});

describe('el reloj de los resultados (decisión 92)', () => {
  it('revisa cada empresa con el módulo; sin el servicio, no hace nada', async () => {
    const oportunidades = {
      empresasConModulo: jest.fn().mockResolvedValue([{ id: 1 }, { id: 7 }]),
    };
    const resultados = {
      revisar: jest
        .fn<Promise<number>, [number, number]>()
        .mockResolvedValue(0),
    };
    const reloj = new CompetenciaCronService(
      oportunidades as unknown as OportunidadesRepository,
      {} as never,
      {} as never,
      {} as never,
      mockPinoLogger() as unknown as PinoLogger,
      resultados as unknown as ResultadosDePostuladasService,
    );
    await reloj.resultadosDeLasPostuladas();
    expect(resultados.revisar.mock.calls.map((c) => c[0])).toEqual([1, 7]);

    const sinServicio = new CompetenciaCronService(
      oportunidades as unknown as OportunidadesRepository,
      {} as never,
      {} as never,
      {} as never,
      mockPinoLogger() as unknown as PinoLogger,
    );
    await expect(
      sinServicio.resultadosDeLasPostuladas(),
    ).resolves.toBeUndefined();
  });
});
