import Anthropic from '@anthropic-ai/sdk';
import { jsonSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/json-schema';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { AdjuntosRepository } from '../adjuntos/adjuntos.repository';
import { NOMBRES_DE_DOCUMENTO } from '../oferente/nombres-de-documento';
import {
  type CampoDelOferente,
  type Oferente,
  OferenteRepository,
} from '../oferente/oferente.repository';
import { OportunidadesRepository } from '../oportunidades.repository';
import type { PiezaDelSet } from '../postulacion/el-set';
import { ElSetService } from '../postulacion/el-set.service';
import {
  type Aclaracion,
  memoriaDeLaLicitacion,
  textoDeLoAclarado,
} from '../preguntas/lo-aclarado';
import { PreguntasRepository } from '../preguntas/preguntas.repository';
import {
  AnalisisRepository,
  type FilaDeAnalisis,
  ValidacionRepository,
} from './analisis.repository';
import {
  armarContenido,
  armarFotos,
  costoEnDolares,
  ENCENDIDO,
  errorDeIA,
  esImagen,
  hoyEnChile,
  loQueSabeLaCasa,
  MODELO_OPUS,
  type NoLeido,
} from './comun';
import { criteriosDeEvaluacion } from './criterios-de-evaluacion';
import {
  archivosDeLaHuella,
  cambiosEnElZip,
  elVeredicto,
  huellaDe,
  type ResultadoDeLaIA,
  type Veredicto,
} from './el-veredicto';
import {
  type ArchivoParaValidar,
  loQueCabe,
  loQueVaEnElZip,
} from './el-zip-para-validar';

// VALIDAR DOCUMENTOS (doc 17, sprint 3, paso 3; migración 127). Felipe,
// 17-10: "y lo más importante validar documentos".
//
// Toma el checklist del último análisis de las bases (paso 1) y revisa,
// requisito por requisito, si lo cumple lo que la empresa va a presentar,
// su carpeta de documentos (con el vencimiento contra la fecha de cierre)
// y sus datos (que los anexos digan el mismo RUT y la misma razón social).
// Con Opus 5.5, por detrás, como el análisis. Desde la decisión 83 (26-10)
// lee TODO lo que va en el ZIP para Mercado Público, cada archivo con su
// carpeta: también lo de «Mi empresa» y los respaldos de la experiencia.

export const ESQUEMA_DE_VALIDACION = {
  type: 'object',
  properties: {
    resumen: { type: 'string' },
    listo: { type: 'string', enum: ['si', 'casi', 'no'] },
    requisitos: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          que: { type: 'string' },
          estado: {
            type: 'string',
            enum: ['cumple', 'falta', 'vencido', 'revisar'],
          },
          donde: { type: 'string' },
          observacion: { type: 'string' },
          gravedad: { type: 'string', enum: ['grave', 'menor'] },
        },
        required: ['que', 'estado', 'donde', 'observacion', 'gravedad'],
        additionalProperties: false,
      },
    },
    otros_graves: { type: 'array', items: { type: 'string' } },
    otros_problemas: { type: 'array', items: { type: 'string' } },
  },
  required: [
    'resumen',
    'listo',
    'requisitos',
    'otros_graves',
    'otros_problemas',
  ],
  additionalProperties: false,
} as const;

type Requisito = {
  que: string;
  tipo: string;
  obligatorio: boolean;
  documento: string;
  pagina: number;
};
type Criterio = { nombre: string; peso: string; como_se_evalua: string };

/** Un documento de la sección 4 del análisis, «Lo que tienes que
 *  presentar» (decisión 89): cuándo y la vigencia que exigen las bases. */
type DocumentoPedido = {
  nombre: string;
  cuando: string;
  obligatorio: boolean;
  condicion: string;
};

export type ContextoDeValidacion = {
  codigo: string;
  nombre: string;
  organismo: string | null;
  fecha_cierre: string | null;
  /** AAAA-MM-DD, en Chile. */
  hoy: string;
  oferente: Oferente | null;
  carpeta: Array<{ tipo: string; nombre: string; vence: string | null }>;
  /** Lo que va en el ZIP, con su carpeta y si la IA lo puede leer
   *  (decisión 83). */
  zip?: Array<{ donde: string; nombre: string; leido: boolean }>;
  /** La sección 4 del análisis: lo que piden las bases, con cuándo y la
   *  vigencia que exigen (decisiones 89 y 90). */
  documentos?: DocumentoPedido[];
  requisitos: Requisito[];
  criterios: Criterio[];
  /** La memoria de la licitación (decisión 68): lo aclarado manda. */
  aclarado?: Aclaracion[];
  /** Una compra ágil (decisión 91): el precio y el plazo de entrega se
   *  declaran en el formulario de Mercado Público. */
  compra_agil?: boolean;
  /** Decisión 159: lo que dijo la validación anterior y lo que cambió
   *  desde entonces, para que no cambie de opinión sin motivo. */
  anterior?: {
    requisitos: ResultadoDeLaIA['requisitos'];
    cambios: string[];
  };
};

