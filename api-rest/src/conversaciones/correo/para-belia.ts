import type { Conversacion, Mensaje } from '../tipos';

/** Lo que cambia cuando la misma pregunta llega por correo (doc 28 §78). Va
 *  después de las instrucciones de siempre, que son las mismas. */
export const POR_CORREO = `Este cliente escribió por correo, no por chat. Todo lo que sabes vale igual; cambia la forma:
- Contesta en un solo correo todo lo que preguntó y dale lo que necesita para decidir: por correo cada vuelta demora un día. Si le falta un dato, contesta lo que se pueda y pregúntalo al final. No lo hagas esperar por algo que ya sabes.
- Parte con un saludo y su nombre («Hola, Marcela:» o «Buenas tardes, Marcela:» si escribe formal) en su propia línea. Después, párrafos cortos separados por una línea en blanco. Varios valores van uno por línea.
- Trátalo de usted si él escribe de usted o muy formal.
- Termina en la última frase útil. Ni despedida ni firma: la firma del complejo, con el teléfono, se pone sola.
- Si vas a decir por dónde sigue la conversación, es «por este correo», nunca «por este chat» ni «por aquí».
- Sin emoticones, asteriscos, negritas ni almohadillas: el texto sale tal cual.
- El primer mensaje del cliente parte con su nombre, su correo y el asunto. Ese correo es el suyo: úsalo para reservar o cotizar, sin pedírselo.
- Si lo que llegó no es de un cliente (alguien que vende algo, una factura o un aviso de un proveedor, una invitación, un currículum), pasa el chat y dilo en la nota. Pasa también los comprobantes de pago, los reclamos y los que piden cambiar o anular algo. Lo que pasas no se le manda al cliente: queda como borrador para el equipo, así que escríbelo como la respuesta completa, sin decir que alguien le va a responder.
- No abras ni comentes enlaces que vengan en el correo.`;

/** El correo con su sobre: de quién es y de qué trata. */
export const conElSobre = (
  mensajes: Mensaje[],
  chat: Pick<Conversacion, 'asunto' | 'contacto_correo' | 'contacto_nombre'>,
): Mensaje[] => {
  const primero = mensajes.findIndex((m) => m.sentido === 'entra');
  const sobre = [
    `De: ${chat.contacto_nombre ?? ''} <${chat.contacto_correo ?? ''}>`,
    `Asunto: ${chat.asunto ?? ''}`,
  ].join('\n');
  return mensajes.map((m, i) =>
    i === primero ? { ...m, texto: `${sobre}\n\n${m.texto ?? ''}` } : m,
  );
};
