import { DateTime } from "luxon";
import type {
  Conversacion,
  Etiqueta,
  Mensaje,
  MotivoDeCierre,
  Nota,
  TipoDeCanal,
} from "../../services/conversaciones.service";
import { ZONA_CHILE } from "../../utils/dates";
import { esNombreDeBela } from "../../utils/personajes";

/** Cómo se ve cada canal: el mismo color en la lista, el chat y la ficha. */
export const CANAL: Record<
  TipoDeCanal,
  { nombre: string; chip: string; punto: string; avatar: string }
> = {
  messenger: {
    nombre: "Messenger",
    chip: "bg-blue-50 text-blue-700 border-blue-200",
    punto: "bg-blue-500",
    avatar: "bg-blue-100 text-blue-800",
  },
  instagram: {
    nombre: "Instagram",
    chip: "bg-pink-50 text-pink-700 border-pink-200",
    punto: "bg-pink-500",
    avatar: "bg-pink-100 text-pink-800",
  },
  whatsapp: {
    nombre: "WhatsApp",
    chip: "bg-green-50 text-green-700 border-green-200",
    punto: "bg-green-500",
    avatar: "bg-green-100 text-green-800",
  },
  correo: {
    nombre: "Correo",
    chip: "bg-orange-100 text-orange-800 border-orange-300",
    punto: "bg-orange-500",
    avatar: "bg-orange-200 text-orange-900",
  },
  prueba: {
    nombre: "Prueba",
    chip: "bg-amber-50 text-amber-700 border-amber-200",
    punto: "bg-amber-500",
    avatar: "bg-amber-100 text-amber-800",
  },
};

/** En qué quedó el cliente (doc 28 §51). */
export const ETIQUETA: Record<
  Etiqueta,
  { nombre: string; chip: string; punto: string }
> = {
  reservo_cabana: {
    nombre: "Reservó cabaña",
    chip: "bg-green-50 text-green-800 border-green-200",
    punto: "bg-green-500",
  },
  por_pagar: {
    nombre: "Reserva por pagar",
    chip: "bg-amber-50 text-amber-800 border-amber-200",
    punto: "bg-amber-500",
  },
  cotizacion_enviada: {
    nombre: "Cotización enviada",
    chip: "bg-blue-50 text-blue-800 border-blue-200",
    punto: "bg-blue-500",
  },
  evento_confirmado: {
    nombre: "Evento confirmado",
    chip: "bg-violet-50 text-violet-800 border-violet-200",
    punto: "bg-violet-500",
  },
};

const ADJUNTO: Record<string, string> = {
  image: "Foto",
  sticker: "Sticker",
  audio: "Audio",
  video: "Video",
  file: "Archivo",
  story_mention: "Mención en una historia",
  ig_post: "Publicación",
  ig_reel: "Reel",
  share: "Publicación",
};
export const nombreDelAdjunto = (tipo: string) => ADJUNTO[tipo] ?? "Adjunto";

/** Con qué se abre un archivo: el visor de la casa, un reproductor o, si
 *  nada lo muestra, un enlace. */
export const comoSeVe = (
  tipo: string,
  url: string,
): "visor" | "audio" | "video" | "enlace" => {
  if (tipo === "audio" || tipo === "video") return tipo;
  return tipo === "image" ||
    tipo === "anuncio" ||
    /\.(jpe?g|png|webp|gif|pdf|docx)$/i.test(url.split("?")[0])
    ? "visor"
    : "enlace";
};

/** Al cerrar un chat de correo, dónde queda ese correo (doc 28 §78). */
export const dondeQuedo = (carpeta: string | null | undefined) =>
  carpeta
    ? `Correo guardado en «${carpeta.replace(/\//g, " › ")}»`
    : carpeta === ""
      ? "El correo queda donde estaba"
      : "El correo pasa a su carpeta en unos minutos";

