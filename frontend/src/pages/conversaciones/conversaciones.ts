import type {
  Conversacion,
  Mensaje,
  TipoDeCanal,
} from "../../services/conversaciones.service";

/** Cómo se ve cada canal: el mismo color en la lista, el chat y la ficha. */
export const CANAL: Record<TipoDeCanal, { nombre: string; chip: string }> = {
  messenger: {
    nombre: "Messenger",
    chip: "bg-blue-50 text-blue-700 border-blue-200",
  },
  instagram: {
    nombre: "Instagram",
    chip: "bg-pink-50 text-pink-700 border-pink-200",
  },
  prueba: {
    nombre: "Prueba",
    chip: "bg-amber-50 text-amber-700 border-amber-200",
  },
};

const ADJUNTO: Record<string, string> = {
  image: "Foto",
  sticker: "Sticker",
  audio: "Audio",
  video: "Video",
  file: "Archivo",
  story_mention: "Mención en una historia",
};
export const nombreDelAdjunto = (tipo: string) => ADJUNTO[tipo] ?? "Adjunto";

export const nombreDe = (c: Pick<Conversacion, "contacto_nombre">) =>
  c.contacto_nombre ?? "Sin nombre";

const CHILE = "America/Santiago";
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

export const quienEscribio = (m: Mensaje, contacto: string) => {
  if (m.autor === "cliente") return contacto;
  if (m.autor === "belia") return "BelIA";
  if (m.autor === "afuera") return "Desde Meta";
  return m.autor_nombre ?? "Equipo";
};

/** Los mensajes, separados por día. */
export const porDia = (mensajes: Mensaje[], ahora = new Date()) => {
  const grupos: { dia: string; mensajes: Mensaje[] }[] = [];
  for (const m of mensajes) {
    const dia = diaEnPalabras(m.enviado_en, ahora);
    const ultimo = grupos[grupos.length - 1];
    if (ultimo?.dia === dia) ultimo.mensajes.push(m);
    else grupos.push({ dia, mensajes: [m] });
  }
  return grupos;
};
