import type { PinoLogger } from 'nestjs-pino';
import { mockPinoLogger } from 'src/testing/mocks';
import type { AdjuntosRepository } from '../adjuntos/adjuntos.repository';
import {
  encabezadoDeLaOferta,
  mismoOferente,
} from '../comparacion/comparacion';
import {
  NO_ENTREGO_LA_LISTA,
  NO_LO_ENTREGO,
  OfertasDeLaCompetenciaService,
} from '../competencia/ofertas-de-la-competencia.service';
import {
  INTENTOS,
  type Pedir,
  archivosDelAnexo,
  conReintentos,
} from '../competencia/ofertas-publicas';
import type { ResultadosRepository } from '../competencia/resultados.repository';
import type { OferenteRepository } from '../oferente/oferente.repository';
import {
  type Fin,
  type Pedido,
  VUELTA,
  armar,
  contextoDe,
} from './comparacion-servicio-de-prueba';
import {
  CABECERA,
  FICHA,
  fila,
  paginaDelAnexo,
} from './ofertas-publicas-de-prueba';

// LO QUE MERCADO PÚBLICO NO ENTREGA (decisión 163 del doc 17, 06-12).
// Felipe, en «Comparación de ofertas» de la 3567-50-LE26: "¿por qué no me
// trae la oferta que presentaron los demás? Porque no hay nada". Mercado
// Público respondió 403 a ratos (un servidor de su granja), Eventia no
// reintentaba y comparó con 3 de los 10 archivos de la competencia sin
// avisarle a la IA: dijo que Basilic no presentó un anexo que sí presentó, y
// Hacienda del Sol ni apareció. Ahora cada pedido se repite hasta 4 veces,
// lo que igual no llega va como «sin traer», y cada oferente del cuadro
// entra a la comparación con su total.

const sinEsperar = () => Promise.resolve();

/** Responde en orden lo de la lista; el último se repite. */
const responde = (...estados: Array<number | Error>) => {
  let n = 0;
  return jest.fn<ReturnType<Pedir>, Parameters<Pedir>>(() => {
    const e = estados[Math.min(n++, estados.length - 1)];
    return e instanceof Error
      ? Promise.reject(e)
      : Promise.resolve(new Response('ok', { status: e }));
  });
};

