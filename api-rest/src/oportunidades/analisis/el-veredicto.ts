import { createHash } from 'node:crypto';
import type { PiezaDelSet } from '../postulacion/el-set';
import {
  archivosEnElZip,
  type HechoDelArmado,
} from '../postulacion/hechos-del-armado';

// EL VEREDICTO DE «VALIDAR TODO» (decisión 159 del doc 17, 02-12). Felipe,
// después de cuatro parches sobre el aviso falso del OS10 de la 1532886-7:
// "¿podemos dejar de hacer parche sobre parche sobre parche?" y "que el
// validador siempre sea con IA para que lea bien (…) y rearmar en un nuevo
// set de reglas ordenado y bien hecho".
//
// Una sola regla, en un solo lugar, y la pantalla solo pinta:
//
// 1. UN SOLO JUEZ DEL CONTENIDO: la IA, que lee cada archivo del ZIP. La
//    búsqueda por el nombre del archivo ya no decide nada (salió la lista
//    sin IA del paso 3, la 151, la 158 y su 158.1).
// 2. LOS HECHOS EXACTOS, SIN IA, EN LA MISMA FILA: lo que el armado del ZIP
//    ya sabe sin leer (el formulario sin firma, el documento de «Mi
//    empresa» vencido al cierre, el firmado con otro precio, el que se hizo
//    antes de la última oferta). Son de hoy, siempre: no envejecen.
// 3. EL VEREDICTO GUARDADO: la huella de lo que se validó (las bases, cada
//    archivo del ZIP, la carpeta, los datos de la empresa y lo aclarado).
//    Si no cambió, «Validar todo» devuelve el mismo veredicto sin llamar a
//    la IA; si cambió, el veredicto de antes se muestra como viejo.
// 4. POCOS ESTADOS Y UNA SOLA PRECEDENCIA (abajo, `ORDEN`), y el cartel de
//    arriba sale de esos estados y de nada más.

/** Los estados de una fila, de peor a mejor: manda el de más arriba. */
export const ORDEN = [
  'falta',
  'vencido',
  'firmar',
  'corregir',
  /** La IA no pudo abrir el archivo (decisión 159.2): no opina de él, y
   *  sin leerlo no hay luz verde. */
  'sin_leer',
  'revisar',
  'listo',
  'pendiente',
] as const;
export type EstadoDeLaFila = (typeof ORDEN)[number];

/** Lo que deja fuera la oferta: con uno de estos, todavía no. */
export const ROJOS: ReadonlySet<EstadoDeLaFila> = new Set([
  'falta',
  'vencido',
  'firmar',
  'corregir',
]);

export type FilaDelVeredicto = {
  /** El requisito de las bases, o el archivo, o vacío (un aviso suelto). */
  que: string;
  estado: EstadoDeLaFila;
  /** Lo que hay que hacer, en una o más frases. */
  detalle: string[];
  /** El archivo donde lo encontró la IA (vacío si no lo encontró). */
  donde: string;
  /** Si sale de la IA, que puede quedar vieja, o de un hecho exacto. */
  de: 'ia' | 'hecho';
};

export type CartelDelVeredicto =
  | 'validando'
  | 'sin_validar'
  | 'no'
  /** Nada falta, pero la IA no pudo leer algo del ZIP (decisión 159.2). */
  | 'sin_leer'
  | 'vieja'
  | 'avisos'
  | 'listo';

export type Veredicto = {
  cartel: CartelDelVeredicto;
  filas: FilaDelVeredicto[];
  /** ¿La última validación leyó lo que hay hoy? */
  vigente: boolean;
  /** Lo que cambió desde la última validación, para decirlo. */
  cambios: string[];
  /** Cuántos documentos del ZIP leyó entera la última validación, contra
   *  cuántos lleva (los mismos «N documentos» de la pantalla; un documento
   *  se cuenta leído si se abrió él y todo lo que lleva adentro). */
  lectura: { leidos: number; de: number };
};

