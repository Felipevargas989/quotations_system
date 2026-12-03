import { LO_QUE_DICE_EL_HECHO } from '../analisis/el-veredicto';
import type { Plan } from '../generacion/plan';
import {
  diceFirma,
  porQueNoEntrego,
  problemaDelDocumento,
  revisarLasSalidas,
  salidasDeLaFirma,
} from '../generacion/revision';
import { trabajarEnElTaller } from '../generacion/taller';
import {
  type ArchivoDelSet,
  armarElSet,
  type DatosDelSet,
} from '../postulacion/el-set';
import { armar, WORD } from './generacion-de-prueba';
import { wordCon, zipCon } from './zip-de-prueba';

// EL FORMULARIO QUE NO TIENE DÓNDE FIRMAR (decisión 160 del doc 17,
// 02-12). La compra ágil 1057706-8-COT26 (oportunidad 24557): la «Propuesta
// de oferta económica - Especificaciones técnicas obligatorias» (adjunto
// 1056) es una tabla de 8 criterios con «Si cumple / No cumple» y nada más.
// La firma 202 terminó en «La IA no entregó ningún documento» y el Word
// quedó sin poder subirse. La ficha técnica (1057) se rechazó tres veces
// por «no trae la firma» antes de salir (196, 198 y 200; la 201 pasó).

jest.mock('../generacion/taller', () => ({
  ...jest.requireActual<object>('../generacion/taller'),
  trabajarEnElTaller: jest.fn(),
}));
const taller = trabajarEnElTaller as jest.Mock;
beforeEach(() => taller.mockReset());

/** El 1056, como lo dejó la IA de los anexos: 8 criterios, sin firma. */
const ESPECIFICACIONES = wordCon([
  'PROPUESTA DE OFERTA ECONÓMICA',
  'ESPECIFICACIONES TÉCNICAS OBLIGATORIAS',
  'CRITERIO',
  'SI CUMPLE',
  'NO CUMPLE',
  ...[
    'Capacidad',
    'Fecha y hora',
    'Precio',
    'Ubicación',
    'Infraestructura',
    'Servicios incluidos',
    'Seguridad',
    'Permisos',
  ].flatMap((c) => [c, 'X', '']),
]);

/** El 1057, la ficha técnica: con su logo y su bloque de firma. */
const LOGO = Buffer.from('logo-de-valle-del-sol');
const FIRMA = Buffer.from('foto-de-la-firma');
const conImagenes = (imagenes: Buffer[]) =>
  zipCon([
    ['[Content_Types].xml', '<Types/>'],
    [
      'word/document.xml',
      '<w:document><w:body><w:p><w:r><w:t>Ficha técnica del servicio ofertado</w:t></w:r></w:p><w:p><w:r><w:t>Firma</w:t></w:r></w:p><w:p><w:r><w:t>Hernán Felipe Vargas Droguett</w:t></w:r></w:p></w:body></w:document>',
    ],
    ...imagenes.map((d, i): [string, Buffer] => [
      `word/media/image${i + 1}.png`,
      d,
    ]),
  ]);
const FICHA = conImagenes([LOGO]);

const salidas = salidasDeLaFirma([
  {
    adjunto: {
      id: 1056,
      nombre:
        'Propuesta de oferta económica - Especificaciones técnicas obligatorias - lleno.docx',
    },
    enElTaller: 'documento_1056.docx',
  },
  {
    adjunto: {
      id: 1057,
      nombre: 'Ficha técnica del servicio ofertado 1057706-8-COT26.docx',
    },
    enElTaller: 'documento_1057.docx',
  },
]);
const BAJADOS = new Map([
  ['documento_1056.docx', ESPECIFICACIONES],
  ['documento_1057.docx', FICHA],
]);
const PDF = Buffer.from('%PDF-1.7');

