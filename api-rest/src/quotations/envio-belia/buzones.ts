import type { AdjuntoDeOutlook } from '../seguimiento/outlook';
import { FIRMA_DE_CAMILA } from './firma-de-camila';
import { FIRMA_DE_CONTACTO } from './firma-de-contacto';
import { FIRMA_DE_FELIPE } from './firma-de-felipe';
import { FIRMA_DE_RECEPCION } from './firma-de-recepcion';
import { FIRMA_DE_RESERVAS } from './firma-de-reservas';

// DE QUÉ BUZÓN SALE UN CORREO DE BELIA (doc 20 §23; Felipe, 01-12-2026:
// «que salga del buzón donde está el hilo» y, por los buzones personales:
// «si es del buzón personal de alguien, lo deje en borrador y si es de
// contacto se envíe»).
//
// - El hilo está en un buzón COMPARTIDO (contacto@, reservas@, recepcion@):
//   sale desde ahí, en el hilo, con la firma de ese buzón.
// - El hilo está en un buzón PERSONAL (felipe@, camila@): queda como
//   borrador en ese buzón, dentro del hilo, con el aviso ámbar; lo revisa y
//   lo envía su dueño desde Outlook. Nadie envía a nombre de otro.
// - No hay hilo: correo nuevo desde contacto@.
//
// Las solicitadas (§19) siguen siempre desde contacto@.
//
// Desde el 02-12-2026 (§24; Felipe: «me gustan los 3»): el dueño de un
// buzón personal SÍ envía desde el suyo. Es dueño quien entra a Eventia con
// ese mismo correo (felipe@ y camila@ entran así), sin otra configuración.
// Y los borradores de los buzones personales llevan la firma de su dueño.

export const BUZON_DE_CONTACTO = 'contacto@valledelsolquillon.cl';

type Firma = { html: string; imagenes: AdjuntoDeOutlook[] };

const FIRMAS: Record<string, Firma> = {
  [BUZON_DE_CONTACTO]: FIRMA_DE_CONTACTO,
  'reservas@valledelsolquillon.cl': FIRMA_DE_RESERVAS,
  'recepcion@valledelsolquillon.cl': FIRMA_DE_RECEPCION,
};

/** Las firmas de los buzones personales (§24). */
const FIRMAS_PERSONALES: Record<string, Firma> = {
  'felipe@valledelsolquillon.cl': FIRMA_DE_FELIPE,
  'camila@valledelsolquillon.cl': FIRMA_DE_CAMILA,
};

/** Los compartidos: desde donde BelIA envía con el «Sí» de cualquiera con
 *  permiso. Un buzón que no está acá es personal, también uno que se
 *  agregue mañana. */
export const BUZONES_QUE_ENVIAN: readonly string[] = Object.keys(FIRMAS);

const limpio = (buzon: string) => buzon.trim().toLowerCase();

export const esBuzonQueEnvia = (buzon: string): boolean =>
  BUZONES_QUE_ENVIAN.includes(limpio(buzon));

/** ¿Puede enviar desde este buzón quien aprueba? Un compartido, cualquiera;
 *  uno personal, solo su dueño: quien entra a Eventia con ese correo (§24). */
export const puedeEnviarDesde = (
  buzon: string,
  correoDeQuienAprueba: string | null | undefined,
): boolean =>
  esBuzonQueEnvia(buzon) ||
  (Boolean(correoDeQuienAprueba) &&
    limpio(correoDeQuienAprueba ?? '') === limpio(buzon));

/** La firma del buzón (compartido o personal); la de contacto@ si no tiene
 *  una guardada. */
export const firmaDe = (buzon: string): Firma =>
  FIRMAS[limpio(buzon)] ??
  FIRMAS_PERSONALES[limpio(buzon)] ??
  FIRMA_DE_CONTACTO;

/** «felipe@». */
export const buzonCorto = (buzon: string): string => `${buzon.split('@')[0]}@`;

/** Lo que dice la tarjeta cuando el correo queda como borrador. */
export const avisoDeBuzonPersonal = (buzon: string): string =>
  `El hilo con el cliente está en ${buzonCorto(buzon)}, un buzón personal: queda como borrador ahí, dentro del hilo y con su firma, y lo envía su dueño desde Outlook.`;