/** Lo que dijo la IA (el esquema de `validacion.service.ts`). */
export type ResultadoDeLaIA = {
  resumen?: string;
  listo?: string;
  requisitos: Array<{
    que: string;
    estado: 'cumple' | 'falta' | 'vencido' | 'revisar';
    donde: string;
    observacion: string;
    gravedad?: 'grave' | 'menor';
  }>;
  otros_graves?: string[];
  otros_problemas?: string[];
};

const peor = (a: EstadoDeLaFila, b: EstadoDeLaFila): EstadoDeLaFila =>
  ORDEN.indexOf(a) <= ORDEN.indexOf(b) ? a : b;

/** Lo que dijo la IA de un requisito, en un estado. La gravedad la pone
 *  la IA con la regla objetiva del validador (decisiones 85, 105 y 155):
 *  lo menor nunca es rojo. Las validaciones de antes de la 85 no la traen:
 *  ahí, lo que no cumple es grave salvo «revisar». */
export const estadoDeLaIA = (
  q: ResultadoDeLaIA['requisitos'][number],
): EstadoDeLaFila => {
  if (q.estado === 'cumple') return 'listo';
  const grave = q.gravedad ? q.gravedad === 'grave' : q.estado !== 'revisar';
  if (!grave) return 'revisar';
  if (q.estado === 'falta') return 'falta';
  if (q.estado === 'vencido') return 'vencido';
  return 'corregir';
};

/** Cada hecho del armado del ZIP, con su estado y lo que hay que hacer
 *  (decisión 159.1, 02-12): una sola tabla, por el tipo que le pone el
 *  armado, nunca por el texto. Lo informativo (null) no cambia el estado,
 *  ni el contador, ni el cartel: en la 23433, «con sus 10 respaldos
 *  adentro» bajaba a «Corregir» el Formulario N°3 que la IA dio por
 *  cumplido. */
export const LO_QUE_DICE_EL_HECHO: Readonly<
  Record<
    HechoDelArmado['tipo'],
    { estado: EstadoDeLaFila; hacer: string } | null
  >
> = {
  sin_firma: { estado: 'firmar', hacer: 'Va sin firma: usa «Firmar».' },
  vencido: {
    estado: 'vencido',
    hacer: 'En «Mi empresa» vence antes del cierre: sube uno vigente.',
  },
  otro_precio: {
    estado: 'corregir',
    hacer:
      'Está firmado con otro precio: bórralo y vuelve a armar la postulación.',
  },
  antes_de_la_oferta: {
    estado: 'corregir',
    hacer: 'Se hizo antes de la última oferta: vuelve a generarlo.',
  },
  respaldos_adentro: null,
  no_la_pide: null,
};

/** El nombre con que la IA lo puede nombrar: el archivo, o el Word del que
 *  salió el firmado. */
const nombresDe = (p: PiezaDelSet): string[] =>
  [p.nombre, p.texto?.nombre].filter((n): n is string => Boolean(n));

/** Lo que entra a la huella: si algo de esto cambia, el veredicto se
 *  vuelve a pedir. */
export type LoQueSeValida = {
  analisis_id: number | null;
  fecha_cierre: string | null;
  piezas: ReadonlyArray<PiezaDelSet>;
  carpeta: ReadonlyArray<{
    tipo: string;
    nombre: string;
    vence: string | null;
  }>;
  oferente: Record<string, unknown> | null;
  aclarado: ReadonlyArray<{ pregunta: string; respuesta: string }>;
};

/** Cada archivo del ZIP con lo que lo identifica: su ruta cambia al
 *  editarlo, firmarlo o reemplazarlo. */
export const archivosDeLaHuella = (
  piezas: ReadonlyArray<PiezaDelSet>,
): Array<{ nombre: string; ruta: string; bytes: number }> =>
  piezas
    .flatMap((p) => [
      { nombre: p.nombre, ruta: p.ruta, bytes: p.bytes },
      ...(p.adjuntos ?? []).map((a) => ({
        nombre: a.nombre,
        ruta: a.ruta,
        bytes: a.bytes,
      })),
    ])
    .sort((a, b) => a.ruta.localeCompare(b.ruta));

