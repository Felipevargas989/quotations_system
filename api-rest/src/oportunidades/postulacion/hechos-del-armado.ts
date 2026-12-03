import type { PiezaDelSet } from './el-set';

// LO QUE EL ARMADO DEL ZIP SABE SIN LEER (decisiones 159.1 y 159.2 del doc
// 17, 02-12): los hechos de cada pieza, con su tipo, y cuántos documentos
// lleva el ZIP. Salieron de `el-set.ts` cuando pasó las 800 líneas.

/** Lo que el armado del ZIP sabe de una pieza sin leerla (decisión 159.1,
 *  02-12): cada aviso con su tipo, para que «Validar todo» no lo adivine
 *  por el texto. «con sus 10 respaldos adentro» es información: en la
 *  23433 salía como «Corregir» y bajaba a rojo el Formulario N°3. */
export type HechoDelArmado = {
  tipo:
    | 'sin_firma'
    | 'vencido'
    | 'otro_precio'
    | 'antes_de_la_oferta'
    /** Información, no un problema: nunca cambia el veredicto. */
    | 'respaldos_adentro'
    /** Decisión 160: va sin firma porque el formulario no tiene dónde
     *  firmar. Información: si las bases piden firmarlo todo, lo dice la
     *  IA al leerlo, no este hecho. */
    | 'no_la_pide';
  texto: string;
};

/** El `aviso` que se lee en «Ver qué lleva»: los hechos, en una línea. */
export const avisoDe = (
  hechos: ReadonlyArray<HechoDelArmado>,
): string | null =>
  hechos.length > 0 ? hechos.map((h) => h.texto).join(' · ') : null;

/** Cuántos archivos lleva el ZIP, como los sube la empresa al portal
 *  (02-12, Felipe: "poner 15 documentos"): los respaldos van dentro del PDF
 *  de su anexo y no se cuentan aparte; un anexo que va en dos carpetas, dos
 *  veces. Es la misma cuenta de `rutasEnElZip`, una ruta por archivo. */
export const archivosEnElZip = (
  piezas: ReadonlyArray<Pick<PiezaDelSet, 'carpetas'>>,
): number => piezas.reduce((n, p) => n + p.carpetas.length, 0);
