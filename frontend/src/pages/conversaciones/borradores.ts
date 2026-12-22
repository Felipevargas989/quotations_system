/** Lo escrito a medias en cada chat: sigue ahí al cambiar de chat o de
 *  pantalla. Vive en esta pestaña y es de quien lo escribió. */
const llave = (usuario: string, chat: number | string) =>
  `eventia_borrador:${usuario}:${String(chat)}`;

export const leerBorrador = (
  usuario: string,
  chat: number | string,
): string => {
  try {
    return sessionStorage.getItem(llave(usuario, chat)) ?? "";
  } catch {
    return ""; // navegador sin almacenamiento
  }
};

export const guardarBorrador = (
  usuario: string,
  chat: number | string,
  texto: string,
): void => {
  try {
    if (texto.trim()) sessionStorage.setItem(llave(usuario, chat), texto);
    else sessionStorage.removeItem(llave(usuario, chat));
  } catch {
    // Sin almacenamiento se pierde al salir, como antes.
  }
};
