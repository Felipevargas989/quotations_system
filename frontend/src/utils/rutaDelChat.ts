/** Un chat, abierto en Comunicaciones. */
export const rutaDelChat = (chat: number) =>
  `/conversaciones?chat=${String(chat)}`;