describe('reintentar (decisión 163)', () => {
  it('repite el 403 hasta que sale bien, esperando 1 y 2 segundos', async () => {
    const pedir = responde(403, 403, 200);
    const esperas: number[] = [];
    const r = await conReintentos(pedir, (ms) => {
      esperas.push(ms);
      return Promise.resolve();
    })('https://www.mercadopublico.cl/ficha');
    expect(r.status).toBe(200);
    expect(pedir).toHaveBeenCalledTimes(3);
    expect(esperas).toEqual([1000, 2000]);
  });

  it('a la cuarta se rinde y entrega el 403; el 429 y el 5xx también se repiten; un 404, no', async () => {
    const siempre = responde(403);
    await expect(
      conReintentos(siempre, sinEsperar)('u'),
    ).resolves.toHaveProperty('status', 403);
    expect(siempre).toHaveBeenCalledTimes(INTENTOS);

    const caido = responde(503, 429, 200);
    await expect(conReintentos(caido, sinEsperar)('u')).resolves.toHaveProperty(
      'status',
      200,
    );
    expect(caido).toHaveBeenCalledTimes(3);

    const noEsta = responde(404);
    await expect(
      conReintentos(noEsta, sinEsperar)('u'),
    ).resolves.toHaveProperty('status', 404);
    expect(noEsta).toHaveBeenCalledTimes(1);
  });

  it('lo que se corta en el camino se repite, con el mismo cuerpo; lo que no responde en 60 segundos, no', async () => {
    const cortado = responde(new TypeError('fetch failed'), 200);
    const cuerpo = new URLSearchParams({ a: '1' });
    await expect(
      conReintentos(cortado, sinEsperar)('u', { method: 'POST', body: cuerpo }),
    ).resolves.toHaveProperty('status', 200);
    expect(cortado.mock.calls.map(([, init]) => init?.body)).toEqual([
      cuerpo,
      cuerpo,
    ]);

    const lento = new Error('The operation was aborted due to timeout');
    lento.name = 'TimeoutError';
    const sinRespuesta = responde(lento, 200);
    await expect(conReintentos(sinRespuesta, sinEsperar)('u')).rejects.toBe(
      lento,
    );
    expect(sinRespuesta).toHaveBeenCalledTimes(1);
  });

  it('el archivo que no llega se avisa y se sigue con el próximo', async () => {
    const pagina = paginaDelAnexo(
      [
        ['02', 'ANEXO TECNICO.pdf', '10'],
        ['03', 'ANEXO TECNICO DETALLADO.pdf', '10'],
      ],
      [],
    );
    const pedir: Pedir = (_url, init) => {
      if (init?.method !== 'POST') return Promise.resolve(new Response(pagina));
      const cuerpo = init.body as URLSearchParams;
      return Promise.resolve(
        cuerpo.has('DWNL$grdId$ctl02$search.x')
          ? new Response('', { status: 403 })
          : new Response(Buffer.from('%PDF'), {
              headers: {
                'content-disposition':
                  'attachment; filename=ANEXO_TECNICO_DETALLADO.pdf',
              },
            }),
      );
    };
    const llegaron: string[] = [];
    const noLlegaron: string[] = [];
    for await (const a of archivosDelAnexo(
      'https://www.mercadopublico.cl/BID/Modules/POPUPS/ViewBidAttachment.aspx?enc=Technical03%2bE50%3d%3d',
      () => true,
      pedir,
      () => true,
      (a) => noLlegaron.push(a.nombre),
    )) {
      llegaron.push(a.nombre);
    }
    expect(llegaron).toEqual(['ANEXO TECNICO DETALLADO.pdf']);
    expect(noLlegaron).toEqual(['ANEXO TECNICO.pdf']);
  });
});

/** La 3567-50-LE26 como se vio el 06-12: Valle del Sol, Basilic (3
 *  administrativos y 2 técnicos) y Hacienda del Sol. */
const RESUMEN_3567 = `<table id="grdSupplies">
${fila('02', '77.701.305-K', 'Centro de Eventos Valle del Sol', '$ 13.319.328', ['Administrative', 'Technical'])}
${fila('03', '76.277.259-0', 'Basilic Banquetería', '$ 13.000.000', ['Administrative', 'Technical'])}
${fila('04', '78.264.731-8', 'Hacienda del Sol', '$ 13.445.378', ['Administrative'])}
</table>`;

/** Mercado Público con sus 403: la ficha falla una vez; de Basilic, un
 *  archivo y la lista técnica fallan siempre; la lista de Hacienda del Sol
 *  falla dos veces y después sale. */
function mercadoPublicoCon403() {
  const veces = new Map<string, number>();
  const una = (clave: string) => {
    const n = (veces.get(clave) ?? 0) + 1;
    veces.set(clave, n);
    return n;
  };
  const prohibido = () => new Response('IIS 403.18', { status: 403 });
  const archivo = (nombre: string) =>
    new Response(Buffer.from(`%PDF-${nombre}`), {
      headers: { 'content-disposition': `attachment; filename=${nombre}` },
    });
  const fake: Pedir = (url, init) => {
    const cuerpo =
      init?.body instanceof URLSearchParams ? init.body : new URLSearchParams();
    const r = (): Response => {
      if (url.includes('DetailsAcquisition')) {
        return una('ficha') === 1 ? prohibido() : new Response(FICHA);
      }
      if (url.includes('OpeningHeader')) return new Response(CABECERA);
      if (url.includes('SupplySummary')) return new Response(RESUMEN_3567);
      if (url.includes('enc=Technical03')) return prohibido();
      if (url.includes('enc=Administrative03')) {
        if (init?.method !== 'POST') {
          return new Response(
            paginaDelAnexo(
              [
                ['02', 'Declaracion jurada.pdf', '10'],
                ['03', 'Programa de integridad.pdf', '10'],
              ],
              [],
            ),
          );
        }
        return cuerpo.has('DWNL$grdId$ctl02$search.x')
          ? archivo('Declaracion_jurada.pdf')
          : prohibido();
      }
      if (url.includes('enc=Administrative04')) {
        if (init?.method === 'POST') return archivo('Patente.pdf');
        return una('hacienda') <= 2
          ? prohibido()
          : new Response(paginaDelAnexo([['02', 'Patente.pdf', '10']], []));
      }
      return new Response('', { status: 404 });
    };
    return Promise.resolve(r());
  };
  return conReintentos(fake, sinEsperar);
}

