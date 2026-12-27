import { fechaEnChile, type NotaDeBitacora } from './elegibles';

// CUÁNTOS SEGUIMIENTOS VAN SIN RESPUESTA (doc 18 §12; Felipe, 27-12-2026:
// «a este cliente se le han hecho 3 seguimientos y no responde: lo que
// conviene ya es llamarlo o bien darlo de baja»).
//
// Se cuentan en la bitácora, porque el equipo también escribe a mano. Son
// frases, no casillas: la prueba lleva las notas reales de diciembre. Sale una
// vez por día y lo que contesta el cliente, o una cotización nueva, parte la
// cuenta de cero.

type Nota = Pick<NotaDeBitacora, 'created_at' | 'note' | 'tipo'>;

const SE_HIZO = [
  /seguimiento (con ia |por whatsapp )?enviado/,
  /seguimiento realizad/,
  /mensaje de seguimiento\b/,
  /\bse (realiza|realizo|hace|hizo)( un| el| nuevamente)? seguimiento/,
  /\bse envi(a|o)n?\b(?:(?!cotiz)[^.,]){0,30}\b(seguimiento|mensaje)\b/,
  /aviso de cierre enviado/,
  /\bse consulta si\b/,
];
/** Todavía no salió: es un borrador o algo por hacer. */
const POR_HACER = /borrador de (seguimiento|respuesta)[^.]* listo/;

const CONTESTO = [
  /(?<!si el |si la |al |del )\bclient[ea]\b(?! (aun |todavia )?no\b)[^.]{0,30}\b(indic|pregunt|pid|solicit|coment|aclar|cambi|re ?abr|respond|confirm|acept|aprueb|aprob|quier|inform|avis)/,
  /\bse responden?\b/,
  /\bse pide\b|\bsolicitaron\b|\bpidieron\b|lo que pidio/,
  /\bdaran respuesta\b|\bestan a la espera\b|\bve posibilidad\b/,
  /\b(aun|todavia) no tienen\b/,
];
const COTIZACION_ENVIADA =
  /cotizacion (actualizada )?enviad|\bse envi(a|o)( la)? cotizacion/;
const NO_LLEGO = /seguimiento por whatsapp no llego/;
const PIDE_CAMBIO = /\b(modific|cambi|agreg)/;

/** Sin tildes ni mayúsculas, y sin el resumen de lo hablado que agrega Bela:
 *  cuenta cosas de antes. */
const limpia = (nota: string | null) =>
  (nota ?? '')
    .replace(/lo hablado:[\s\S]*$/i, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

export interface Seguimientos {
  /** Los que van sin que conteste. */
  van: number;
  /** AAAA-MM-DD en Chile: el último que se le hizo, haya contestado o no. */
  ultimo: string | null;
  /** Lo último que dijo fue pedir un cambio, y no salió una cotización nueva. */
  pidioCambio: boolean;
}

export function seguimientosDe(
  notas: Nota[],
  /** Cuándo escribió por última vez en Comunicaciones (ISO). */
  escribio: string | null = null,
): Seguimientos {
  let dias: string[] = [];
  let ultimo: string | null = null;
  let pidioCambio = false;
  const enOrden = notas
    .filter((n) => n.tipo !== 'estado')
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  for (const n of enOrden) {
    const t = limpia(n.note);
    const dia = fechaEnChile(new Date(n.created_at));
    if (NO_LLEGO.test(t)) {
      dias.pop();
      ultimo = dias.at(-1) ?? null;
      continue;
    }
    if (POR_HACER.test(t)) continue;
    if (SE_HIZO.some((r) => r.test(t))) {
      if (!dias.includes(dia)) dias.push(dia);
      ultimo = dia;
    }
    if (CONTESTO.some((r) => r.test(t))) {
      dias = [];
      pidioCambio = PIDE_CAMBIO.test(t);
    } else if (COTIZACION_ENVIADA.test(t)) {
      dias = [];
      pidioCambio = false;
    }
  }
  if (escribio) {
    const dia = fechaEnChile(new Date(escribio));
    dias = dias.filter((d) => d > dia);
  }
  return { van: dias.length, ultimo, pidioCambio };
}