const DATOS_DEL_OFERENTE: ReadonlyArray<[CampoDelOferente, string]> = [
  ['razon_social', 'Razón social'],
  ['rut', 'RUT'],
  ['giro', 'Giro'],
  ['direccion', 'Dirección'],
  ['comuna', 'Comuna'],
  ['representante_nombre', 'Representante legal'],
  ['representante_rut', 'RUT del representante'],
];

export const instruccionesDeValidacion = (c: ContextoDeValidacion): string => {
  const conLaOferta = (c.documentos ?? []).filter(
    (d) => d.cuando === 'con_la_oferta',
  );
  const datos = DATOS_DEL_OFERENTE.map(([campo, etiqueta]) =>
    c.oferente?.[campo] ? `- ${etiqueta}: ${c.oferente[campo]}` : null,
  ).filter(Boolean);
  return [
    'Revisas si una postulación a una licitación pública de Chile (Mercado Público) está completa antes de subirla.',
    `La licitación es ${c.codigo}, "${c.nombre}"${c.organismo ? `, de ${c.organismo}` : ''}. Cierra: ${c.fecha_cierre ?? '(no informado)'}. Hoy es ${c.hoy}.`,
    '',
    'LO QUE PIDEN LAS BASES (el checklist que salió de leerlas):',
    ...c.requisitos.map(
      (r, i) =>
        `${i + 1}. [${r.tipo}${r.obligatorio ? ', obligatorio' : ', opcional'}] ${r.que} (${r.documento}${r.pagina > 0 ? `, pág. ${r.pagina}` : ''})`,
    ),
    '',
    ...(conLaOferta.length > 0
      ? [
          'LO QUE PIDEN LAS BASES CON LA OFERTA, con la vigencia o antigüedad que exigen (la sección 4 del análisis):',
          ...conLaOferta.map(
            (d) =>
              `- ${d.nombre}${d.obligatorio ? ' (obligatorio)' : ''}${d.condicion ? `: ${d.condicion}` : ''}`,
          ),
          '',
        ]
      : []),
    'CÓMO SE EVALÚA:',
    ...(c.criterios.length > 0
      ? c.criterios.map(
          (k) =>
            `- ${k.nombre}${k.peso ? ` (${k.peso})` : ''}: ${k.como_se_evalua}`,
        )
      : ['(no informado)']),
    '',
    // La memoria de la licitación (decisión 68): lo aclarado manda, y la
    // validación no vuelve a dudar de algo ya resuelto (las colaciones del
    // catamarán, 22-10).
    ...textoDeLoAclarado(c.aclarado ?? []),
    ...(c.aclarado?.length
      ? [
          'Lo aclarado manda: si un documento coincide con algo aclarado (cantidades, días, lugares), cuenta como correcto aunque las bases se puedan leer de otra forma; avisa solo cuando lo contradiga.',
          '',
        ]
      : []),
    'LOS DATOS DE LA EMPRESA (los anexos tienen que decir lo mismo):',
    ...(datos.length > 0 ? datos : ['(la empresa no los ha llenado)']),
    '',
    'LO QUE VA EN EL ZIP PARA MERCADO PÚBLICO (cada archivo te lo paso con su carpeta en el título):',
    ...((c.zip ?? []).length > 0
      ? (c.zip ?? []).map(
          (a) =>
            `- ${a.donde}: ${a.nombre}${a.leido ? '' : ' (NO SE PUDO LEER: no opines de su contenido)'}`,
        )
      : ['(todavía nada)']),
    '',
    'LA CARPETA DE DOCUMENTOS DE LA EMPRESA, con la fecha de vencimiento que anotó la empresa (es solo una referencia: la vigencia la fijan las bases; lo que va en el ZIP te lo paso entero):',
    ...(c.carpeta.length > 0
      ? c.carpeta.map(
          (d) =>
            `- ${NOMBRES_DE_DOCUMENTO[d.tipo] ?? d.tipo}: ${d.nombre} (${d.vence ? `vence ${d.vence}` : 'no vence'})`,
        )
      : ['(vacía)']),
    '',
    'Te paso todo lo que va en el ZIP. Lee cada documento por dentro, no basta con que exista: que diga lo que piden las bases, que esté vigente, firmado y con los datos de la empresa. Para CADA requisito del checklist, en el mismo orden y con el mismo texto en "que", decide:',
    '- "cumple": está en el ZIP y al leerlo se ve correcto (o en la carpeta, si es un certificado que las bases no piden con la oferta);',
    '- "falta": no está en ningún lado;',
    '- "vencido": está, pero no cumple al cierre la vigencia que piden las bases (si fijan un plazo desde la emisión, por la fecha de emisión que dice el documento; si no, porque vence antes del cierre);',
    '- "revisar": está pero incompleto, sin firma, con datos que no calzan con los de la empresa, o no se puede saber (también si no se pudo leer).',
    // Felipe, 19-10: "déjalo como que siempre estará habilitado... es
    // difícil no tener eso".
    'Estar inscrito o hábil en el Registro de Proveedores (ChileProveedores) es siempre "cumple": la empresa está hábil, se da por hecho y no hay un documento que mirar.',
    'En "donde", el nombre del documento que lo cumple (vacío si falta). En "observacion", una frase: qué está bien o qué hay que hacer.',
    // Decisión 85 (26-10): Felipe, con todo en amarillo: "no distingue una
    // falta menor en amarillo de una grave en rojo; que falte un
    // formulario es grave". Decisión 105 (28-10), con la firma de la
    // coordinadora en rojo: "rojo es algo que puedan dejarme fuera de la
    // postulación". Lo que solo cuesta puntaje pasó a amarillo; desde la
    // decisión 156 no es un aviso.
    // 01-12 (directriz de Felipe, con el plazo de 30 días hábiles en rojo en
    // la 4364-621-COT26): grave es solo lo objetivo; lo que decidió la
    // empresa nunca.
    'En "gravedad", para cada requisito que no cumple: "grave" SOLO si es objetivo: un formulario o documento obligatorio que falta o está vencido, una firma que falta, un monto o precio en blanco o que no cuadra, un [COMPLETAR] o [ILEGIBLE] que quedó, o datos de otra empresa o de otra licitación. Lo demás que esté MAL y se pueda corregir es "menor": un dato que no calza, una frase que no se entiende, un documento que no pudiste leer, la forma (redacción, ortografía) de lo que la empresa todavía edita. A los que cumplen, "menor".',
    // Decisión 156 (01-12). Felipe, con un aviso amarillo que decía cómo
    // asegurar el puntaje de experiencia: "ahí lo que quiero ver es solamente
    // señales de que algo está mal. No cuánto vale... eso lo tengo en otra
    // parte, en bases y criterios". El puntaje no es un aviso.
    'SOLO AVISAS LO QUE ESTÁ MAL, NO CÓMO SACAR MÁS PUNTAJE: lo que solo cuesta puntaje o podría mejorar la evaluación (sumar más contratos de experiencia, el estado de una orden de compra, un respaldo adicional, un precio más bajo, tu opinión sobre si algo cubre bien lo que piden las bases) NO es un aviso. Ese requisito va "cumple" y en "observacion" dices, en una frase, cómo está frente al criterio; eso se ve en «Bases y criterios», no aquí. No lo pongas en "otros_problemas" ni en el resumen como algo pendiente.',
    // Decisión 155 (01-12). Felipe: "si la wea marca todo, no sirve... tiene
    // que dejarme en verde para poder subir tranquilo". La misma falta salía
    // «Menor» en una pasada y «Grave» en la siguiente: el rojo tiene que
    // poder explicarse siempre igual.
    'PARA MARCAR "grave" TIENES QUE PODER DECIR POR QUÉ DEJA FUERA LA OFERTA: que está en la lista objetiva de arriba, o la página de las bases que lo pide como obligatorio o que dice que sin eso la oferta queda «fuera de bases», es «inadmisible» o «no se evalúa». Si no puedes decirlo, es "menor". Ante la duda entre "grave" y "menor", es "menor". La misma situación se marca igual en cada validación.',
    'LAS DECISIONES DE LA EMPRESA NUNCA SON GRAVES: el plazo de entrega, el precio y el alcance que eligió la empresa son suyos. Si te parecen discutibles (por ejemplo, un plazo de 30 días hábiles con fechas fijas), dilo como "menor" y explica por qué; solo es "grave" si las bases fijan un valor exacto o un máximo y el documento lo incumple, citando la página.',
    'Lo que no es de un requisito va en "otros_graves" si es grave, con la misma regla objetiva (un RUT o una razón social de otra empresa, no otra forma de escribir la misma; montos que no calzan con la oferta; anexos de otra licitación), y en "otros_problemas" si es menor.',
    // Decisión 87 (27-10): Felipe quedó fuera del Día del Funcionario de
    // Quillón (1532886-5-LE26) porque el Anexo N°5 iba con la columna de
    // precio neto por ítem vacía, y la validación de ese día dijo «cumple».
    'LOS PRECIOS, SIEMPRE: en la oferta económica revisa uno por uno los precios que pide el formulario: cada ítem o línea con su precio (neto, unitario o total, según sus columnas), el neto, el IVA y el total. Una celda de precio en blanco (también la que dice «Incluido», «Incluido en…» o un guion en vez de un monto), un precio que no está en neto cuando el formulario o las bases lo piden en neto, sumas que no cuadran, decimales cuando los piden sin decimales o un total sobre el presupuesto son "grave": la oferta económica no se corrige después del cierre. Dilo en el requisito de la oferta económica, nombrando la línea o la columna; si el checklist no lo trae, va en "otros_graves". Las líneas a las que la empresa no postula no llevan precio.',
    // Decisión 91 (27-10). Felipe, con la 1030177-85-COT26 en rojo por el
    // plazo: "el plazo de entrega es de compra ágil".
    ...(c.compra_agil
      ? [
          'ES UNA COMPRA ÁGIL: el precio y el plazo de entrega se declaran en el formulario de Mercado Público al ofertar, no en los documentos. Que un documento no los traiga no es una falta: si las bases los evalúan, recuérdalo como "menor" («decláralo en el formulario de Mercado Público»). Si un documento trae el precio, revísalo como siempre.',
        ]
      : []),
    // Decisión 88 (27-10). Felipe: "tiene que ser nuestro contralorito
    // interno... mis resoluciones sanitarias no me permiten tener un
    // restaurante". Y va con lo demás, pero nunca hacia el comprador: "no
    // nos vamos a autodelatar... no quería que se informara al cliente".
    // Decisión 89: "que revise toda la documentación... y advierta
    // cualquier inconsistencia técnica más que de forma". Y la 90: "debe
    // leer solo el zip... los documentos vencen en función de lo que dicen
    // las bases y no necesariamente lo que tenemos nosotros definido".
    'TODO LO QUE VA EN EL ZIP, el fondo y no la forma:',
    '- Vigente según las bases: la vigencia la fijan las bases y no la fecha de vencimiento que anotó la empresa. Si piden, por ejemplo, el certificado emitido hace no más de 30 días, compara la fecha de emisión que dice el documento con el cierre; si solo piden que esté vigente, que lo esté al cierre.',
    '- Sin problemas por dentro: deudas en el certificado de la TGR, morosidades o protestos en el DICOM, deudas o multas laborales y previsionales en el F30 o el F30-1, una quiebra o un procedimiento concursal, una sociedad que no aparece vigente.',
    '- Los mismos datos: el RUT, la razón social y el representante calzan entre los documentos y con los datos de la empresa.',
    '- Habilitada para lo que ofrece: si van resoluciones sanitarias, la patente y sus respaldos o el giro del SII, que autoricen cada servicio que se ofrece. Preparar o servir alimentos exige una autorización sanitaria de la SEREMI de Salud para eso (Reglamento Sanitario de los Alimentos); una piscina de uso público, su autorización; el alojamiento, la suya; los guardias, el OS10. Mira a nombre de quién están y si la capacidad autorizada alcanza para lo que se ofrece (personas, usuarios, bañistas, huéspedes).',
    'Lo que falla es "grave" solo con la regla objetiva de arriba; lo demás, "menor". Va en el requisito que corresponda, o en "otros_graves" u "otros_problemas", diciendo qué documento es y qué hacer. Es un aviso para la empresa, no para el comprador: di qué tiene que hacer, sin sugerir explicarlo en la postulación ni subir documentos que muestren lo que falta.',
    // Decisión 102 (28-10). Felipe, con el registro de difusión del
    // programa de integridad de la 5040-14-LE26 en rojo por no tener fecha
    // ni las firmas de todo el personal: "el personal del servicio no es
    // quienes están involucrados en procesos de decisión de compras
    // públicas a quienes está orientado ese papel... mientras el
    // representante legal y el coordinador del evento estén, el papel es
    // válido".
    // Decisión 148 (01-12). Felipe, con la 3567-50-LE26 en amarillo porque
    // el registro de difusión traía 7 firmas del personal y no la de
    // Camila: la regla de la 102 leyó «basta con esos dos» como «tienen
    // que estar esos dos». Las bases piden la certificación, no a alguien
    // con nombre.
    `EL PROGRAMA DE INTEGRIDAD: la certificación de que el personal lo conoce (un registro de difusión o una declaración, que suele ir dentro del mismo programa) vale si la firma gente de la empresa: el representante legal${c.oferente?.representante_nombre ? ` (${c.oferente.representante_nombre})` : ''}, el coordinador del servicio${c.oferente?.coordinador_nombre ? ` (${c.oferente.coordinador_nombre})` : ''} o cualquier trabajador. No pidas la firma de una persona en particular, ni fecha, ni las firmas de todo el personal: las bases piden la certificación, no a alguien con nombre. Solo si no trae ninguna firma es "menor": está incompleto, pero no deja fuera la oferta. Si las bases exigen la firma de alguien en particular para admitirla, dilo citando la página.`,
    // Decisión 155 (01-12). Felipe, con la 1532886-7: una validación dijo
    // «Menor» y la siguiente «Grave» por las mismas 8 órdenes de compra, que
    // calzaban en número y monto, porque Mercado Público las muestra
    // «Aceptada» y no «Recepción conforme»: "el 1 es un error". Ese estado
    // lo pone el comprador, no la empresa.
    'LAS ÓRDENES DE COMPRA DE LA EXPERIENCIA: una orden de compra presentada como respaldo cuenta como respaldo presentado. Su estado en Mercado Público («Aceptada», «Enviada a proveedor», «Recepción conforme») lo pone el comprador, no la empresa: si las bases piden «recepción conforme o facturas» y la orden dice otro estado, el requisito "cumple" (es un tema de puntaje: dilo en la observación), nunca "grave" ni un aviso. "Grave" solo si falta el formulario de experiencia, si no trae ningún respaldo, o si un respaldo no calza en número o monto con lo que declara el formulario.',
    // Decisión 78 (24-10): la empresa edita los documentos en Eventia y
    // vuelve a validar. Felipe: "un botón de volver a validar si lo edito
    // para revisar coherencia con las bases y ortografía".
    'Revisa también lo que escribió la empresa en los Word (.docx), que todavía edita en Eventia: las faltas de ortografía y las frases que no se entienden (cita la frase y cómo queda bien), no sugerencias de estilo, van en "otros_problemas". En cualquier documento, lo que quedó por completar o sin leer ([COMPLETAR: ...] o [ILEGIBLE]) va en "otros_graves", diciendo en qué documento.',
    // Decisión 87 (27-10), para postular a muchas. Felipe: "hay
    // validaciones que son de escritura... cuáles de esas en realidad está
    // de más que estén". En la 5040-14-LE26, de 12 avisos quedaban 4.
    'NO AVISES lo que no se puede o no vale la pena corregir:',
    '- Cómo se escribe un nombre o una razón social (con o sin tilde, en mayúsculas, SpA o SPA): va como en el documento de donde sale.',
    '- La ortografía, las tildes, las mayúsculas o el género de una palabra en los PDF y en los documentos de terceros: ya están firmados o no son de la empresa. Sí avisa, en cualquier documento, lo que cambia el sentido o un dato: una frase cortada, un RUT, un monto, una fecha o un lugar distintos.',
    '- La redacción o el formato de los documentos de terceros (certificados, comodatos, dictámenes, órdenes de compra, facturas, patentes): de ellos solo importa si sirven para lo que piden las bases, si están vigentes, a nombre de quién están y qué acreditan.',
    '- Lo que viene escrito en el formulario del comprador: solo cuenta lo que escribió la empresa.',
    '- Los nombres de los archivos.',
    // Decisión 155: en la 1532886-7 avisaba que la vigencia y la no quiebra
    // eran de octubre, cuando las bases no los pedían.
    '- La vigencia o la antigüedad de lo que va en el ZIP sin que las bases lo pidan (lo general de «4. Otros»: e-RUT, certificado de vigencia, de no quiebra, estatutos). De esos, avisa solo un problema de fondo: una deuda, una quiebra o una sociedad que no aparece vigente.',
    '- Consejos que no son de los documentos, como la operación del día del evento. Una pregunta al foro, solo si puede cambiar la admisión o el puntaje.',
    // En la prueba de la 89 avisó que la vigencia y la quiebra «están en
    // orden»: eso no es algo que hacer.
    '- Lo que está en orden: avisa solo lo que hay que hacer o revisar.',
    // Decisión 159 (02-12). Con los mismos 25 archivos de la 1532886-7, la
    // validación 49 dio el OS10 por «cumple» y la 50 por «revisar»: la IA
    // no responde igual dos veces si nada la ancla. Si nada cambió, ni se
    // le pregunta (la huella); si algo cambió, ve lo que dijo antes.
    ...(c.anterior && c.anterior.requisitos.length > 0
      ? [
          'TU VALIDACIÓN ANTERIOR DE ESTA MISMA POSTULACIÓN (lo que dijiste de cada requisito):',
          ...c.anterior.requisitos.map(
            (q) =>
              `- ${q.que}: ${q.estado}${q.gravedad ? ` (${q.gravedad})` : ''}${q.donde ? ` en «${q.donde}»` : ''}. ${q.observacion}`,
          ),
          `DESDE ENTONCES CAMBIÓ: ${c.anterior.cambios.length > 0 ? c.anterior.cambios.join(' ') : 'los datos de la empresa, la carpeta, lo aclarado o las bases (no los archivos del ZIP).'}`,
          'Para cada requisito cuyo documento no cambió, repite el mismo estado, la misma gravedad y el mismo "donde", salvo que veas un error claro en lo que dijiste; si lo cambias, empieza la observación con «Antes dije …, pero …». La empresa necesita que la misma postulación reciba el mismo veredicto.',
          '',
        ]
      : []),
    'En "listo": "si" si se puede subir así; "casi" si faltan detalles menores; "no" si falta algo obligatorio.',
    'En "resumen", 1 a 3 frases. Responde en español de Chile, claro y sin jerga. No inventes.',
  ].join('\n');
};

