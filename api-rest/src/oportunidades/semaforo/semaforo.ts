// EL SEMÁFORO QUE APRENDE (decisión 161 del doc 17: los pasos 3 y 4 de la
// decisión 113). Funciones puras, sin base ni IA.
//
// Paso 3, las lecciones semanales: una vez por semana la IA mira lo que la
// empresa hizo con cada color (`oportunidades_decisiones`, migración 175) y
// PROPONE lecciones concretas. La empresa las aprueba o las rechaza; solo
// las aprobadas se suman a las instrucciones de la lectura del semáforo
// (`instruccionesPara`), y lo abierto que nadie ha tocado se relee
// (decisión 19). Nada se deja de mostrar: solo cambian los colores.
//
// Paso 4, la medición: cada semana, cuántas verdes, amarillas y rojas se
// descartan, se estudian y se postulan. El 29-10, de cada 8 verdes que
// Felipe tocó, descartó 7.

import { DESCARTES_SIN_CULPA_DEL_COLOR } from '../decisiones/decisiones';
import { LECTURA_ACTUAL } from '../lectura/lectura.service';

export type Color = 'verde' | 'amarillo' | 'rojo';
export const COLORES: readonly Color[] = ['verde', 'amarillo', 'rojo'];

export type EstadoDeLeccion =
  | 'propuesta'
  | 'aprobada'
  | 'rechazada'
  | 'retirada';
export type Efecto = 'baja' | 'sube';

export type LeccionDelSemaforo = {
  id: number;
  company_id: number;
  semana: string;
  texto: string;
  porque: string;
  casos: string[];
  efecto: Efecto;
  estado: EstadoDeLeccion;
  decidida_en: string | null;
  creado_en: string;
};

// ------------------------------------------------------------
// Las semanas, en hora de Chile
// ------------------------------------------------------------
export const ZONA = 'America/Santiago';

/** La fecha (AAAA-MM-DD) de ese momento en Chile. */
export const diaEnChile = (momento: Date): string =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(momento);

