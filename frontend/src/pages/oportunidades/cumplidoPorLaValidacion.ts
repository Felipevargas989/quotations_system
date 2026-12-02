import type {
  AdjuntoDeOportunidad,
  DocumentoDeEmpresa,
  ValidacionDeDocumentos,
} from "../../services/oportunidades.service";
import type { FilaDelChecklist } from "./checklistDeDocumentos";
import { mismoRequisito } from "./mismoRequisito";

// LO QUE LA VALIDACIÓN YA ENCONTRÓ NO FALTA (decisión 158 del doc 17, 02-12).
// Felipe, con la 1532886-7-LE26: subió el registro OS10 de la empresa de
// guardias como «AUTOIZACION RENOVAC. EMPRESA 2024.pdf»; la validación 49 lo
// leyó en «1. Administrativa» y dio el requisito por cumplido (35 de 35),
// pero la lista de las bases, que busca por el nombre del archivo, seguía
// diciendo en rojo «No está en tu carpeta ni en tu postulación» y «Todavía
// no: falta algo obligatorio».
//
//
// Desde el 02-12 en la noche (validación 50, la misma 1532886-7): basta con
// que la validación al día haya ENCONTRADO el documento, sea cual sea su
// estado. Con los mismos archivos dio el OS10 por «cumple» a las 18:57 y por
// «revisar» (menor: es de la empresa de guardias que se subcontrata) a las
// 20:18, y la pantalla volvió a decir «Grave · No está en tu carpeta ni en
// tu postulación» de un archivo que la propia validación nombraba. Si la IA
// lo encontró con reparos, lo que se ve es su nota con su gravedad, bajo el
// documento; el rojo «falta» queda solo si la IA dice que falta o no dice
// dónde está.
//
// Manda la validación solo si leyó lo que hay hoy: si después se subió,
// editó o quitó algo, está vieja y el aviso sigue. Y solo para lo que
// «falta»: lo vencido lo decide la fecha de la carpeta, no la IA.

const momento = (iso: string | null | undefined) =>
  iso ? Date.parse(iso) : NaN;

/** ¿La última validación leyó la postulación y la carpeta tal como están? */
export const laValidacionEstaAlDia = (
  validacion: ValidacionDeDocumentos | null | undefined,
  postulacion: ReadonlyArray<AdjuntoDeOportunidad>,
  carpeta: ReadonlyArray<Pick<DocumentoDeEmpresa, "nombre">>,
): boolean => {
  if (validacion?.estado !== "listo" || !validacion.resultado) return false;
  const validadaEl = momento(validacion.creado_en);
  if (Number.isNaN(validadaEl)) return false;
  // Nada subido ni editado después de que empezó a leer.
  if (
    postulacion.some((a) => momento(a.editado_en ?? a.creado_en) > validadaEl)
  ) {
    return false;
  }
  // Nada quitado: cada archivo que leyó (los de afuera, no lo que venía
  // dentro de un PDF) sigue en la postulación o en la carpeta.
  const hoy = new Set([
    ...postulacion.map((a) => a.nombre),
    ...carpeta.map((d) => d.nombre),
  ]);
  return (validacion.archivos ?? [])
    .filter((x) => !x.carpeta?.includes("dentro de"))
    .every((x) => hoy.has(x.nombre));
};

/** ¿Una falta de la lista de las bases ya la resolvió la validación? Sí, si
 *  la validación está al día y encontró el mismo requisito (con otras
 *  palabras, decisión 151) en un archivo que sigue ahí, aunque lo deje en
 *  «revisar»: sus reparos salen como su nota, no como «falta». */
export const cumplidoPorLaValidacion = (
  fila: Pick<FilaDelChecklist, "nombre" | "estado">,
  validacion: ValidacionDeDocumentos | null | undefined,
  postulacion: ReadonlyArray<AdjuntoDeOportunidad>,
  carpeta: ReadonlyArray<Pick<DocumentoDeEmpresa, "nombre">>,
): boolean => {
  if (fila.estado !== "falta") return false;
  if (!laValidacionEstaAlDia(validacion, postulacion, carpeta)) return false;
  const nombres = [
    ...postulacion.map((a) => a.nombre),
    ...carpeta.map((d) => d.nombre),
  ];
  return (validacion?.resultado?.requisitos ?? []).some(
    (q) =>
      q.estado !== "falta" &&
      Boolean(q.donde?.trim()) &&
      nombres.some((n) => q.donde.includes(n)) &&
      mismoRequisito(q.que, fila.nombre),
  );
};