/** El checklist, los criterios y los documentos que piden las bases (con
 *  la forma que dejó el esquema del análisis). */
const delAnalisis = (
  a: FilaDeAnalisis,
): {
  requisitos: Requisito[];
  criterios: Criterio[];
  documentos: DocumentoPedido[];
} => {
  const r = (a.resultado ?? {}) as {
    requisitos?: Requisito[];
    criterios?: Criterio[];
    documentos?: DocumentoPedido[];
  };
  return {
    requisitos: r.requisitos ?? [],
    criterios: r.criterios ?? [],
    documentos: r.documentos ?? [],
  };
};

/** Lo que va en el ZIP y la IA no pudo abrir (una foto HEIC, un archivo
 *  muy pesado). Hasta el 02-12 se le pedía revisarlo por su nombre, y en la
 *  3904-1133-COT26 dio por buenas las fotos de montajes por cómo se
 *  llamaban los archivos. Desde la decisión 159.2: no opina de lo que no
 *  abrió; el motor lo marca «Sin leer» en la fila. */
export const loQueNoLeiste = (noLeidos: NoLeido[]): string =>
  [
    'VAN EN EL ZIP, PERO NO LOS PUDISTE ABRIR:',
    ...noLeidos.map((n) => `- ${n.nombre}${n.motivo ? ` (${n.motivo})` : ''}`),
    'No digas que faltan, y no opines de su contenido: ni por su nombre ni suponiendo qué traen. Si un requisito depende de uno de ellos, ponlo en "donde", marca el requisito "revisar" como "menor" y en "observacion" escribe solo «No se pudo leer».',
  ].join('\n');

