import Anthropic, { toFile } from '@anthropic-ai/sdk';
import { errorDeIA, MODELO_OPUS, type UsoDeTokens } from '../analisis/comun';

// EL TALLER DE WORD DE LA IA (doc 17, sprint 3, paso 4). Lo decidido el
// 17-10: "el Word original, con ejecución de código".
//
// Claude trabaja en un contenedor de Anthropic, sin internet, con ejecución
// de código y la habilidad de Word de Anthropic (docx). Recibe los archivos
// por la Files API (un bloque `container_upload` por archivo), los edita con
// Python y deja lo que entrega en $OUTPUT_DIR, desde donde la API lo
// devuelve como `file_id`. Cada archivo se baja al tiro y después se borra
// de Anthropic, lo subido y lo entregado. Lo que queda dentro del
// contenedor se borra solo a los 30 días.
//
// La ejecución de código, la Files API y las habilidades ya son estables
// (SDK 0.135). El cómputo del contenedor se cobra aparte de los tokens, con
// 1.550 horas gratis al mes por organización. El único encabezado beta es
// el de la limpieza de memoria (`LIMPIEZA_DE_MEMORIA`, 30-11).

export const HABILIDAD_DE_WORD = {
  type: 'anthropic',
  skill_id: 'docx',
  version: 'latest',
} as const;

/** La habilidad de PDF de Anthropic (18-10): para mirar las páginas de un
 *  formulario en PDF (también escaneado) y sacarle el logo, cuando hay que
 *  reescribirlo en Word. */
export const HABILIDAD_DE_PDF = {
  type: 'anthropic',
  skill_id: 'pdf',
  version: 'latest',
} as const;

export type Habilidad = typeof HABILIDAD_DE_WORD | typeof HABILIDAD_DE_PDF;

export const EJECUCION_DE_CODIGO = {
  type: 'code_execution_20250825',
  name: 'code_execution',
} as const;

/** La limpieza de memoria (30-11-2026, context editing de Anthropic, en
 *  beta). Cada vuelta del taller arrastra todo lo anterior: el código que
 *  escribió la IA y lo que imprimió. En la 3567-50-LE26 (Florida), con un
 *  PDF de solo 4 páginas, el pedido llegó a 1.046.195 tokens y la API lo
 *  rechazó (*"prompt is too long"*); en la pantalla salía «Son demasiadas
 *  páginas», que no era. Con esto, cuando el pedido pasa de `disparo`
 *  tokens, la API borra los resultados de código más viejos (y el código
 *  mismo: los archivos siguen en el contenedor) y deja los últimos. No se
 *  borran los documentos ni las instrucciones. */
export const BETA_DE_LIMPIEZA = 'context-management-2025-06-27';
export const limpiezaDeMemoria = (disparo: number, quedan: number) => ({
  edits: [
    {
      type: 'clear_tool_uses_20250919' as const,
      trigger: { type: 'input_tokens' as const, value: disparo },
      keep: { type: 'tool_uses' as const, value: quedan },
      clear_at_least: { type: 'input_tokens' as const, value: 50_000 },
      clear_tool_inputs: true,
    },
  ],
});
/** Lo normal: limpiar al pasar 400.000 tokens (de 1.000.000) y dejar las
 *  últimas 6 ejecuciones. */
export const LIMPIEZA_DE_MEMORIA = limpiezaDeMemoria(400_000, 6);
/** Si igual se pasó, el segundo intento parte de cero y limpia antes. */
export const LIMPIEZA_ESTRICTA = limpiezaDeMemoria(150_000, 3);

/** La API rechazó el pedido por largo (el tope de 1.000.000 tokens). */
export const esPedidoMuyLargo = (error: unknown): boolean =>
  error instanceof Anthropic.BadRequestError &&
  /prompt is too long/i.test(error.message);

/** La falla del taller, en palabras de la casa. Aquí «prompt is too long»
 *  no son las páginas (al taller le llegan solo las de los formularios): es
 *  el trabajo de la IA que se alargó aun con la limpieza y el segundo
 *  intento. Antes decía «Son demasiadas páginas… deja solo lo principal»
 *  y Felipe borraba archivos que no tenían la culpa (30-11). */
