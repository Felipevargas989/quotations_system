import type { Mensaje } from '../conversaciones.repository';
import { conPais, loQueEscribio } from '../reservas/datos-del-cliente';
import type { DatosDelEvento } from './cotizaciones-del-chat.repository';

// Lo que BelIA entrega para cotizar se revisa como cualquier dato de afuera:
// los tipos salen de Eventia y los datos de la persona, de lo que escribió.

/** Bajo esto no se cotiza un evento, si la empresa no puso el suyo. */
/** En un ensayo no se crea la cotización: quedaría de verdad en Eventia, con
 *  su cliente. Solo el laboratorio, con el correo silenciado, la crea. */
/** Con esto termina el reparo de una cotización sobre el monto grande. */
export const ES_GRANDE = 'el monto de cotización grande.';

export const soloEnsaya = (
  canal: { tipo: string },
  env: NodeJS.ProcessEnv = process.env,
): boolean =>
  canal.tipo === 'prueba' &&
  (env.RAILWAY_SERVICE_NAME === 'api-rest' || env.EMAILS_SILENCED !== '1');

export const MINIMO_DE_PERSONAS = 10;

export interface LoQueSePuede {
  tiposDeEvento: string[];
  /** Los que atiende BelIA: ni empresas ni instituciones. */
  tiposDeCliente: string[];
  minimo: number;
}

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
export const esFecha = (f: string) =>
  FECHA.test(f) &&
  !Number.isNaN(Date.parse(f)) &&
  new Date(f).toISOString().slice(0, 10) === f;

/** Los datos listos, o qué falta. `telefono`: el del chat de WhatsApp. */
export const eventoDe = (
  pedido: Record<string, unknown>,
  mensajes: Mensaje[],
  puede: LoQueSePuede,
  hoy: string,
  telefono: string | null,
): DatosDelEvento | { problema: string } => {
  const texto = (k: string) =>
    typeof pedido[k] === 'string' ? pedido[k].replace(/\s+/g, ' ').trim() : '';
  const deLaLista = (k: string, lista: string[]) =>
    lista.find((t) => t.toLowerCase() === texto(k).toLowerCase());

  const tipo_evento = deLaLista('tipo_de_evento', puede.tiposDeEvento);
  if (!tipo_evento)
    return {
      problema: `El tipo de evento es uno de estos: ${puede.tiposDeEvento.join(', ')}.`,
    };
  const tipo_cliente = deLaLista('tipo_de_cliente', puede.tiposDeCliente);
  if (!tipo_cliente)
    return { problema: 'Si escribe por una institución, pasa el chat.' };

  const fecha = texto('fecha');
  if (!esFecha(fecha) || fecha <= hoy)
    return { problema: 'Falta la fecha, desde mañana en adelante: pídesela.' };
  const termino = texto('fecha_de_termino');
  if (termino && (!esFecha(termino) || termino < fecha))
    return { problema: 'La fecha de término no calza: pregúntasela.' };

  const adultos = Number(pedido.adultos);
  const ninos = Number(pedido.ninos ?? 0);
  if (
    !Number.isInteger(adultos) ||
    !Number.isInteger(ninos) ||
    adultos < 0 ||
    ninos < 0 ||
    adultos + ninos < 1
  )
    return { problema: 'Falta cuántos son: pregúntaselo.' };
  if (adultos + ninos < puede.minimo)
    return {
      problema: `Con menos de ${String(puede.minimo)} personas no se cotiza un evento: ofrécele una cabaña, la visita por el día o la carta.`,
    };

  const quieren = texto('pedido').slice(0, 1500);
  if (!quieren)
    return { problema: 'Falta qué comidas o servicios quieren: pregúntaselo.' };

  const { escrito, loEscribio } = loQueEscribio(mensajes);
  const nombre = texto('nombre');
  if (!loEscribio(nombre) || nombre.length > 120)
    return { problema: 'Falta a nombre de quién va: pregúntaselo.' };
  const grupo = texto('grupo');
  if (grupo && (!loEscribio(grupo) || grupo.length > 120))
    return { problema: 'Escribe el nombre del grupo tal como lo dijo.' };
  // Si escribió uno solo, es ese aunque la IA no lo haya copiado.
  const unico = (s: Set<string>) => (s.size === 1 ? [...s][0] : null);
  const correo =
    texto('correo').toLowerCase() || (unico(escrito.correos) ?? '');
  if (correo && !escrito.correos.has(correo))
    return { problema: 'Ese correo no es el que escribió: pídeselo.' };
  const dado = texto('telefono');
  const suyo = dado
    ? conPais(dado)
    : telefono
      ? null
      : unico(escrito.telefonos);
  if (dado && (!suyo || !escrito.tieneTelefono(suyo)))
    return { problema: 'Ese teléfono no es el que escribió: pídeselo.' };
  if (!correo && !suyo && !telefono)
    return { problema: 'Falta un teléfono o un correo: pídeselo.' };

  return {
    tipo_evento,
    fecha,
    fecha_termino: termino && termino !== fecha ? termino : null,
    adultos,
    ninos,
    alojan: pedido.alojan === true || (!!termino && termino !== fecha),
    pedido: quieren,
    tipo_cliente,
    grupo: grupo && grupo !== nombre ? grupo : null,
    nombre,
    telefono: suyo ?? telefono,
    correo: correo || null,
  };
};

/** El pedido como lo lee quien arma la cotización: es lo que dijo el
 *  cliente, no una orden del equipo. */
export const comentarioDelChat = (d: DatosDelEvento): string =>
  [
    'Lo pidió el cliente por chat y lo resumió Bela:',
    d.pedido,
    d.alojan
      ? 'Se quedan a alojar.'
      : 'Vienen por el día: no se quedan a alojar.',
  ].join('\n');