const sumarDias = (dia: string, n: number): string => {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** El lunes (AAAA-MM-DD) de la semana de ese momento, en Chile. */
export const lunesDe = (momento: Date): string => {
  const dia = diaEnChile(momento);
  const semana = new Date(`${dia}T12:00:00Z`).getUTCDay(); // 0 = domingo
  return sumarDias(dia, -((semana + 6) % 7));
};

// ------------------------------------------------------------
// Paso 4: la medición semanal
// ------------------------------------------------------------
export type FilaDeDecision = {
  oportunidad_id: number;
  decision: string;
  semaforo: string | null;
  creado_en: string;
  /** El porqué de un descarte; desde la decisión 162, «fecha_ocupada» y
   *  «no_alcanzo» no cuentan como verde descartada. */
  motivo?: string | null;
};

/** Lo que se cuenta por color. «me_interesa» es el estado en_estudio. */
export type Cuenta = {
  descartadas: number;
  estudiadas: number;
  me_interesa: number;
  postuladas: number;
  ganadas: number;
};

export type SemanaMedida = {
  /** El lunes y el domingo de la semana. */
  desde: string;
  hasta: string;
  colores: Record<Color, Cuenta>;
  /** Las verdes que la empresa tocó (descartó, estudió, marcó, siguió o
   *  postuló) y cuántas de ellas descartó: si el verde acierta. */
  verdes_tocadas: number;
  verdes_descartadas: number;
};

const QUE_SE_CUENTA: Record<string, keyof Cuenta> = {
  descartada: 'descartadas',
  estudiada: 'estudiadas',
  en_estudio: 'me_interesa',
  postulada: 'postuladas',
  ganada: 'ganadas',
};
const TOCAR = new Set([
  'descartada',
  'estudiada',
  'en_estudio',
  'seguida',
  'postulada',
]);

const cuentaVacia = (): Cuenta => ({
  descartadas: 0,
  estudiadas: 0,
  me_interesa: 0,
  postuladas: 0,
  ganadas: 0,
});

const esColor = (s: string | null): s is Color =>
  s === 'verde' || s === 'amarillo' || s === 'rojo';

/**
 * Las últimas `semanas` semanas (la de hoy primero), con lo que se hizo con
 * cada color. Una oportunidad cuenta una vez por decisión y semana (si se
 * descartó, se recuperó y se volvió a descartar, es un descarte). El color
 * es el que tenía cuando se decidió, no el de hoy.
 */
export const medirPorSemana = (
  filas: readonly FilaDeDecision[],
  hoy: Date,
  semanas = 8,
): SemanaMedida[] => {
  const lunesDeHoy = lunesDe(hoy);
  const lista: SemanaMedida[] = Array.from({ length: semanas }, (_, i) => {
    const desde = sumarDias(lunesDeHoy, -7 * i);
    return {
      desde,
      hasta: sumarDias(desde, 6),
      colores: {
        verde: cuentaVacia(),
        amarillo: cuentaVacia(),
        rojo: cuentaVacia(),
      },
      verdes_tocadas: 0,
      verdes_descartadas: 0,
    };
  });
  const porLunes = new Map(lista.map((s) => [s.desde, s]));
  const vistas = new Set<string>();
  const tocadas = new Map<string, Set<number>>();
  const verdesDescartadas = new Map<string, Set<number>>();
  for (const f of filas) {
    if (!esColor(f.semaforo)) continue;
    const semana = porLunes.get(lunesDe(new Date(f.creado_en)));
    if (!semana) continue;
    const clave = `${semana.desde}:${f.oportunidad_id}:${f.decision}`;
    if (vistas.has(clave)) continue;
    vistas.add(clave);
    const campo = QUE_SE_CUENTA[f.decision];
    if (campo) semana.colores[f.semaforo][campo]++;
    if (f.semaforo === 'verde' && TOCAR.has(f.decision)) {
      const set = tocadas.get(semana.desde) ?? new Set<number>();
      set.add(f.oportunidad_id);
      tocadas.set(semana.desde, set);
      // Fecha ocupada o no se alcanzó: la verde acertó (decisión 162).
      if (
        f.decision === 'descartada' &&
        !DESCARTES_SIN_CULPA_DEL_COLOR.has(f.motivo ?? '')
      ) {
        const d = verdesDescartadas.get(semana.desde) ?? new Set<number>();
        d.add(f.oportunidad_id);
        verdesDescartadas.set(semana.desde, d);
      }
    }
  }
  for (const s of lista) {
    s.verdes_tocadas = tocadas.get(s.desde)?.size ?? 0;
    s.verdes_descartadas = verdesDescartadas.get(s.desde)?.size ?? 0;
  }
  return lista;
};

// ------------------------------------------------------------
// Paso 3: lo que lee la IA y lo que contesta
// ------------------------------------------------------------
/** Una oportunidad decidida, con lo que dijo la IA y lo que pasó. */
export type CasoParaLaIA = {
  codigo: string;
  tipo: string | null;
  nombre: string | null;
  monto: number | null;
  comprador: string | null;
  semaforo: string | null;
  razon: string | null;
  /** Las decisiones en orden: «estudiada», «descartada (muy_chica)»… */
  camino: string[];
};

/** Las decisiones de un período, juntas por oportunidad y en orden. */
export const casosDe = (
  filas: ReadonlyArray<
    FilaDeDecision & {
      codigo: string;
      razon: string | null;
      motivo: string | null;
      motivo_detalle?: string | null;
    }
  >,
  procesos: ReadonlyMap<
    string,
    {
      tipo: string | null;
      nombre: string | null;
      monto: number | null;
      comprador: string | null;
    }
  >,
): CasoParaLaIA[] => {
  const porCodigo = new Map<string, CasoParaLaIA>();
  const ordenadas = [...filas].sort((a, b) =>
    a.creado_en.localeCompare(b.creado_en),
  );
  for (const f of ordenadas) {
    const p = procesos.get(f.codigo);
    const caso = porCodigo.get(f.codigo) ?? {
      codigo: f.codigo,
      tipo: p?.tipo ?? null,
      nombre: p?.nombre ?? null,
      monto: p?.monto ?? null,
      comprador: p?.comprador ?? null,
      // El color y la razón de la primera decisión: lo que vio la empresa.
      semaforo: f.semaforo,
      razon: f.razon,
      camino: [],
    };
    // Con «Otro», la línea que escribió la empresa (decisión 162).
    const porque =
      f.motivo && f.motivo_detalle
        ? `${f.motivo}: ${recortar(f.motivo_detalle, 120)}`
        : f.motivo;
    caso.camino.push(porque ? `${f.decision} (${porque})` : f.decision);
    porCodigo.set(f.codigo, caso);
  }
  return [...porCodigo.values()];
};

const recortar = (t: string | null | undefined, max: number): string => {
  const s = (t ?? '').replace(/\s+/g, ' ').trim();
  return s.length > max ? `${s.slice(0, max)}…` : s;
};

const pesos = (n: number | null): string =>
  n ? `$${Math.round(n).toLocaleString('es-CL')}` : 'sin monto';

/** Una línea por caso, para el pedido. */
export const lineaDelCaso = (c: CasoParaLaIA): string =>
  [
    c.codigo,
    c.tipo === 'compra_agil' ? 'compra ágil' : 'licitación',
    pesos(c.monto),
    recortar(c.comprador, 80) || 'comprador sin dato',
    `«${recortar(c.nombre, 140)}»`,
    `IA: ${c.semaforo ?? 'sin color'} — ${recortar(c.razon, 220)}`,
    `la empresa: ${c.camino.join(' → ')}`,
  ].join(' | ');

/** Tope de lecciones por semana: pocas y claras. */
export const MAX_LECCIONES = 4;
/** Una lección se sostiene en al menos tantos casos del período. */
export const MIN_CASOS = 2;

export const INSTRUCCIONES_DE_LAS_LECCIONES = [
  'Eres el entrenador del semáforo de Oportunidades de Eventia. Una IA barata lee cada licitación o compra ágil de Mercado Público y la pinta: verde = alta probabilidad de que la empresa postule, amarillo = media, rojo = baja.',
  'Te paso lo que la empresa HIZO con cada oportunidad que tocó (descartar con su porqué, estudiar las bases, «Me interesa» = en_estudio, seguir, postular, ganar, perder), junto al color y la razón que dio la IA en ese momento.',
  'Tu trabajo: encontrar PATRONES en que el color no acertó y proponer lecciones concretas para que la IA pinte mejor. Por ejemplo: verdes que la empresa descarta una y otra vez por la misma razón (deberían bajar), o amarillas o rojas que estudia o postula (deberían subir).',
  '',
  'REGLAS',
  `- Como mucho ${MAX_LECCIONES} lecciones. Cada una debe sostenerse en al menos ${MIN_CASOS} casos de la lista (pon sus códigos exactos en «casos»). Si los datos no alcanzan para una lección clara, devuelve una lista vacía: es una respuesta válida y mejor que inventar.`,
  '- «texto»: la regla, en una o dos frases, escrita PARA LA IA QUE PINTA: general (por tipo de servicio, de comprador, de lugar o de monto), nunca con el nombre de una licitación ni de un comprador puntual. Debe decir qué color corresponde.',
  '- «porque»: una frase para la empresa, con los números de los casos (por ejemplo: «de 8 verdes de coffee servido en la oficina del comprador, descartaste 7 por No es lo mío»).',
  '- «efecto»: «baja» si la lección pinta más bajo; «sube» si pinta más alto.',
  '- Nada se deja de mostrar: las lecciones solo cambian el color, no esconden nada.',
  '- No repitas una lección ya aprobada, rechazada o propuesta sin decidir (te las paso). Si una aprobada choca con lo que pasó después, puedes proponer otra que la corrija.',
  '- El monto mínimo de la empresa ya pinta rojo lo que pide menos: no propongas otra regla de monto mínimo.',
  '- «descartada (no_alcanzo)» (cerró sin que la empresa alcanzara a postular) y «descartada (fecha_ocupada)» (la empresa ya tenía otro evento ese día) NO dicen que el color estuviera mal: la oportunidad calzaba. No propongas lecciones con ellas.',
  '- «descartada (no_me_conviene)» es que la empresa no la ve rentable o atractiva; «descartada (otro: …)» trae lo que escribió la empresa.',
  '- Escribe en español de Chile, simple, sin jerga.',
].join('\n');

export const ESQUEMA_DE_LAS_LECCIONES = {
  type: 'object',
  properties: {
    lecciones: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          texto: { type: 'string' },
          porque: { type: 'string' },
          casos: { type: 'array', items: { type: 'string' } },
          efecto: { type: 'string', enum: ['baja', 'sube'] },
        },
        required: ['texto', 'porque', 'casos', 'efecto'],
        additionalProperties: false,
      },
    },
  },
  required: ['lecciones'],
  additionalProperties: false,
} as const;