/** Lo que la validación no pudo abrir y hoy sí se lee (decisión 159.2):
 *  las fotos de las validaciones de antes del 02-12. */
export const ahoraSeLeen = (
  validacion: Pick<FilaDeAnalisis, 'no_leidos'>,
  piezas: PiezaDelSet[],
): string[] => {
  const siguenSinLeer = new Set(
    loQueCabe(loQueVaEnElZip(piezas)).noLeidos.map((n) => n.nombre),
  );
  const enElZip = new Set(loQueVaEnElZip(piezas).map((a) => a.nombre));
  return (validacion.no_leidos ?? [])
    .map((n) => n.nombre)
    .filter((n) => enElZip.has(n) && !siguenSinLeer.has(n));
};

/** Lo de la última validación que se muestra junto al veredicto. */
export type FilaDeValidacionLiviana = {
  id: number;
  estado: FilaDeAnalisis['estado'];
  creado_en: string;
  terminado_en: string | null;
  costo_usd: number | null;
  error: string | null;
  resumen: string | null;
  archivos_leidos: number;
  no_leidos: Array<{ nombre: string; motivo: string }>;
};

@Injectable()
export class ValidacionService {
  private clienteAnthropic: Anthropic | null = null;

  constructor(
    private readonly repo: ValidacionRepository,
    private readonly analisis: AnalisisRepository,
    private readonly adjuntos: AdjuntosRepository,
    private readonly oferente: OferenteRepository,
    private readonly oportunidades: OportunidadesRepository,
    /** Lo que va en el ZIP (decisión 83): es lo que se valida. */
    private readonly elSet: ElSetService,
    private readonly logger: PinoLogger,
    /** La memoria de la licitación (decisión 68). Opcional: las pruebas de
     *  antes no la traen y sin ella no hay nada aclarado. */
    @Optional() private readonly preguntas?: PreguntasRepository,
  ) {
    this.logger.setContext(ValidacionService.name);
  }