describe('la vuelta con Mercado Público a ratos (decisión 163)', () => {
  it('reintenta, trae lo que se pudo y anota lo que no llegó y el total de cada oferente', async () => {
    const adjuntos = {
      listar: jest.fn().mockResolvedValue([]),
      subirArchivo: jest.fn().mockResolvedValue(undefined),
      guardar: jest.fn().mockResolvedValue({ id: 1 }),
      borrarArchivo: jest.fn().mockResolvedValue(true),
    };
    const servicio = new OfertasDeLaCompetenciaService(
      {
        procesoDe: jest.fn().mockResolvedValue({
          id: 21157,
          codigo: '3567-50-LE26',
          tipo: 'licitacion',
        }),
      } as unknown as ResultadosRepository,
      adjuntos as unknown as AdjuntosRepository,
      {
        oferente: jest.fn().mockResolvedValue({ rut: '77701305-k' }),
      } as unknown as OferenteRepository,
      mockPinoLogger() as unknown as PinoLogger,
    );

    const vuelta = await servicio.traerAhora(1, 21157, mercadoPublicoCon403());

    expect(vuelta?.error).toBeNull();
    expect(vuelta?.resultado).toEqual({
      publicadas: true,
      oferentes: 2,
      traidos: 2,
      yaEstaban: 0,
      noSeTraen: 0,
      sinTraer: [
        {
          oferente: 'Basilic Banquetería',
          nombre: 'Programa de integridad.pdf',
          motivo: NO_LO_ENTREGO,
        },
        {
          oferente: 'Basilic Banquetería',
          nombre: 'Anexos técnicos',
          motivo: NO_ENTREGO_LA_LISTA,
        },
      ],
      incompleto: true,
      delCuadro: [
        { oferente: 'Basilic Banquetería', total: 13_000_000 },
        { oferente: 'Hacienda del Sol', total: 13_445_378 },
      ],
    });
    expect(
      adjuntos.guardar.mock.calls.map(
        ([f]: [{ competidor: string; nombre: string }]) =>
          `${f.competidor}: ${f.nombre}`,
      ),
    ).toEqual([
      'Basilic Banquetería: Declaracion jurada.pdf',
      'Hacienda del Sol: Patente.pdf',
    ]);
  });
});

