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
 *  la validación está al día y dio por cumplido el mismo requisito (con
 *  otras palabras, decisión 151), diciendo en qué archivo, y ese archivo
 *  sigue ahí. */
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
      q.estado === "cumple" &&
      Boolean(q.donde?.trim()) &&
      nombres.some((n) => q.donde.includes(n)) &&
      mismoRequisito(q.que, fila.nombre),
  );
};
