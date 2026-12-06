import type Anthropic from '@anthropic-ai/sdk';
import type { PinoLogger } from 'nestjs-pino';
import { mockPinoLogger } from 'src/testing/mocks';
import type { AdjuntosRepository } from '../adjuntos/adjuntos.repository';
import type { AnalisisRepository } from '../analisis/analisis.repository';
import type { AprendizajesRepository } from '../aprendizajes/aprendizajes.repository';
import { ComparacionService } from '../comparacion/comparacion.service';
import type { OfertasDeLaCompetenciaService } from '../competencia/ofertas-de-la-competencia.service';
import type { GeneracionRepository } from '../generacion/generacion.repository';
import type { OferenteRepository } from '../oferente/oferente.repository';
import type { OportunidadesRepository } from '../oportunidades.repository';
import type { ElSetService } from '../postulacion/el-set.service';
import { CRITERIOS, IA } from './comparacion-de-prueba';
import { excelCon } from './zip-de-prueba';

// El servicio de la comparación de ofertas armado con todo de mentira (la
// IA, la Files API, la base y Mercado Público): lo usan
// comparacion-servicio.spec.ts y ofertas-con-reintento.spec.ts (decisión 163).

export class ComparacionDePrueba extends ComparacionService {
  final = jest.fn();
  stream = jest.fn<{ finalMessage: jest.Mock }, [unknown]>(() => ({
    finalMessage: this.final,
  }));
  subir = jest.fn<Promise<string>, [Buffer, string]>((...de) =>
    Promise.resolve(`file_${de[1]}`),
  );
  paginas = jest.fn<Promise<number>, [Buffer]>(() => Promise.resolve(2));
  protected cliente(): Anthropic {
    return { messages: { stream: this.stream } } as unknown as Anthropic;
  }
  protected subirPdf(datos: Buffer, nombre: string): Promise<string> {
    return this.subir(datos, nombre);
  }
  protected contarPaginas(datos: Buffer): Promise<number> {
    return this.paginas(datos);
  }
}

export const adjunto = (
  id: number,
  nombre: string,
  competidor: string | null,
  creado_en = '2026-11-11T14:15:00Z',
) => ({
  id,
  nombre,
  ruta: `c1/oportunidades/4633/${id}`,
  bytes: 2_000,
  competidor,
  creado_en,
});

export const COMPETENCIA = [
  adjunto(31, 'FORMULARIO N°4 CALIDAD DE LA OFERTA.docx.pdf', 'TEXTUM'),
  adjunto(32, 'vigencia textum 06-11.pdf', 'TEXTUM'),
  adjunto(33, 'PATENTE TEXTUM.pdf', 'TEXTUM'),
  adjunto(34, 'Formulario 4 - Calidad de la oferta.pdf', 'BPM EVENTOS SPA'),
  adjunto(35, 'INICIO ACTIVIDADES.png', 'BPM EVENTOS SPA'),
  adjunto(36, 'planilla.xlsx', 'BPM EVENTOS SPA'),
];

/** La planilla de BPM es un Excel de verdad: se lee como texto (127). */
const PLANILLA = excelCon([
  ['Ítem', 'Precio total'],
  ['Almuerzo 170 personas', 3_400_000],
]);

export const BASES = [
  adjunto(184, 'Ficha_Tecnica_N_224.txt', null, '2026-10-23T22:25:00Z'),
  adjunto(185, 'D_A_N_4_990.pdf', null, '2026-10-23T22:24:00Z'),
];

export const MIAS = [
  {
    nombre: 'Formulario N°3 - firmado.pdf',
    ruta: 'c1/op/4633/postulacion/f3.pdf',
    bytes: 74_000,
    que_es: 'formulario',
    carpetas: ['tecnica'],
    aviso: 'con su respaldo adentro',
    adjuntos: [
      { nombre: 'OC 4366-146-SE23.pdf', ruta: 'c1/oferente/oc.pdf', bytes: 9 },
    ],
  },
  {
    nombre: 'Formulario N°4 - firmado.pdf',
    ruta: 'c1/op/4633/postulacion/f4.pdf',
    bytes: 90_000,
    que_es: 'formulario',
    carpetas: ['tecnica'],
    aviso: null,
  },
  {
    nombre: 'Patente 2 SEM 2026.pdf',
    ruta: 'c1/oferente/patente.pdf',
    bytes: 1_400_000,
    que_es: 'documento',
    carpetas: ['administrativa'],
    aviso: null,
  },
];

export const VUELTA = {
  terminada_en: '2026-11-11T14:15:31Z',
  error: null,
  resultado: {
    publicadas: true,
    oferentes: 2,
    traidos: 0,
    yaEstaban: 6,
    noSeTraen: 1,
    sinTraer: [
      {
        oferente: 'BPM EVENTOS SPA',
        nombre: 'EXPERIENCIA DEL OFERENTE OC.rar',
        motivo: 'viene comprimido',
      },
    ],
    incompleto: false,
  },
};

/** Lo de la IA, con los números de las ofertas de este caso: 1 la empresa,
 *  2 Textum y 3 BPM. */
const [L1, L2] = IA.lineas;
export const IA_DEL_CASO = {
  ...IA,
  lineas: [
    { ...L1, oferentes: [L1.oferentes[0], { ...L1.oferentes[1], oferta: 2 }] },
    { ...L2, oferentes: [L2.oferentes[0], { ...L2.oferentes[2], oferta: 2 }] },
  ],
};