describe('el formulario que no tiene dónde firmar (la 24557)', () => {
  it('el motor sabe, sin IA, si el Word dice «firma»', () => {
    expect(diceFirma(ESPECIFICACIONES)).toBe(false);
    expect(diceFirma(FICHA)).toBe(true);
    // «firmado» o «firmar» salen en cualquier formulario: no cuentan.
    expect(diceFirma(wordCon(['Documentos firmados por el oferente']))).toBe(
      false,
    );
    expect(diceFirma(wordCon(['FIRMA DEL OFERENTE']))).toBe(true);
  });

  it('el 1056 queda listo en PDF tal cual, «sin firma»; la ficha, firmada', () => {
    const r = revisarLasSalidas(
      salidas,
      [
        { nombre: 'sinfirma_1056.pdf', datos: PDF },
        { nombre: 'firmado_1057.docx', datos: conImagenes([LOGO, FIRMA]) },
        { nombre: 'firmado_1057.pdf', datos: PDF },
      ],
      BAJADOS,
    );
    expect(r.descartados).toEqual([]);
    expect(r.noEntregados).toEqual([]);
    expect(
      r.pasan
        .filter((p) => !p.salida.soloRevisar)
        .map((p) => [p.salida.nombre, p.salida.sinLugarDeFirma ?? false]),
    ).toEqual([
      [
        'Propuesta de oferta económica - Especificaciones técnicas obligatorias - sin firma.pdf',
        true,
      ],
      [
        'Ficha técnica del servicio ofertado 1057706-8-COT26 - firmado.pdf',
        false,
      ],
    ]);
  });

  it('si la IA dice «sin lugar de firma» de un formulario que dice «Firma», no se acepta y dice qué hacer', () => {
    const r = revisarLasSalidas(
      salidas,
      [{ nombre: 'sinfirma_1057.pdf', datos: PDF }],
      BAJADOS,
    );
    expect(r.pasan).toEqual([]);
    expect(r.descartados).toEqual([
      {
        nombre: 'Ficha técnica del servicio ofertado 1057706-8-COT26',
        motivo:
          'la IA dice que no tiene dónde firmar, pero el formulario dice «firma»: ábrelo, revisa dónde va la firma y vuelve a firmarlo',
      },
    ]);
    // El 1056 no llegó de ninguna forma: se dice.
    expect(r.noEntregados).toEqual([
      'Propuesta de oferta económica - Especificaciones técnicas obligatorias - firmado.docx',
    ]);
  });

  it('con el firmado bueno, el «sin firma» del mismo documento no se guarda', () => {
    const r = revisarLasSalidas(
      salidas,
      [
        { nombre: 'firmado_1057.docx', datos: conImagenes([LOGO, FIRMA]) },
        { nombre: 'firmado_1057.pdf', datos: PDF },
        { nombre: 'sinfirma_1057.pdf', datos: PDF },
      ],
      BAJADOS,
    );
    expect(r.pasan.map((p) => p.salida.enElTaller)).toEqual([
      'firmado_1057.docx',
      'firmado_1057.pdf',
    ]);
  });

  it('«no trae la firma» dice qué pasó: sin imagen nueva, o la firma en lugar del logo (la regla no cambia)', () => {
    expect(problemaDelDocumento(conImagenes([LOGO]), FICHA)).toBe(
      'la IA no le puso la imagen de la firma: vuelve a firmarlo',
    );
    expect(problemaDelDocumento(conImagenes([FIRMA]), FICHA)).toBe(
      'la IA puso la firma en lugar de otra imagen del documento (el logo o un sello): vuelve a firmarlo',
    );
    expect(problemaDelDocumento(conImagenes([LOGO, FIRMA]), FICHA)).toBeNull();
  });

  it('el error de un trabajo dice la causa de cada documento y el paso que sigue', () => {
    expect(
      porQueNoEntrego('end_turn', [
        {
          nombre: 'Ficha técnica',
          motivo: 'la IA no le puso la imagen de la firma: vuelve a firmarlo',
        },
      ]),
    ).toBe(
      '«Ficha técnica»: la IA no le puso la imagen de la firma: vuelve a firmarlo.',
    );
    expect(porQueNoEntrego('end_turn', [], ['Anexo 1 - firmado.docx'])).toBe(
      'La IA no entregó «Anexo 1 - firmado.docx» y no dijo por qué: vuelve a intentarlo.',
    );
    expect(porQueNoEntrego('end_turn', [])).toBe(
      'La IA no entregó ningún documento: vuelve a intentarlo.',
    );
  });

  it('por detrás: se guarda el PDF «sin firma» con su marca, el trabajo queda listo y el Word se va (decisión 58)', async () => {
    const { adjuntos, repo, servicio, ejecutar } = armar();
    ejecutar.mockRestore();
    (repo.descargar as jest.Mock).mockResolvedValue(ESPECIFICACIONES);
    adjuntos.paresFirmados.mockResolvedValue([]);
    taller.mockResolvedValue({
      archivos: [{ nombre: 'sinfirma_1056.pdf', datos: PDF }],
      texto: 'No tiene dónde firmar.',
      uso: { entrada: 1, salida: 1, cacheEscrita: 0, cacheLeida: 0 },
      motivo: 'end_turn',
    });
    const plan: Plan = {
      tipo: 'firma',
      modelo: 'claude-haiku-5-5',
      oportunidadId: 24557,
      perfil: 'perfil-1',
      sistema: 'Firmas.',
      texto: 'Firma.',
      entradas: [
        { enElTaller: 'documento_1056.docx', tipo: WORD, ruta: 'r/1056.docx' },
      ],
      salidas: salidas.filter((s) => s.viene_de === 1056),
      esfuerzo: 'medium',
      maxTokens: 8_000,
    };
    await servicio.ejecutar(1, 202, plan);
    expect(adjuntos.guardar).toHaveBeenCalledWith(
      expect.objectContaining({
        nombre:
          'Propuesta de oferta económica - Especificaciones técnicas obligatorias - sin firma.pdf',
        origen: 'firmado',
        viene_de: 1056,
        sin_lugar_de_firma: true,
      }),
    );
    expect(repo.terminar).toHaveBeenCalledWith(
      1,
      202,
      expect.objectContaining({ estado: 'listo' }),
    );
    expect(adjuntos.paresFirmados).toHaveBeenCalledWith(1, 24557);
  });
});