  /** El cliente se crea al primer uso; lee ANTHROPIC_API_KEY. */
  protected cliente(): Anthropic {
    if (!this.clienteAnthropic) {
      this.clienteAnthropic = new Anthropic({
        maxRetries: 3,
        timeout: 10 * 60 * 1000,
      });
    }
    return this.clienteAnthropic;
  }

  async ultima(companyId: number, oportunidadId: number) {
    await this.repo.abandonarAntesDe(companyId, oportunidadId, ENCENDIDO);
    return this.repo.ultimo(companyId, oportunidadId);
  }

  /** Pide la validación: responde al tiro con la fila "procesando" y sigue
   *  por detrás. Si ya había una en curso, devuelve esa. */
  async pedir(companyId: number, cuentaId: string, oportunidadId: number) {
    if (!process.env.ANTHROPIC_API_KEY?.trim()) {
      throw new BadRequestException('Falta la llave de Anthropic en el motor.');
    }
    const ficha = await this.oportunidades.ficha(companyId, oportunidadId);
    if (!ficha) throw new NotFoundException('No encontramos esa oportunidad.');

    const analisis = await this.analisis.ultimo(companyId, oportunidadId);
    if (analisis?.estado !== 'listo' || !analisis.resultado) {
      throw new BadRequestException(
        'Primero analiza las bases: la validación revisa su checklist.',
      );
    }
    const { requisitos, criterios, documentos } = delAnalisis(analisis);
    if (requisitos.length === 0) {
      throw new BadRequestException(
        'El análisis de las bases no trae requisitos que revisar.',
      );
    }

    const hoy = await this.loQueHayHoy(
      companyId,
      oportunidadId,
      analisis.id,
      ficha.proceso.fecha_cierre,
    );
    const { piezas, oferente, carpeta, aclarado, huella } = hoy;

    // Decisión 159: si nada cambió desde la última validación, el veredicto
    // es el mismo y no se le vuelve a preguntar a la IA (ni cambia de
    // opinión ni cuesta).
    await this.repo.abandonarAntesDe(companyId, oportunidadId, ENCENDIDO);
    const ultima = await this.repo.ultimo(companyId, oportunidadId);
    if (ultima?.estado === 'procesando') return ultima;
    if (
      ultima?.estado === 'listo' &&
      ultima.huella === huella &&
      ahoraSeLeen(ultima, piezas).length === 0
    ) {
      this.logger.info(
        `validación de la oportunidad ${oportunidadId}: nada cambió desde la ${ultima.id}, no se vuelve a pedir`,
      );
      return ultima;
    }
    const anteriorDeLaIA =
      ultima?.estado === 'listo'
        ? (ultima.resultado as unknown as ResultadoDeLaIA | null)
        : null;

    // Solo lo que va en el ZIP (decisión 90; Felipe: "debe leer solo el
    // zip y el zip se debe armar en función de lo que piden las bases").
    const enElZip = loQueVaEnElZip(piezas);
    // Lo que no cabe en un pedido ya no corta la validación: se avisa y se
    // revisa por su nombre.
    const { leibles, noLeidos } = loQueCabe(enElZip);
    if (leibles.length === 0 && carpeta.length === 0) {
      throw new BadRequestException(
        'Sube primero lo que vas a presentar (en "Mi postulación") o los documentos de la empresa (en "Mi empresa").',
      );
    }

    const fila = await this.repo.crear({
      company_id: companyId,
      oportunidad_id: oportunidadId,
      analisis_id: analisis.id,
      modelo: MODELO_OPUS,
      archivos: leibles.map((a) => ({
        nombre: a.nombre,
        carpeta: a.donde,
        ruta: a.ruta,
        bytes: a.bytes,
      })),
      no_leidos: noLeidos,
      pedido_por: await this.adjuntos.perfilDe(companyId, cuentaId),
      huella,
    });
    if (!fila) {
      const enCurso = await this.repo.ultimo(companyId, oportunidadId);
      if (enCurso) return enCurso;
      throw new BadRequestException('Ya hay una validación en curso.');
    }

    void this.ejecutar(companyId, fila.id, leibles, noLeidos, {
      codigo: ficha.codigo,
      nombre: ficha.proceso.nombre,
      organismo: ficha.proceso.organismo,
      fecha_cierre: ficha.proceso.fecha_cierre,
      hoy: hoyEnChile(),
      compra_agil: ficha.proceso.tipo === 'compra_agil',
      oferente,
      carpeta: carpeta.map((d) => ({
        tipo: d.tipo,
        nombre: d.nombre,
        vence: d.vence,
      })),
      zip: enElZip.map((a) => ({
        donde: a.donde,
        nombre: a.nombre,
        leido: leibles.includes(a),
      })),
      documentos,
      requisitos,
      // Decisión 95: en una compra ágil sin criterios, el de la ley.
      criterios: criteriosDeEvaluacion(criterios, ficha.proceso.tipo),
      aclarado,
      ...(anteriorDeLaIA?.requisitos?.length
        ? {
            anterior: {
              requisitos: anteriorDeLaIA.requisitos,
              cambios: cambiosEnElZip(
                ultima?.archivos ?? [],
                archivosDeLaHuella(piezas),
              ),
            },
          }
        : {}),
    });
    return fila;
  }