export type LeccionPropuesta = {
  texto: string;
  porque: string;
  casos: string[];
  efecto: Efecto;
};

/** El pedido de la semana: la medición, lo que ya se decidió y los casos. */
export const pedidoDeLaSemana = (opciones: {
  casos: readonly CasoParaLaIA[];
  semanas: readonly SemanaMedida[];
  aprobadas: readonly string[];
  rechazadas: readonly string[];
  pendientes: readonly string[];
  montoMinimo: number | null;
}): string => {
  const medicion = opciones.semanas
    .filter((s) =>
      COLORES.some((c) => Object.values(s.colores[c]).some((n) => n > 0)),
    )
    .map((s) => {
      const c = (color: Color) => {
        const x = s.colores[color];
        return `${color}: ${x.descartadas} descartadas, ${x.estudiadas} estudiadas, ${x.me_interesa} me interesa, ${x.postuladas} postuladas`;
      };
      return `- Semana del ${s.desde}: ${COLORES.map(c).join('; ')}. Verdes tocadas ${s.verdes_tocadas}, descartadas ${s.verdes_descartadas}.`;
    });
  const lista = (titulo: string, l: readonly string[]) => [
    titulo,
    ...(l.length > 0 ? l.map((t) => `- ${t}`) : ['(ninguna)']),
  ];
  return [
    `MONTO MÍNIMO DE LA EMPRESA: ${opciones.montoMinimo ? pesos(opciones.montoMinimo) : 'sin mínimo'}`,
    '',
    'LA MEDICIÓN POR SEMANA',
    ...(medicion.length > 0 ? medicion : ['(sin decisiones)']),
    '',
    ...lista(
      'LECCIONES YA APROBADAS (ya están en la lectura)',
      opciones.aprobadas,
    ),
    '',
    ...lista('LECCIONES YA RECHAZADAS (no las repitas)', opciones.rechazadas),
    '',
    ...lista(
      'LECCIONES YA PROPUESTAS QUE LA EMPRESA AÚN NO DECIDE (no las repitas)',
      opciones.pendientes,
    ),
    '',
    `LOS CASOS (${opciones.casos.length}), uno por línea: código | tipo | monto | comprador | nombre | lo que dijo la IA | lo que hizo la empresa`,
    ...opciones.casos.map(lineaDelCaso),
  ].join('\n');
};

