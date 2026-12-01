import type { DocumentoDeEmpresa } from '../oferente/oferente.repository';
import type { Carpeta, PiezaDelSet } from './el-set';
import type { DocumentoDeLaSeccion4 } from './la-seccion-4';
import { sonFotos } from './los-papeles';

// LAS FOTOS DEL RECINTO VAN SOLAS AL ZIP (doc 17, decisión 143, 01-12).
// Felipe: "¿no tengo fotografías del lugar en la información de mi
// empresa?" y "las subo como documentos y me las carga en el zip?". Se
// suben una vez en «Mi empresa» (tipo «Fotos del recinto») y van al ZIP
// cuando las bases piden fotos. Si ya subió fotos en «Mi postulación» de
// esa licitación, mandan esas. Aparte de `el-set.ts`, que roza las 800
// líneas del portero.

export const FOTOS_DEL_RECINTO = 'fotos_recinto';

const PARTES: Readonly<Record<string, Carpeta>> = {
  administrativa: 'administrativa',
  tecnica: 'tecnica',
  economica: 'economica',
};

const ES_IMAGEN = /\.(jpe?g|png|webp|heic|gif)$/i;

/** Las fotos de «Mi empresa» que van al ZIP de esta licitación (vacío si
 *  las bases no piden fotos o si ya se subieron en «Mi postulación»). */
export function lasFotosDelRecinto(d: {
  carpeta: readonly DocumentoDeEmpresa[];
  requisitos: ReadonlyArray<{ que: string }>;
  documentos?: readonly DocumentoDeLaSeccion4[];
  subidos: ReadonlyArray<{ nombre: string }>;
}): PiezaDelSet[] {
  const pedido = (d.documentos ?? []).find((x) => sonFotos(x.nombre));
  const piden = Boolean(pedido) || d.requisitos.some((r) => sonFotos(r.que));
  if (!piden) return [];
  if (d.subidos.some((s) => sonFotos(s.nombre) || ES_IMAGEN.test(s.nombre))) {
    return [];
  }
  const carpeta = PARTES[pedido?.parte ?? ''] ?? 'tecnica';
  return d.carpeta
    .filter((x) => x.tipo === FOTOS_DEL_RECINTO)
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }))
    .map((x) => ({
      nombre: x.nombre,
      ruta: x.ruta,
      bytes: x.bytes,
      carpetas: [carpeta],
      subcarpeta: 'Fotos del recinto',
      que_es: 'documento' as const,
      aviso: null,
    }));
}