export const huellaDe = (v: LoQueSeValida): string =>
  createHash('sha256')
    .update(
      JSON.stringify({
        analisis: v.analisis_id,
        cierre: v.fecha_cierre,
        zip: archivosDeLaHuella(v.piezas).map((a) => [a.ruta, a.bytes]),
        carpetas: v.piezas.map((p) => [p.nombre, [...p.carpetas].sort()]),
        carpeta: [...v.carpeta]
          .map((d) => [d.tipo, d.nombre, d.vence])
          .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
        oferente: v.oferente
          ? Object.keys(v.oferente)
              .sort()
              .map((k) => [k, v.oferente?.[k] ?? null])
          : null,
        aclarado: v.aclarado.map((a) => [a.pregunta, a.respuesta]),
      }),
    )
    .digest('hex');

/** Lo que cambió en el ZIP entre lo que leyó la validación y hoy. */
export const cambiosEnElZip = (
  antes: ReadonlyArray<{ nombre: string; ruta?: string; bytes?: number }>,
  hoy: ReadonlyArray<{ nombre: string; ruta: string; bytes: number }>,
): string[] => {
  const clave = (a: { ruta?: string; bytes?: number }) =>
    `${a.ruta}|${a.bytes}`;
  const deAntes = new Set(antes.map(clave));
  const nombresDeAntes = new Set(antes.map((a) => a.nombre));
  const nombresDeHoy = new Set(hoy.map((a) => a.nombre));
  return [
    ...hoy
      .filter((a) => !deAntes.has(clave(a)))
      .map((a) =>
        nombresDeAntes.has(a.nombre)
          ? `Cambió «${a.nombre}».`
          : `Se agregó «${a.nombre}».`,
      ),
    ...antes
      .filter((a) => !nombresDeHoy.has(a.nombre))
      .map((a) => `Se quitó «${a.nombre}».`),
  ].filter((t, i, todos) => todos.indexOf(t) === i);
};

/** El veredicto, calculado: una fila por requisito que dijo la IA (en su
 *  orden, que es el del checklist de las bases), cada hecho exacto en la
 *  fila del archivo que nombra la IA (o en una propia si no lo nombra),
 *  los avisos sueltos al final, y lo peor primero. */