  /** Lo que hay hoy para validar, y su huella (decisión 159). */
  private async loQueHayHoy(
    companyId: number,
    oportunidadId: number,
    analisisId: number | null,
    fechaCierre: string | null,
  ) {
    const [piezas, oferente, carpeta, aclarado] = await Promise.all([
      this.elSet.piezas(companyId, oportunidadId),
      this.oferente.oferente(companyId),
      this.oferente.documentos(companyId),
      memoriaDeLaLicitacion(this.preguntas, companyId, oportunidadId, (m) =>
        this.logger.warn(m),
      ),
    ]);
    const huella = huellaDe({
      analisis_id: analisisId,
      fecha_cierre: fechaCierre,
      piezas,
      carpeta: carpeta.map((d) => ({
        tipo: d.tipo,
        nombre: d.nombre,
        vence: d.vence,
      })),
      oferente: oferente as unknown as Record<string, unknown> | null,
      aclarado,
    });
    return { piezas, oferente, carpeta, aclarado, huella };
  }

  /** «Validar todo» como se ve (decisión 159): una fila por requisito con
   *  un solo estado, los hechos exactos de hoy en la misma fila, y el
   *  cartel. La pantalla solo lo pinta. */
  async veredicto(
    companyId: number,
    oportunidadId: number,
  ): Promise<Veredicto & { validacion: FilaDeValidacionLiviana | null }> {
    await this.repo.abandonarAntesDe(companyId, oportunidadId, ENCENDIDO);
    const [ficha, analisis, ultima] = await Promise.all([
      this.oportunidades.ficha(companyId, oportunidadId),
      this.analisis.ultimo(companyId, oportunidadId),
      this.repo.ultimo(companyId, oportunidadId),
    ]);
    if (!ficha) throw new NotFoundException('No encontramos esa oportunidad.');
    const hoy = await this.loQueHayHoy(
      companyId,
      oportunidadId,
      analisis?.estado === 'listo' ? analisis.id : null,
      ficha.proceso.fecha_cierre,
    );
    const listo = ultima?.estado === 'listo' ? ultima : null;
    const enElZip = archivosDeLaHuella(hoy.piezas);
    const cambios = listo ? cambiosEnElZip(listo.archivos ?? [], enElZip) : [];
    // Las validaciones de antes de la 159 no tienen huella: están al día si
    // cada archivo que leyó sigue en el ZIP y nada de «Mi postulación» se
    // subió ni se editó después de que empezó a leer.
    // Decisión 159.2: si algo que la última no pudo abrir ahora sí se lee
    // (las fotos, desde el 02-12), está vieja aunque nada haya cambiado.
    const ahora = listo ? ahoraSeLeen(listo, hoy.piezas) : [];
    let vigente = false;
    if (ahora.length > 0) vigente = false;
    else if (listo?.huella) vigente = listo.huella === hoy.huella;
    else if (listo) {
      const nombres = new Set(enElZip.map((a) => a.nombre));
      const subidos = await this.adjuntos.listar(
        companyId,
        oportunidadId,
        'postulacion',
      );
      const desde = Date.parse(listo.creado_en);
      vigente =
        (listo.archivos ?? []).every((a) => nombres.has(a.nombre)) &&
        !subidos.some((a) => Date.parse(a.editado_en ?? a.creado_en) > desde);
    }
    const v = elVeredicto({
      estado: ultima?.estado ?? null,
      resultado: (listo?.resultado as unknown as ResultadoDeLaIA) ?? null,
      vigente,
      cambios:
        ahora.length > 0
          ? [
              `La última validación no pudo abrir ${ahora.length === 1 ? `«${ahora[0]}»` : `${ahora.length} archivos (${ahora.slice(0, 3).join(', ')}${ahora.length > 3 ? '…' : ''})`}; ahora sí se leen.`,
              ...cambios,
            ]
          : cambios.length > 0
            ? cambios
            : ['Cambiaron las bases, la carpeta o los datos de la empresa.'],
      piezas: hoy.piezas,
      leidos: (listo?.archivos ?? []).map((a) => a.nombre),
      noLeidos: listo?.no_leidos ?? [],
    });
    return {
      ...v,
      validacion: ultima
        ? {
            id: ultima.id,
            estado: ultima.estado,
            creado_en: ultima.creado_en,
            terminado_en: ultima.terminado_en,
            costo_usd: ultima.costo_usd,
            error: ultima.error,
            resumen:
              (listo?.resultado as { resumen?: string } | null)?.resumen ??
              null,
            archivos_leidos: ultima.archivos?.length ?? 0,
            no_leidos: ultima.no_leidos ?? [],
          }
        : null,
    };
  }