export const MOTIVO_DE_CIERRE: Record<MotivoDeCierre, string> = {
  vendido: "Reservó o compró",
  consulta: "Consulta resuelta",
  sin_cupo: "Sin fecha disponible",
  precio: "Le pareció caro",
  no_respondio: "Dejó de responder",
  ayuda: "Ayuda a un cliente",
  spam: "Spam o equivocado",
  otro: "Otro (proveedor, currículum…)",
};

export const nombreDe = (c: Pick<Conversacion, "contacto_nombre">) =>
  c.contacto_nombre ?? "Sin nombre";

/** El teléfono de quien escribe por WhatsApp. Puede tenerlo oculto. */
export const telefonoDe = (
  c: Pick<Conversacion, "contacto_id_externo">,
  tipo?: TipoDeCanal,
) =>
  tipo === "whatsapp" && /^\d{8,15}$/.test(c.contacto_id_externo)
    ? `+${c.contacto_id_externo}`
    : null;

const CHILE = ZONA_CHILE;
const diaDe = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: CHILE });

export const horaDe = (iso: string) =>
  new Date(iso).toLocaleTimeString("es-CL", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: CHILE,
  });

/** «Hoy», «Ayer» o «12 dic», en hora de Chile. */
export const diaEnPalabras = (iso: string, ahora = new Date()) => {
  const fecha = new Date(iso);
  if (diaDe(fecha) === diaDe(ahora)) return "Hoy";
  if (diaDe(fecha) === diaDe(new Date(ahora.getTime() - 86_400_000)))
    return "Ayer";
  return fecha.toLocaleDateString("es-CL", {
    day: "numeric",
    month: "short",
    timeZone: CHILE,
  });
};

/** En la lista: la hora si es de hoy; si no, el día. */
export const cuandoCorto = (iso: string | null, ahora = new Date()) => {
  if (!iso) return "";
  const dia = diaEnPalabras(iso, ahora);
  return dia === "Hoy" ? horaDe(iso) : dia;
};

const VENTANA_MS = 24 * 3_600_000;

/** Meta deja responder hasta 24 horas después del último mensaje del
 *  cliente. Devuelve las horas que quedan (0 = ya pasó). */
export const horasParaResponder = (
  ultimoDelCliente: string | null,
  ahora = Date.now(),
): number => {
  if (!ultimoDelCliente) return 0;
  const queda = new Date(ultimoDelCliente).getTime() + VENTANA_MS - ahora;
  return Math.max(0, Math.ceil(queda / 3_600_000));
};

/** Lo que Meta contesta sola (`respuestas-automaticas.ts` del motor). */
export const esDeMeta = (m: Pick<Mensaje, "autor" | "autor_nombre">) =>
  m.autor === "afuera" && m.autor_nombre === "Respuesta automática de Meta";

export const quienEscribio = (m: Mensaje, contacto: string) => {
  if (m.autor === "cliente") return contacto;
  if (m.autor === "belia") return "Bela";
  if (m.autor === "afuera") return m.autor_nombre ?? "Fuera de Eventia";
  return m.autor_nombre ?? "Equipo";
};

/** El mensaje del cliente que sigue sin respuesta. Lo que no salió no cuenta
 *  como respuesta. */
export const esperaRespuesta = (
  mensajes: Pick<Mensaje, "id" | "sentido" | "estado">[],
): number | null => {
  const dichos = mensajes.filter(
    (m) => !["fallo", "borrado", "enviando"].includes(m.estado),
  );
  const ultimo = dichos[dichos.length - 1];
  return ultimo?.sentido === "entra" ? ultimo.id : null;
};

/** Lo que se ve en el chat: los mensajes y, entremedio, las notas. */
export type EnElChat =
  | { nota: Nota; enviado_en: string }
  | { mensaje: Mensaje; enviado_en: string };

export const conNotas = (mensajes: Mensaje[], notas: Nota[]): EnElChat[] =>
  [
    ...mensajes.map((mensaje) => ({ mensaje, enviado_en: mensaje.enviado_en })),
    ...notas.map((nota) => ({ nota, enviado_en: nota.created_at })),
  ].sort(
    (a, b) =>
      new Date(a.enviado_en).getTime() - new Date(b.enviado_en).getTime(),
  );