export const elVeredicto = (e: {
  estado: 'procesando' | 'listo' | 'error' | null;
  resultado: ResultadoDeLaIA | null;
  vigente: boolean;
  cambios: string[];
  piezas: ReadonlyArray<PiezaDelSet>;
  /** Lo que la última validación abrió y lo que no, por nombre. */
  leidos?: ReadonlyArray<string>;
  noLeidos?: ReadonlyArray<{ nombre: string; motivo: string }>;
}): Veredicto => {
  const filas: FilaDelVeredicto[] = [];
  const r = e.estado === 'listo' ? e.resultado : null;
  const abiertos = new Set(r ? (e.leidos ?? []) : []);
  const sinAbrir = new Map(
    (r ? (e.noLeidos ?? []) : []).map((n) => [n.nombre, n.motivo]),
  );
  // Los archivos de cada pieza del ZIP: el suyo y lo que va dentro de su
  // PDF (los respaldos, las fotos del recinto).
  const archivosDe = (p: PiezaDelSet): string[] => [
    ...(p.ruta ? [p.nombre] : []),
    ...(p.adjuntos ?? []).map((a) => a.nombre),
  ];
  for (const q of r?.requisitos ?? []) {
    filas.push({
      que: q.que,
      estado: estadoDeLaIA(q),
      detalle: q.observacion?.trim() ? [q.observacion.trim()] : [],
      donde: q.donde?.trim() ?? '',
      de: 'ia',
    });
  }
  for (const o of r?.otros_graves ?? []) {
    filas.push({
      que: '',
      estado: 'corregir',
      detalle: [o],
      donde: '',
      de: 'ia',
    });
  }
  for (const o of r?.otros_problemas ?? []) {
    filas.push({
      que: '',
      estado: 'revisar',
      detalle: [o],
      donde: '',
      de: 'ia',
    });
  }

  // Lo que la IA no pudo abrir (decisión 159.2): la fila que lo nombra no
  // lleva su opinión sino «No se pudo leer»; si ninguna lo nombra, una
  // fila propia. Nunca se juzga por el nombre del archivo.
  for (const p of e.piezas) {
    const cerrados = archivosDe(p).filter((n) => sinAbrir.has(n));
    if (cerrados.length === 0) continue;
    const detalle = [
      `No se pudo leer ${cerrados.length === 1 ? `«${cerrados[0]}»` : `${cerrados.length} archivos de «${p.nombre}»`}: ${sinAbrir.get(cerrados[0])}. La IA no opina de lo que no abrió.`,
    ];
    const nombres = [p.nombre, ...cerrados];
    const suyas = filas.filter(
      (f) =>
        f.de === 'ia' && f.donde && nombres.some((n) => f.donde.includes(n)),
    );
    for (const f of suyas) {
      f.estado = peor(f.estado, 'sin_leer');
      f.detalle = detalle;
    }
    if (suyas.length === 0) {
      filas.push({
        que: p.nombre,
        estado: 'sin_leer',
        detalle,
        donde: p.nombre,
        de: 'ia',
      });
    }
  }

  // Los hechos exactos: en la fila donde la IA nombró ese archivo, si la
  // hay y la validación está al día; si no, en una fila propia.
  for (const p of e.piezas) {
    const problemas = (p.hechos ?? []).flatMap((h) => {
      const dice = LO_QUE_DICE_EL_HECHO[h.tipo];
      return dice ? [dice] : [];
    });
    if (problemas.length === 0) continue;
    // Lo general de «4. Otros» va aunque las bases no lo pidan: vencido,
    // es un aviso y no deja fuera la oferta (decisión 155).
    const soloOtros = p.carpetas.every((c) => c === 'otros');
    const estado = problemas
      .map((d) =>
        d.estado === 'vencido' && soloOtros ? ('revisar' as const) : d.estado,
      )
      .reduce(peor);
    const detalle = problemas.map((d) => d.hacer);
    const suya = e.vigente
      ? filas.find(
          (f) =>
            f.de === 'ia' &&
            f.que &&
            f.donde &&
            nombresDe(p).some((n) => f.donde.includes(n)),
        )
      : undefined;
    if (suya) {
      suya.estado = peor(suya.estado, estado);
      suya.detalle.push(...detalle.filter((d) => !suya.detalle.includes(d)));
    } else {
      filas.push({
        que: p.nombre,
        estado,
        detalle,
        donde: p.nombre,
        de: 'hecho',
      });
    }
  }

  const enOrden = filas
    .map((f, i) => ({ f, i }))
    .sort(
      (a, b) =>
        ORDEN.indexOf(a.f.estado) - ORDEN.indexOf(b.f.estado) || a.i - b.i,
    )
    .map(({ f }) => f);

  // El cartel, de los estados y de nada más: un rojo de hoy (un hecho, o
  // la IA al día) manda; si no, una validación vieja pide validar; si no,
  // verde, con avisos si queda algo en amarillo.
  const rojoDeHoy = enOrden.some(
    (f) => ROJOS.has(f.estado) && (f.de === 'hecho' || e.vigente),
  );
  const cartel: CartelDelVeredicto =
    e.estado === 'procesando'
      ? 'validando'
      : rojoDeHoy
        ? 'no'
        : !r
          ? 'sin_validar'
          : !e.vigente
            ? 'vieja'
            : enOrden.some((f) => f.estado === 'sin_leer')
              ? 'sin_leer'
              : enOrden.some((f) => f.estado === 'revisar')
                ? 'avisos'
                : 'listo';

  return {
    cartel,
    filas: enOrden,
    vigente: e.vigente,
    cambios: e.vigente ? [] : e.cambios,
    lectura: {
      leidos: e.piezas
        .filter((p) => {
          const suyos = archivosDe(p);
          return (
            suyos.length > 0 &&
            suyos.every((n) => abiertos.has(n) && !sinAbrir.has(n))
          );
        })
        .reduce((n, p) => n + p.carpetas.length, 0),
      de: archivosEnElZip(e.piezas),
    },
  };
};