export function armar() {
  const repo = {
    abandonarAntesDe: jest.fn().mockResolvedValue(undefined),
    ultimoDeTipo: jest.fn((_c: number, _o: number, tipo: string) =>
      Promise.resolve(
        tipo === 'oferta'
          ? ({ parametros: { postulacion: { total: 17_150_000 } } } as Record<
              string,
              unknown
            >)
          : null,
      ),
    ),
    crearGeneracion: jest.fn((fila: Record<string, unknown>) =>
      Promise.resolve({ id: 40, estado: 'procesando', ...fila }),
    ),
    terminar: jest.fn().mockResolvedValue(undefined),
    descargar: jest.fn((ruta: string) =>
      Promise.resolve(
        ruta.endsWith('/36') ? PLANILLA : Buffer.from('%PDF-1.4 oferta'),
      ),
    ),
  };
  const adjuntos = {
    listar: jest.fn((_c: number, _o: number, seccion: string) =>
      Promise.resolve(seccion === 'bases' ? BASES : COMPETENCIA),
    ),
    perfilDe: jest.fn().mockResolvedValue('perfil-1'),
  };
  const oportunidades = {
    ficha: jest.fn().mockResolvedValue({
      id: 4633,
      codigo: '5040-14-LE26',
      proceso: {
        nombre: 'Día de Campo del Dirigente Social 2026',
        organismo: 'ILUSTRE MUNICIPALIDAD DE QUILLON',
        monto: 20_471_755,
        tipo: 'licitacion',
      },
    }),
  };
  const analisis = {
    ultimo: jest.fn().mockResolvedValue({
      estado: 'listo',
      resultado: {
        criterios: CRITERIOS,
        te_dejan_fuera: ['Superar el presupuesto de la línea'],
        requisitos: [{ que: 'Formulario N°4', obligatorio: true }],
      },
    }),
  };
  const oferente = {
    oferente: jest
      .fn()
      .mockResolvedValue({ razon_social: 'Valle del Sol Quillon SPA' }),
  };
  const set = { piezas: jest.fn().mockResolvedValue(MIAS) };
  // Decisión 60: lo aprendido de las comisiones.
  const aprendizajes = {
    deLaEmpresa: jest.fn().mockResolvedValue([
      {
        id: 1,
        codigo: '4074-35-LE25',
        unidad: '4074',
        organismo: 'I. Municipalidad de Yumbel (DEM)',
        situacion: 'Un certificado no decía el monto.',
        decision: 'Lo contó igual.',
        tipo: 'flexible',
        fuente: 'caso',
        oportunidad_id: null,
        creado_en: '2026-10-20T19:00:00Z',
      },
      {
        id: 2,
        codigo: '5040-6-LE26',
        unidad: '5040',
        organismo: 'I. Municipalidad de Quillón',
        situacion: 'Un formulario técnico (N°4) no cumplía todo lo pedido.',
        decision: 'Lo anotó «No cumple totalidad de requerimiento».',
        tipo: 'estricta',
        fuente: 'caso',
        oportunidad_id: null,
        creado_en: '2026-10-20T18:00:00Z',
      },
    ]),
  };
  const ofertas = { traerAhora: jest.fn().mockResolvedValue(VUELTA) };
  const servicio = new ComparacionDePrueba(
    repo as unknown as GeneracionRepository,
    adjuntos as unknown as AdjuntosRepository,
    oportunidades as unknown as OportunidadesRepository,
    analisis as unknown as AnalisisRepository,
    oferente as unknown as OferenteRepository,
    set as unknown as ElSetService,
    aprendizajes as unknown as AprendizajesRepository,
    ofertas as unknown as OfertasDeLaCompetenciaService,
    mockPinoLogger() as unknown as PinoLogger,
  );
  servicio.final.mockResolvedValue({
    parsed_output: IA_DEL_CASO,
    usage: { input_tokens: 500_000, output_tokens: 15_000 },
    stop_reason: 'end_turn',
  });
  return {
    repo,
    adjuntos,
    analisis,
    set,
    aprendizajes,
    oportunidades,
    ofertas,
    servicio,
  };
}

/** El contexto con que `pedir` larga `ejecutar`. */
export async function contextoDe(
  c: ReturnType<typeof armar>,
  oportunidad = 4633,
) {
  const ejecutar = jest
    .spyOn(c.servicio, 'ejecutar')
    .mockResolvedValue(undefined);
  await c.servicio.pedir(1, 'cuenta-1', oportunidad);
  const [, , contexto] = ejecutar.mock.calls[0];
  ejecutar.mockRestore();
  return contexto;
}

export type Bloque = {
  type: string;
  text?: string;
  title?: string;
  source?: { type: string; file_id?: string; media_type?: string };
};
export type Pedido = {
  model: string;
  max_tokens: number;
  system: string;
  output_config: { effort: string; format: unknown };
  messages: Array<{ content: Bloque[] }>;
};
export type Fin = {
  estado: string;
  error?: string;
  resultado: {
    lineas: Array<{
      nombre: string;
      compites: boolean;
      oferentes: Array<{
        corto?: string;
        puntaje: number;
        reclamo?: unknown;
      }>;
    }>;
    lectura: Array<Record<string, unknown>>;
  };
  archivos: Array<{ id: number; nombre: string }>;
  no_leidos: Array<{ nombre: string; motivo: string }>;
  tokens_entrada: number;
  costo_usd: number;
};