describe('en el ZIP y en «Validar todo» (la 24557, después de la 160)', () => {
  const fila = (
    id: number,
    nombre: string,
    extra: Partial<ArchivoDelSet>,
  ): ArchivoDelSet => ({
    id,
    nombre,
    ruta: `c1/oportunidades/24557/x_${id}`,
    bytes: 1000,
    seccion: 'postulacion',
    origen: 'firmado',
    viene_de: null,
    generacion_id: null,
    creado_en: '2026-12-03T01:10:00.000Z',
    ...extra,
  });
  const datos: DatosDelSet = {
    archivos: [
      fila(1049, 'PROPUESTA DE OFERTA ECONÓMICA 2026 (1.).docx', {
        seccion: 'bases',
        origen: 'subido',
      }),
      fila(
        1063,
        'Propuesta de oferta económica - Especificaciones técnicas obligatorias - sin firma.pdf',
        { viene_de: 1049, generacion_id: 190, sin_lugar_de_firma: true },
      ),
      fila(
        1062,
        'Ficha técnica del servicio ofertado 1057706-8-COT26 - firmado.pdf',
        {
          generacion_id: 191,
        },
      ),
    ],
    formularios: [
      {
        nombre:
          'Propuesta de oferta económica (con especificaciones técnicas obligatorias)',
        archivo: 'PROPUESTA DE OFERTA ECONÓMICA 2026 (1.).docx',
        aplica: true,
        se_entrega_en: 'economica',
      },
    ],
    requisitos: [],
    carpeta: [],
    inicioDe: new Map([
      [189, '2026-12-02T23:42:34.000Z'],
      [190, '2026-12-02T23:43:00.000Z'],
      [191, '2026-12-02T23:43:00.000Z'],
    ]),
    ofertaLista: '2026-12-02T23:42:40.000Z',
    ofertaId: 189,
    corte: '2026-12-04',
    compraAgil: true,
    tipoDe: new Map([
      [189, 'oferta'],
      [190, 'anexos'],
      [191, 'propuesta'],
    ]),
  };

  it('el 1056 va en PDF, con «sin firma: el formulario no la pide», que es información: no falta nada', () => {
    const set = armarElSet(datos);
    const suya = set.piezas.find((p) => p.nombre.endsWith('sin firma.pdf'));
    expect(suya?.hechos).toEqual([
      { tipo: 'no_la_pide', texto: 'sin firma: el formulario no la pide' },
    ]);
    expect(set.faltan.filter((f) => /sin firma|firmar/i.test(f))).toEqual([]);
    expect(LO_QUE_DICE_EL_HECHO.no_la_pide).toBeNull();
  });
});