export const errorDelTaller = (error: unknown): string =>
  esPedidoMuyLargo(error)
    ? 'El trabajo de la IA se alargó demasiado y se cortó, aun después de limpiar su memoria: vuelve a intentar.'
    : errorDeIA(error, 'No se pudo terminar el trabajo');

/** Un trabajo largo se pausa (`pause_turn`) y se retoma en el mismo
 *  contenedor. Más vueltas que esto ya no es normal. */
export const MAX_REANUDACIONES = 8;

export type ArchivoParaElTaller = {
  nombre: string;
  datos: Buffer;
  tipo: string;
  /** Un PDF que la IA tiene que MIRAR (18-10: los formularios escaneados
   *  del Día del Profesor no traían ni una letra de texto): además de
   *  montarlo en el contenedor, va como documento en el mensaje, y así lo
   *  lee página por página con la vista, como el análisis de las bases. */
  verComoDocumento?: boolean;
};
export type ArchivoDelTaller = { nombre: string; datos: Buffer };

export type PedidoAlTaller = {
  /** Sin decirlo, Opus 5.5 (el modelo por tarea vive en comun.ts). */
  modelo?: string;
  sistema: string;
  texto: string;
  archivos: ArchivoParaElTaller[];
  esfuerzo?: 'low' | 'medium' | 'high';
  maxTokens?: number;
  /** Sin decirlo, solo la de Word. */
  habilidades?: readonly Habilidad[];
};

export type ResultadoDelTaller = {
  /** Lo que dejó en $OUTPUT_DIR, por nombre (si entregó dos veces el mismo,
   *  vale el último). */
  archivos: ArchivoDelTaller[];
  /** Lo último que escribió, por si no dejó el informe. */
  texto: string;
  uso: UsoDeTokens;
  /** Por qué terminó: end_turn, max_tokens, refusal… */
  motivo: string | null;
};

/** Los `file_id` de lo que la IA dejó en $OUTPUT_DIR, en orden. */
export const archivosEntregados = (
  contenido: Anthropic.Beta.BetaContentBlock[],
): string[] => {
  const ids: string[] = [];
  for (const b of contenido) {
    if (
      b.type === 'bash_code_execution_tool_result' &&
      b.content.type === 'bash_code_execution_result'
    ) {
      ids.push(...b.content.content.map((s) => s.file_id));
    } else if (
      b.type === 'code_execution_tool_result' &&
      b.content.type !== 'code_execution_tool_result_error'
    ) {
      ids.push(...b.content.content.map((s) => s.file_id));
    }
  }
  return ids;
};

const textoDe = (contenido: Anthropic.Beta.BetaContentBlock[]): string =>
  contenido
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('\n')
    .trim();

const sumar = (uso: UsoDeTokens, u: Anthropic.Beta.BetaUsage) => {
  uso.entrada += u.input_tokens ?? 0;
  uso.salida += u.output_tokens ?? 0;
  uso.cacheEscrita += u.cache_creation_input_tokens ?? 0;
  uso.cacheLeida += u.cache_read_input_tokens ?? 0;
};

/** Manda el trabajo al taller y trae lo que entregó. Lanza si falla la API
 *  (lo traduce quien llama, con `errorDeIA`). Si el pedido se pasa del tope
 *  aun con la limpieza, lo intenta una vez más desde cero, con la limpieza
 *  estricta (30-11). */
