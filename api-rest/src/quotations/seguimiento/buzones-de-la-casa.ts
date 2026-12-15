// LOS BUZONES QUE TOCA EVENTIA (doc 18 §6): cuáles y en qué entorno.

/** Los buzones de Valle del Sol, en el orden en que se busca el hilo (los
 *  de la skill). Cuando otra empresa tenga el módulo, irán en la empresa. */
export const BUZONES_DE_LA_CASA = [
  'contacto@valledelsolquillon.cl',
  'felipe@valledelsolquillon.cl',
  'camila@valledelsolquillon.cl',
  'reservas@valledelsolquillon.cl',
  'recepcion@valledelsolquillon.cl',
];

/** Fuera de producción, el único buzón que se toca: los clientes del
 *  laboratorio son de prueba y no deben llenar contacto@ de borradores. */
export const BUZON_DE_ENSAYO = 'felipe@valledelsolquillon.cl';

/** Solo el motor de producción (servicio `api-rest` de Railway, sin el
 *  silenciador de correos) toca los buzones de verdad. El laboratorio, las
 *  pruebas y un motor local usan el de ensayo: si algo falla, falla del
 *  lado seguro. */
export const buzonesDelEntorno = (
  env: NodeJS.ProcessEnv = process.env,
): string[] =>
  env.RAILWAY_SERVICE_NAME === 'api-rest' && env.EMAILS_SILENCED !== '1'
    ? BUZONES_DE_LA_CASA
    : [BUZON_DE_ENSAYO];