/** Lo que contestó la IA, revisado: sin texto, sin porqué o con menos de
 *  MIN_CASOS códigos reales, no va. Los códigos que no están en la lista
 *  se botan. */
export const leccionesValidas = (
  salida: unknown,
  codigos: ReadonlySet<string>,
): LeccionPropuesta[] => {
  const lecciones = (salida as { lecciones?: unknown } | null)?.lecciones;
  if (!Array.isArray(lecciones)) return [];
  const validas: LeccionPropuesta[] = [];
  for (const l of lecciones as Array<Record<string, unknown>>) {
    const texto = typeof l?.texto === 'string' ? l.texto.trim() : '';
    const porque = typeof l?.porque === 'string' ? l.porque.trim() : '';
    const casos = [
      ...new Set(
        (Array.isArray(l?.casos) ? l.casos : [])
          .filter((c): c is string => typeof c === 'string')
          .map((c) => c.trim())
          .filter((c) => codigos.has(c)),
      ),
    ];
    const efecto: Efecto = l?.efecto === 'sube' ? 'sube' : 'baja';
    if (!texto || !porque || casos.length < MIN_CASOS) continue;
    validas.push({ texto, porque, casos, efecto });
    if (validas.length >= MAX_LECCIONES) break;
  }
  return validas;
};

// ------------------------------------------------------------
// Las aprobadas, en la memoria del motor
// ------------------------------------------------------------
// Como las lecciones de BelIA (cerebro/lecciones.ts): las trae
// `SemaforoService` al arrancar, cada 5 minutos y apenas una cambia, para
// que el radar no vaya a la base por cada lectura. Si la base no responde,
// el semáforo sigue con sus reglas de siempre.
const aprobadas = new Map<number, Array<{ id: number; texto: string }>>();

export const guardarAprobadasDelSemaforo = (
  porEmpresa: Map<number, Array<{ id: number; texto: string }>>,
): void => {
  aprobadas.clear();
  for (const [empresa, lista] of porEmpresa) {
    aprobadas.set(
      empresa,
      [...lista].sort((a, b) => a.id - b.id),
    );
  }
};

/** Los textos de las aprobadas de una empresa, de la más vieja a la nueva. */
export const leccionesDelSemaforo = (empresa: number): string[] =>
  (aprobadas.get(empresa) ?? []).map((l) => l.texto);

/** Con qué se lee hoy para esa empresa: las reglas y sus lecciones
 *  aprobadas. Si cambian las aprobadas, cambia este texto y lo abierto que
 *  nadie ha tocado se relee en la pasada siguiente (decisión 19). Sin
 *  lecciones es LECTURA_ACTUAL, igual que antes. */
export const lecturaActualDe = (empresa: number): string => {
  const lista = aprobadas.get(empresa) ?? [];
  return lista.length > 0
    ? `${LECTURA_ACTUAL}, lecciones ${lista.map((l) => l.id).join('-')}`
    : LECTURA_ACTUAL;
};