  /** Por detrás: baja lo que va en el ZIP, llama a Opus y guarda. Nunca
   *  lanza: lo que falle queda escrito en la fila. */
  async ejecutar(
    companyId: number,
    validacionId: number,
    leibles: ArchivoParaValidar[],
    noLeidos: NoLeido[],
    contexto: ContextoDeValidacion,
  ): Promise<void> {
    try {
      // Las fotos se miran como imágenes (decisión 159.2); lo demás, como
      // siempre.
      const descargar = (ruta: string) => this.repo.descargar(ruta);
      const documentos = await armarContenido(
        leibles.filter((a) => !esImagen(a.nombre)),
        descargar,
      );
      const fotos = await armarFotos(
        leibles.filter((a) => esImagen(a.nombre)),
        descargar,
      );
      const bloques = [...documentos.bloques, ...fotos.bloques];
      const sinAbrir = [...documentos.sinAbrir, ...fotos.sinAbrir];
      const noLeidosFinal = [...noLeidos, ...sinAbrir];
      const respuesta = await this.cliente().messages.parse({
        model: MODELO_OPUS,
        max_tokens: 16000,
        output_config: {
          effort: 'medium',
          format: jsonSchemaOutputFormat(ESQUEMA_DE_VALIDACION),
        },
        system:
          instruccionesDeValidacion(contexto) + loQueSabeLaCasa(companyId),
        messages: [
          {
            role: 'user',
            content: [
              ...bloques,
              ...(noLeidosFinal.length > 0
                ? [
                    {
                      type: 'text' as const,
                      text: loQueNoLeiste(noLeidosFinal),
                    },
                  ]
                : []),
              {
                type: 'text',
                text:
                  bloques.length > 0
                    ? 'Valida todo lo que va en el ZIP contra las bases.'
                    : 'La empresa todavía no subió documentos de la postulación: valida con la carpeta y marca lo demás como falta.',
              },
            ],
          },
        ],
      });
      const entrada = respuesta.usage.input_tokens ?? 0;
      const salida = respuesta.usage.output_tokens ?? 0;
      const costo = costoEnDolares(entrada, salida);
      if (!respuesta.parsed_output) {
        await this.repo.terminar(companyId, validacionId, {
          estado: 'error',
          no_leidos: noLeidosFinal,
          tokens_entrada: entrada,
          tokens_salida: salida,
          costo_usd: costo,
          error: `La IA no pudo validar (${respuesta.stop_reason ?? 'sin respuesta'}).`,
        });
        return;
      }
      await this.repo.terminar(companyId, validacionId, {
        estado: 'listo',
        resultado: respuesta.parsed_output as unknown as Record<
          string,
          unknown
        >,
        no_leidos: noLeidosFinal,
        tokens_entrada: entrada,
        tokens_salida: salida,
        costo_usd: costo,
      });
      this.logger.info(
        `validación ${validacionId} lista: ${entrada} tokens de entrada, ${salida} de salida, US$${costo}`,
      );
    } catch (error) {
      this.logger.warn(`validación ${validacionId}: ${mensajeDe(error)}`);
      await this.repo
        .terminar(companyId, validacionId, {
          estado: 'error',
          error: errorDeIA(error),
        })
        .catch((e) =>
          this.logger.error(
            `no pude anotar el error de la validación ${validacionId}: ${mensajeDe(e)}`,
          ),
        );
    }
  }
}
