// LAS PLANTILLAS PARA ESCRIBIR PRIMERO (doc 28 §63, 25-12-2026). Están creadas en
// Meta, en español, en los dos números. Si allá se cambia un texto, se cambia
// también aquí: este es el que queda en el chat y el que se ve antes de mandar.

export interface Plantilla {
  /** Su nombre en Meta. */
  id: string;
  titulo: string;
  texto: string;
  /** Vacío: el tema se escribe. */
  temas: string[];
}

export const PLANTILLAS_DE_CHAT: Plantilla[] = [
  {
    id: 'retomar_consulta',
    titulo: 'Retomar una consulta',
    texto:
      'Hola {{1}}, te escribimos de Valle del Sol Quillón por tu consulta sobre {{2}}. ¿Te interesa todavía? Respóndenos por aquí y lo vemos.',
    temas: [],
  },
  {
    id: 'cotizacion_o_reserva',
    titulo: 'Cotización o reserva',
    texto:
      'Hola {{1}}, te escribimos de Valle del Sol Quillón por tu {{2}}. Queremos confirmar unos detalles contigo. Respóndenos por aquí y lo vemos.',
    temas: ['cotización', 'reserva'],
  },
];

/** Las variables de una plantilla no aceptan saltos de línea. */
export const enUnaLinea = (t: string): string => t.replace(/\s+/g, ' ').trim();

export const llenar = (p: Plantilla, nombre: string, tema: string): string =>
  p.texto.replace('{{1}}', () => nombre).replace('{{2}}', () => tema);

/** El número como lo pide WhatsApp, solo dígitos y con su país. Sin «+», se
 *  entiende chileno. Null si no parece un teléfono. */
export const numeroDeWhatsapp = (escrito: string): string | null => {
  const d = escrito.replace(/\D/g, '');
  if (escrito.trim().startsWith('+'))
    return (d.startsWith('56') ? d.length === 11 : /^[1-9]\d{7,14}$/.test(d))
      ? d
      : null;
  if (d.length === 9 && d[0] !== '0') return `56${d}`;
  return d.length === 11 && d.startsWith('56') ? d : null;
};
