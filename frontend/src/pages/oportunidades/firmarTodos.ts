import type { AdjuntoDeOportunidad } from "../../services/oportunidades.service";
import { sePuedeFirmar } from "./oportunidades.utils";

// «FIRMAR TODOS» (19-10). Desde que cada formulario sale en su propio Word
// (Felipe: "tienen que quedar por separado cada uno, el 1, el 2, el 3, el
// 4"), firmar de a uno es lento. Desde la decisión 160 (02-12) se firma
// todo lo que la lista muestra por firmar. La firma acepta hasta 10 a la vez.

export const MAX_PARA_FIRMAR = 10;

/** Lo que se ve en «Mi postulación» (decisión 57, 20-10; Felipe: "una vez
 *  firmados los documentos se debería eliminar o dejar de ver el Word, y
 *  dejar solo el PDF firmado"): el Word de la IA que ya tiene su firmado no
 *  se muestra. Desde la decisión 58 el Word se borra al firmar; esto
 *  esconde los que se firmaron antes. */
export function sinLosWordYaFirmados(
  postulacion: AdjuntoDeOportunidad[],
): AdjuntoDeOportunidad[] {
  const firmados = new Set(
    postulacion.filter((a) => a.origen === "firmado").map((a) => a.viene_de),
  );
  return postulacion.filter(
    (a) => !(a.origen === "generado" && firmados.has(a.id)),
  );
}

/** Lo que «Firmar todos» firma (decisión 160, 02-12): cada documento de
 *  la lista que tiene su botón «Firmar», los mismos que el contador cuenta
 *  como no firmados. Antes contaba solo lo que hicieron los anexos y la
 *  propuesta de la última vuelta: en la 1057706-8-COT26 la cotización que
 *  arma el motor (nace de la oferta) quedaba fuera, el botón contaba uno y
 *  no aparecía, aunque la pantalla decía «1 de 3 firmados». Lo de una vuelta
 *  anterior ya no queda (decisión 49: «Volver a armar» lo reemplaza); si
 *  quedara, «Validar todo» lo avisa como hecho antes de la última oferta. */
export function losPorFirmar(postulacion: AdjuntoDeOportunidad[]): number[] {
  return sinLosWordYaFirmados(postulacion)
    .filter(sePuedeFirmar)
    .map((a) => a.id)
    .slice(0, MAX_PARA_FIRMAR);
}
