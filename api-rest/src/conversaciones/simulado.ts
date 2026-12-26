import type { Canal } from './tipos';

/** El correo sale de verdad solo desde el motor de producción (doc 28 §78).
 *  En el laboratorio se leen los correos y las respuestas quedan en la
 *  pantalla: el buzón no se toca. */
export const correoDeVerdad = (env: NodeJS.ProcessEnv = process.env): boolean =>
  env.RAILWAY_SERVICE_NAME === 'api-rest' && env.EMAILS_SILENCED !== '1';

/** Nada de lo que se haga en ese chat sale de Eventia: ni mensajes, ni una
 *  cabaña bloqueada, ni un link de pago. */
export const esSimulado = (canal: Pick<Canal, 'tipo'>): boolean =>
  canal.tipo === 'prueba' || (canal.tipo === 'correo' && !correoDeVerdad());

/** Cómo se reserva desde este canal: si es simulada y si es por correo. */
export const segunCanal = (
  canal: Parameters<typeof esSimulado>[0],
): [simulada: boolean, porCorreo: boolean] => [
  esSimulado(canal),
  canal.tipo === 'correo',
];