describe('cada oferente del cuadro, en la comparación (decisión 163)', () => {
  const antes = process.env.ANTHROPIC_API_KEY;
  beforeEach(() => {
    process.env.ANTHROPIC_API_KEY = 'llave-de-prueba';
  });
  afterAll(() => {
    if (antes === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = antes;
  });

  it('el nombre corto subido a mano es el mismo oferente que el largo del cuadro', () => {
    expect(mismoOferente('Basilic', 'Basilic Banquetería SpA')).toBe(true);
    expect(mismoOferente('TEXTUM', 'Textum Limitada')).toBe(true);
    expect(mismoOferente('Sol de Quillón', 'SOL DE QUILLON LTDA')).toBe(true);
    expect(mismoOferente('Hacienda del Sol', 'Sol de Quillón')).toBe(false);
    expect(
      mismoOferente('Hacienda del Sol', 'Centro de Eventos Valle del Sol'),
    ).toBe(false);
    expect(mismoOferente('SpA', 'Basilic SpA')).toBe(false);
  });

  it('el encabezado de la oferta dice su total del cuadro, neto', () => {
    expect(
      encabezadoDeLaOferta(
        3,
        {
          nombre: 'Hacienda del Sol',
          es_tuya: false,
          leidos: 0,
          totalDelCuadro: [13_445_378],
        },
        [],
        ['Anexos administrativos'],
      ),
    ).toBe(
      [
        '=== OFERTA 3: Hacienda del Sol (de la competencia) ===',
        'TOTAL EN EL CUADRO DE OFERTAS de Mercado Público (neto, sin IVA): $13.445.378.',
        'No se pudo leer ningún archivo de esta oferta.',
        'SIN TRAER (están en el cuadro de ofertas de Mercado Público, pero no llegaron a Eventia y no los viste): Anexos administrativos.',
      ].join('\n'),
    );
  });

  it('quien no tiene ningún archivo igual entra, con su total y lo que no llegó; el subido a mano se reconoce', async () => {
    const c = armar();
    const contexto = await contextoDe(c);
    c.ofertas.traerAhora.mockResolvedValue({
      ...VUELTA,
      resultado: {
        ...VUELTA.resultado,
        oferentes: 3,
        incompleto: true,
        sinTraer: [
          ...VUELTA.resultado.sinTraer,
          {
            oferente: 'Hacienda del Sol',
            nombre: 'Anexos administrativos',
            motivo: NO_ENTREGO_LA_LISTA,
          },
        ],
        delCuadro: [
          { oferente: 'Textum Limitada', total: 15_000_000 },
          { oferente: 'BPM EVENTOS SPA', total: 14_000_000 },
          { oferente: 'Hacienda del Sol', total: 13_445_378 },
        ],
      },
    });
    await c.servicio.ejecutar(1, 40, contexto);

    const pedido = (c.servicio.stream.mock.calls[0] as [Pedido])[0];
    const encabezados = pedido.messages[0].content
      .filter((b) => b.text?.startsWith('=== OFERTA'))
      .map((b) => b.text ?? '');
    expect(encabezados.map((t) => t.split('\n')[0])).toEqual([
      '=== OFERTA 1: Valle del Sol Quillon SPA (TU OFERTA, la de la empresa) ===',
      '=== OFERTA 2: TEXTUM (de la competencia) ===',
      '=== OFERTA 3: BPM EVENTOS SPA (de la competencia) ===',
      '=== OFERTA 4: Hacienda del Sol (de la competencia) ===',
    ]);
    expect(encabezados[0]).not.toContain('TOTAL EN EL CUADRO');
    expect(encabezados[1]).toContain('(neto, sin IVA): $15.000.000.');
    expect(encabezados[3]).toContain('(neto, sin IVA): $13.445.378.');
    expect(encabezados[3]).toContain('SIN TRAER');

    const [, , fin] = c.repo.terminar.mock.calls[0] as [number, number, Fin];
    expect(fin.resultado.lectura[3]).toEqual({
      oferta: 4,
      nombre: 'Hacienda del Sol',
      es_tuya: false,
      leidos: 0,
      total: 0,
      sin_leer: [],
      sin_traer: [
        { nombre: 'Anexos administrativos', motivo: NO_ENTREGO_LA_LISTA },
      ],
    });
  });

  it('si no llegó nada de la competencia porque Mercado Público no lo entregó, lo dice', async () => {
    const c = armar();
    const contexto = await contextoDe(c);
    c.adjuntos.listar.mockResolvedValue([]);
    c.ofertas.traerAhora.mockResolvedValue({
      ...VUELTA,
      resultado: {
        ...VUELTA.resultado,
        traidos: 0,
        yaEstaban: 0,
        incompleto: true,
        sinTraer: [
          { oferente: 'TEXTUM', nombre: 'Anexo.pdf', motivo: NO_LO_ENTREGO },
        ],
        delCuadro: [{ oferente: 'TEXTUM', total: 15_000_000 }],
      },
    });
    await c.servicio.ejecutar(1, 40, contexto);
    expect(c.repo.terminar).toHaveBeenCalledWith(1, 40, {
      estado: 'error',
      error: expect.stringContaining(
        'Mercado Público no entregó los archivos de la competencia',
      ) as unknown,
    });
    expect(c.servicio.stream).not.toHaveBeenCalled();
  });
});