/** BelIA deja una nota cada vez que pasa el chat: vale la última. Las de una
 *  persona se ven siempre. */
export const notasALaVista = (notas: Nota[]) => {
  const deBelia = notas.filter((n) => esNombreDeBela(n.autor_nombre));
  const vigente = deBelia[deBelia.length - 1];
  return {
    vigente,
    anteriores: Math.max(deBelia.length - 1, 0),
    notas: notas.filter(
      (n) => !esNombreDeBela(n.autor_nombre) || n === vigente,
    ),
  };
};

/** «FV»: para la lista, donde no cabe el nombre. */
export const iniciales = (nombre: string) =>
  nombre
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

/** Lo del chat, separado por día. */
export const porDia = <T extends { enviado_en: string }>(
  mensajes: T[],
  ahora = new Date(),
) => {
  const grupos: { dia: string; mensajes: T[] }[] = [];
  for (const m of mensajes) {
    const dia = diaEnPalabras(m.enviado_en, ahora);
    const ultimo = grupos[grupos.length - 1];
    if (ultimo?.dia === dia) ultimo.mensajes.push(m);
    else grupos.push({ dia, mensajes: [m] });
  }
  return grupos;
};

// ---- Posponer ----

/** Un día y una hora de Chile, como instante. */
export const enChile = (fecha: string, hora: string): string | null =>
  DateTime.fromISO(`${fecha}T${hora}`, { zone: CHILE }).toUTC().toISO();

export const opcionesParaPosponer = (ahora = new Date()) => {
  const chile = DateTime.fromJSDate(ahora, { zone: CHILE });
  const alas9 = (dias: number) =>
    chile
      .plus({ days: dias })
      .set({ hour: 9, minute: 0, second: 0, millisecond: 0 });
  const opciones: [string, DateTime][] = [
    ["En 3 horas", chile.plus({ hours: 3 })],
    ["Mañana", alas9(1)],
  ];
  // El domingo, el lunes ya es mañana.
  if (chile.weekday !== 7)
    opciones.push(["El lunes", alas9(8 - chile.weekday)]);
  return opciones.map(([texto, d]) => ({
    texto,
    hasta: d.toUTC().toISO() as string,
  }));
};

/** «Hoy 15:00», «Mañana 09:00» o «28 dic 09:00». */
export const cuandoVuelve = (iso: string, ahora = new Date()) => {
  const manana = DateTime.fromJSDate(ahora, { zone: CHILE })
    .plus({ days: 1 })
    .toISODate();
  const dia =
    diaDe(new Date(iso)) === manana ? "Mañana" : diaEnPalabras(iso, ahora);
  return `${dia} ${horaDe(iso)}`;
};

export const pasaLas24Horas = (
  ultimoDelCliente: string | null,
  hasta: string,
) => horasParaResponder(ultimoDelCliente, new Date(hasta).getTime()) === 0;

/** Pospuesto todavía, o ya con el recordatorio encima. */
export const postergacion = (
  c: Pick<Conversacion, "pospuesta_hasta">,
  ahora = Date.now(),
): "pospuesta" | "recordatorio" | null => {
  if (!c.pospuesta_hasta) return null;
  return new Date(c.pospuesta_hasta).getTime() > ahora
    ? "pospuesta"
    : "recordatorio";
};

// ---- Respuestas guardadas ----

const BARRA = /(^|\s)\/([^\s/]*)$/;

/** Lo escrito después de «/» al final del texto, o null si no hay barra.
 *  «y/o» no cuenta: la barra parte una palabra. */
export const loQueSigueALaBarra = (texto: string): string | null =>
  BARRA.exec(texto)?.[2] ?? null;

/** Cambia el «/algo» del final por la respuesta y deja lo de antes. */
export const insertarRespuesta = (texto: string, respuesta: string) =>
  texto.replace(BARRA, (_todo, antes: string) => antes + respuesta);

/** Lo que se adjunta es una foto o un PDF: lo dice su nombre. */
export const esFoto = (nombre: string): boolean =>
  /\.(jpe?g|png|webp)$/i.test(nombre);