export async function trabajarEnElTaller(
  cliente: Anthropic,
  pedido: PedidoAlTaller,
): Promise<ResultadoDelTaller> {
  const subidos: string[] = [];
  const entregados: string[] = [];
  try {
    for (const a of pedido.archivos) {
      const subido = await cliente.files.upload({
        file: await toFile(a.datos, a.nombre, { type: a.tipo }),
      });
      subidos.push(subido.id);
    }
    try {
      return await trabajar(
        cliente,
        pedido,
        subidos,
        entregados,
        LIMPIEZA_DE_MEMORIA,
      );
    } catch (error) {
      if (!esPedidoMuyLargo(error)) throw error;
      return await trabajar(
        cliente,
        pedido,
        subidos,
        entregados,
        LIMPIEZA_ESTRICTA,
      );
    }
  } finally {
    // Nada de la empresa se queda en Anthropic: ni lo que se subió ni lo
    // que entregó. Si un borrado falla, no detiene el trabajo.
    await Promise.allSettled(
      [...subidos, ...entregados].map((id) => cliente.files.delete(id)),
    );
  }
}

/** Una pasada por el taller, en un contenedor nuevo, con lo ya subido.
 *  Anota en `entregados` cada archivo que deja la IA (para borrarlo). */
async function trabajar(
  cliente: Anthropic,
  pedido: PedidoAlTaller,
  subidos: string[],
  entregados: string[],
  limpieza: ReturnType<typeof limpiezaDeMemoria>,
): Promise<ResultadoDelTaller> {
  const deEstaPasada: string[] = [];
  const mensajes: Anthropic.Beta.BetaMessageParam[] = [
    {
      role: 'user',
      content: [
        ...subidos.map(
          (id): Anthropic.Beta.BetaContainerUploadBlockParam => ({
            type: 'container_upload',
            file_id: id,
          }),
        ),
        ...pedido.archivos.flatMap(
          (a, i): Anthropic.Beta.BetaRequestDocumentBlock[] =>
            a.verComoDocumento
              ? [
                  {
                    type: 'document',
                    source: { type: 'file', file_id: subidos[i] },
                    title: a.nombre,
                  },
                ]
              : [],
        ),
        { type: 'text', text: pedido.texto },
      ],
    },
  ];
  const uso: UsoDeTokens = {
    entrada: 0,
    salida: 0,
    cacheEscrita: 0,
    cacheLeida: 0,
  };
  let contenedor: string | undefined;
  let respuesta: Anthropic.Beta.BetaMessage | null = null;
  for (let vuelta = 0; vuelta <= MAX_REANUDACIONES; vuelta++) {
    respuesta = await cliente.beta.messages
      .stream({
        betas: [BETA_DE_LIMPIEZA],
        context_management: limpieza,
        model: pedido.modelo ?? MODELO_OPUS,
        max_tokens: pedido.maxTokens ?? 32_000,
        output_config: { effort: pedido.esfuerzo ?? 'medium' },
        // La caché que se corre sola: cada vuelta lee lo anterior a un
        // décimo del precio.
        cache_control: { type: 'ephemeral' },
        system: pedido.sistema,
        container: {
          ...(contenedor ? { id: contenedor } : {}),
          skills: [...(pedido.habilidades ?? [HABILIDAD_DE_WORD])],
        },
        tools: [EJECUCION_DE_CODIGO],
        messages: mensajes,
      })
      .finalMessage();
    sumar(uso, respuesta.usage);
    contenedor = respuesta.container?.id ?? contenedor;
    const nuevos = archivosEntregados(respuesta.content);
    entregados.push(...nuevos);
    deEstaPasada.push(...nuevos);
    if (respuesta.stop_reason !== 'pause_turn') break;
    // Se pausó a la mitad: se le devuelve lo que llevaba, tal cual, y
    // sigue en el mismo contenedor.
    mensajes.push({
      role: 'assistant',
      content:
        respuesta.content as unknown as Anthropic.Beta.BetaContentBlockParam[],
    });
  }

  const porNombre = new Map<string, Buffer>();
  for (const id of deEstaPasada) {
    const [datos, descarga] = await Promise.all([
      cliente.files.retrieveMetadata(id),
      cliente.files.download(id),
    ]);
    porNombre.set(datos.filename, Buffer.from(await descarga.arrayBuffer()));
  }
  return {
    archivos: [...porNombre].map(([nombre, datos]) => ({ nombre, datos })),
    texto: respuesta ? textoDe(respuesta.content) : '',
    uso,
    motivo: respuesta?.stop_reason ?? null,
  };
}
