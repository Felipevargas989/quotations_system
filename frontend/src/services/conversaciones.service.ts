import { API_ROUTES } from "../constants/api.routes";
import type { CoincidenciaCliente } from "../utils/avisoCliente";
import { apiRequest } from "./api";

/** La bandeja de los canales de afuera (doc 28): Messenger, Instagram y WhatsApp. */

export type TipoDeCanal =
  | "messenger"
  | "instagram"
  | "whatsapp"
  | "correo"
  | "prueba";

export interface Canal {
  id: number;
  tipo: TipoDeCanal;
  nombre: string;
  activo: boolean;
  ultimo_error: string | null;
  /** Qué hace BelIA aquí (doc 28 §31). */
  belia: "apagada" | "sugiere" | "sola";
  cuando: "siempre" | "noche";
  /** Reserva y cobra sin que una persona lo apruebe. */
  reserva_sola: boolean;
  /** Falso mientras Aloha no lo autorice. */
  puede_reservar: boolean;
  /** Manda sola la cotización de un evento. */
  cotiza_sola: boolean;
  puede_cotizar: boolean;
  /** Recuerda una vez y cierra los que quedaron quietos (§51). */
  cierra_sola: boolean;
  /** Sale en «Nuevo chat» (§63). */
  escribe_primero: boolean;
  /** A cargo de quién quedan las empresas (§75). */
  empresas_a: string | null;
  /** A quién le queda lo que Bela no puede resolver (§83). */
  pasa_a: string | null;
  privado: boolean;
}

export type CambiosDelCanal = Partial<
  Pick<
    Canal,
    | "nombre"
    | "belia"
    | "cuando"
    | "reserva_sola"
    | "cotiza_sola"
    | "cierra_sola"
    | "escribe_primero"
    | "empresas_a"
    | "pasa_a"
  >
>;

/** Salen de la reserva y las cotizaciones del chat: nadie las marca. */
export type Etiqueta =
  | "reservo_cabana"
  | "por_pagar"
  | "cotizacion_enviada"
  | "evento_confirmado";

export interface Conversacion {
  id: number;
  canal_id: number;
  /** En WhatsApp, su teléfono; en los demás, un id de Meta. */
  contacto_id_externo: string;
  contacto_nombre: string | null;
  /** Solo en el correo: cada hilo es un chat (doc 28 §78). */
  asunto?: string | null;
  contacto_correo?: string | null;
  /** A quién más le llega lo que se conteste. */
  copia?: string[] | null;
  /** Dónde quedó el correo al cerrar: `""`, en la bandeja; null, falta. */
  carpeta?: string | null;
  /** `nueva`: nadie lo tomó, lo atiende quien diga su canal. */
  estado: "nueva" | "belia" | "persona" | "cerrada";
  sin_leer: number;
  ultimo_mensaje: string | null;
  ultimo_mensaje_en: string | null;
  ultimo_sentido: "entra" | "sale" | null;
  ultimo_del_cliente_en: string | null;
  /** Fuera de «Abiertas» hasta esa hora. Ya pasada, es un recordatorio. */
  pospuesta_hasta: string | null;
  /** Quién está a cargo; null = nadie. */
  asignada_a: string | null;
  asignada_nombre: string | null;
  /** Tiene que atenderlo una persona (solo viene en la bandeja). */
  espera_equipo?: boolean;
  /** Desde cuándo espera a una persona, y qué le quedó por resolver. */
  espera_equipo_en?: string | null;
  pendiente?: string | null;
  /** Ahora lo lleva Bela: de noche, también lo que pasó (doc 28 §97). */
  atiende_belia?: boolean;
  etiquetas?: Etiqueta[];
  created_at: string;
}

/** Solo del equipo: el cliente nunca la recibe. */
export interface Nota {
  id: number;
  texto: string;
  autor_nombre: string | null;
  created_at: string;
}

export interface Adjunto {
  tipo: string;
  /** Hay algo que abrir. El enlace se pide aparte: dura minutos. */
  se_abre: boolean;
  /** Cómo se llama el anuncio que respondió. */
  titulo?: string | null;
}

/** Por qué se cierra un chat (los mismos del motor: `motivos.ts`). */
export type MotivoDeCierre =
  | "vendido"
  | "consulta"
  | "sin_cupo"
  | "precio"
  | "no_respondio"
  | "ayuda"
  | "spam"
  | "otro";

export interface Cierre {
  motivo: MotivoDeCierre;
  autor_nombre: string | null;
  created_at: string;
}

export interface CotizacionEnElChat {
  id: string;
  quotation_number: number | null;
  quotation_status: string;
  event_type: string | null;
  event_date: string | null;
  people_count: number | null;
  total_amount: number | string | null;
  /** Solo en las vendidas; negativo = pagó de más. */
  saldo: number | null;
}

/** Una reserva de cabaña en Aloha, por cualquier canal. */
export interface EstadiaDelCliente {
  id: string;
  codigo: string;
  cabana: string;
  llegada: string;
  salida: string;
  noches: number;
  estado: string;
}

export interface FichaDelCliente {
  /** Confirmado por una persona; null = sin reconocer. */
  cliente: {
    id: string;
    name: string;
    client_type: string | null;
    email: string | null;
    phone: string | null;
  } | null;
  sugeridos: CoincidenciaCliente[];
  ve_cotizaciones: boolean;
  cotizaciones: CotizacionEnElChat[];
  otros_chats: Conversacion[];
}

export interface Mensaje {
  id: number;
  sentido: "entra" | "sale";
  autor: "cliente" | "persona" | "belia" | "afuera";
  autor_nombre: string | null;
  texto: string | null;
  adjuntos: Adjunto[];
  estado: "recibido" | "enviando" | "enviado" | "fallo" | "borrado";
  error: string | null;
  enviado_en: string;
  /** Meta avisó que llegó, o que lo leyó (doc 28 §68). */
  entregado_en?: string | null;
  leido_en?: string | null;
}

/** El archivo de una respuesta, en el depósito privado (doc 28 §41). */
export interface PdfDeRespuesta {
  nombre: string;
  ruta: string;
}

export interface RespuestaGuardada {
  id: number;
  atajo: string;
  texto: string;
  /** Sale con el mensaje. */
  pdf: PdfDeRespuesta | null;
  /** Si BelIA la puede usar, y en qué caso. */
  belia: boolean;
  cuando: string | null;
}

/** El late check-out que pidió, por confirmar en Recepción (doc 28 §79). */
export interface LateCheckout {
  id: number;
  estado:
    | "pedido"
    | "cobrando"
    | "por_revisar"
    | "por_pagar"
    | "pagado"
    | "rechazado"
    | "anulado";
  monto: number;
  /** El cargo ya está en Aloha. */
  cargo_en: string | null;
  link_pago: string | null;
  resuelto_por_nombre: string | null;
}

/** La reserva de cabaña de un chat (doc 28 §22). */
export interface ReservaDelChat {
  id: number;
  estado:
    | "preparada"
    | "creando"
    | "reservada"
    | "por_revisar"
    | "confirmada"
    | "liberada";
  cabana: string;
  tarifa: string;
  llegada: string;
  salida: string;
  personas: number;
  total: number;
  nombre: string;
  apellido: string;
  telefono: string;
  correo: string;
  /** Hasta cuándo se guarda sin el pago. */
  vence_en: string | null;
  resuelta_por_nombre: string | null;
  resuelta_en: string | null;
  /** Lo que se cobra para confirmarla. */
  una_noche: number;
  link_pago: string | null;
  link_monto: number | null;
  /** Lo que Aloha dice que se pagó. */
  pagado: number | null;
  late?: LateCheckout | null;
  /** De un ensayo: en Aloha no existe. */
  simulada: boolean;
  /** Si aquí está prendido reservar en Aloha. */
  se_puede: boolean;
}

/** La cotización de un evento que nace de un chat (doc 28 §32). */
export interface CotizacionDelChat {
  id: number;
  estado: "preparada" | "armando" | "lista" | "enviando" | "enviada";
  tipo_evento: string;
  fecha: string;
  fecha_termino: string | null;
  adultos: number;
  ninos: number;
  alojan: boolean;
  /** Qué quieren, con sus palabras. */
  pedido: string;
  tipo_cliente: string;
  /** El club o grupo, si lo dijo. */
  grupo: string | null;
  nombre: string;
  telefono: string | null;
  correo: string | null;
  cotizacion_id: string | null;
  /** Por qué no la mandó sola. */
  por_revisar: string[];
  /** Como está ahora en Eventia; el total, solo si el cargo lo ve. */
  cotizacion: { numero: number; estado: string; total: number | null } | null;
  /** Si esta persona trabaja las cotizaciones de ese cliente. */
  se_puede: boolean;
}

export type Vista =
  | "abiertas"
  | "para_el_equipo"
  | "pospuestas"
  | "cerradas"
  | "todas";
export type Orden = "nuevas" | "antiguas";
/** `todos`, `mias`, `belia` (los que atiende ella) o el id de una persona. */
export type ACargoDe = string;

const BASE = API_ROUTES.CONVERSACIONES;

export const getBandeja = async (
  vista: Vista,
  orden: Orden,
  de: ACargoDe,
  etiqueta: Etiqueta | null = null,
) => {
  const filtro =
    vista === "para_el_equipo"
      ? "vista=abiertas&espera=equipo"
      : `vista=${vista}`;
  return (await apiRequest(
    `${BASE}?${filtro}&orden=${orden}&de=${de}${etiqueta ? `&etiqueta=${etiqueta}` : ""}`,
    "GET",
  )) as {
    conversaciones: Conversacion[];
    /** Cuántas tiene que atender una persona (doc 28 §43). */
    para_el_equipo: number;
    /** Cuántas está atendiendo BelIA. */
    de_belia: number;
    canales: Canal[];
  };
};

/** Quienes pueden tener un chat a cargo. */
export const getEquipoDeLaBandeja = async () =>
  (await apiRequest(`${BASE}/equipo`, "GET")) as {
    id: string;
    nombre: string;
  }[];

/** Lo que se le enseñó a BelIA para los clientes, y lo que no supo. */
export interface LoEnsenado {
  reglas: {
    id: string;
    texto: string;
    /** La pregunta de la que nació. */
    pregunta: string | null;
    quien: string | null;
    cuando: string;
  }[];
  preguntas: {
    id: number;
    no_supo: string;
    created_at: string;
    contacto: string | null;
  }[];
}

const ENSENAR = `${BASE}/ensenar`;
export const getLoEnsenado = async () =>
  (await apiRequest(ENSENAR, "GET")) as LoEnsenado;

/** Nueva, o el cambio de una (`id`). */
export const ensenar = async (r: {
  texto: string;
  id?: string;
  pregunta?: number;
}) =>
  (r.id
    ? await apiRequest(`${ENSENAR}/${r.id}`, "PATCH", { texto: r.texto })
    : await apiRequest(ENSENAR, "POST", {
        texto: r.texto,
        ...(r.pregunta ? { pregunta: r.pregunta } : {}),
      })) as LoEnsenado;

export const olvidarRegla = async (id: string) =>
  (await apiRequest(`${ENSENAR}/${id}`, "DELETE")) as LoEnsenado;

export const descartarPregunta = async (id: number) =>
  (await apiRequest(
    `${ENSENAR}/preguntas/${String(id)}`,
    "DELETE",
  )) as LoEnsenado;

// ---- Escribir primero por WhatsApp (doc 28 §63) ----

export interface Plantilla {
  id: string;
  titulo: string;
  /** Con {{1}}, el nombre, y {{2}}, el tema. */
  texto: string;
  /** Vacío: el tema se escribe. */
  temas: string[];
}

export const getOpcionesDeNuevoChat = async () =>
  (await apiRequest(`${BASE}/nuevo`, "GET")) as {
    canales: { id: number; nombre: string; tipo: TipoDeCanal }[];
    plantillas: Plantilla[];
  };

export const escribirPrimero = async (datos: {
  canal: number;
  telefono: string;
  nombre: string;
  plantilla: string;
  tema: string;
}) =>
  (await apiRequest(`${BASE}/nuevo`, "POST", datos)) as {
    conversacion: Conversacion | null;
    enviado: boolean;
    /** Ya se le puede escribir libre: no se gastó una plantilla. */
    abierto: boolean;
    motivo: string | null;
  };

export const getChat = async (id: number) =>
  (await apiRequest(`${BASE}/${String(id)}`, "GET")) as {
    conversacion: Conversacion;
    mensajes: Mensaje[];
    notas: Nota[];
    /** El último cierre, si está cerrado. */
    cierre: Cierre | null;
    /** La cabaña que dejó lista BelIA, o que ya se reservó desde aquí. */
    reserva: ReservaDelChat | null;
    /** El evento que juntó BelIA, y su cotización si ya se creó. */
    cotizacion: CotizacionDelChat | null;
    /** Otra persona que está respondiendo ahora. */
    escribe: string | null;
    /** Ahora mismo contesta BelIA sola. */
    atiende_belia: boolean;
    /** Si esta persona le puede dejar el chat a BelIA. */
    se_puede_dejar: boolean;
  };

/** El número del menú: cuántos chats esperan respuesta. */
export const getPorAtender = async () =>
  (await apiRequest(`${BASE}/por-atender`, "GET")) as {
    por_atender: number;
  };

export const getEquipo = async (id: number) =>
  (await apiRequest(`${BASE}/${String(id)}/equipo`, "GET")) as {
    id: string;
    nombre: string;
  }[];

/** `null`: queda sin nadie a cargo. */
export const asignar = async (id: number, persona: string | null) =>
  apiRequest(`${BASE}/${String(id)}/asignar`, "PATCH", { persona });

export const anotar = async (id: number, texto: string) =>
  apiRequest(`${BASE}/${String(id)}/notas`, "POST", { texto });

export const marcarLeida = async (id: number) =>
  apiRequest(`${BASE}/${String(id)}/leida`, "POST", {});

export const responder = async (
  id: number,
  texto: string,
  /** La sugerencia de BelIA de la que partió, si la usó. */
  sugerencia?: number,
  /** La respuesta guardada cuyo PDF va con el mensaje, o lo que se subió. */
  adjunto?: number | PdfDeRespuesta,
) =>
  (await apiRequest(`${BASE}/${String(id)}/responder`, "POST", {
    texto,
    ...(sugerencia ? { sugerencia } : {}),
    ...(typeof adjunto === "number" ? { respuesta: adjunto } : {}),
    ...(typeof adjunto === "object"
      ? { archivo: { ruta: adjunto.ruta, nombre: adjunto.nombre } }
      : {}),
  })) as { enviado: boolean; motivo: string | null };

/** Lo que BelIA respondería (doc 28 §18). */
export interface SugerenciaDeBelia {
  id: number;
  accion: "responder" | "pasar";
  texto: string;
  /** Solo al pasar el chat: queda como nota interna si se manda. */
  nota: string | null;
  no_supo: string | null;
  /** Con fecha: es solo de este caso, no se guarda como regla (§84). */
  no_supo_visto_en?: string | null;
  se_apoya_en: string | null;
  /** Precios o enlaces que no están entre los aprobados. */
  avisos: string[];
  /** La respuesta guardada que eligió: su PDF sale con el mensaje. */
  respuesta_id: number | null;
  respuesta?: { pdf: PdfDeRespuesta | null } | null;
}

export const getSugerencia = async (id: number) =>
  (await apiRequest(`${BASE}/${String(id)}/sugerencia`, "POST", {})) as
    | { estado: "lista"; sugerencia: SugerenciaDeBelia }
    | { estado: "nada" | "espera" | "sin_cupo" | "no_pudo" };

/** BelIA escribe de nuevo su respuesta con el dato que le faltaba. */
export const responderConDato = async (
  chat: number,
  sugerencia: number,
  dato: { texto: string; guardar: boolean },
) =>
  (await apiRequest(
    `${ENSENAR}/chats/${String(chat)}/${String(sugerencia)}`,
    "POST",
    dato,
  )) as Awaited<ReturnType<typeof getSugerencia>>;

/** Bloquea la cabaña en Aloha, crea el link y se lo manda al cliente. */
export const reservarCabana = async (id: number, cual: number) =>
  (await apiRequest(
    `${BASE}/${String(id)}/reserva/${String(cual)}`,
    "POST",
    {},
  )) as ReservaDelChat | null;

/** Le manda al cliente el link de una noche, si no le llegó. */
export const mandarLinkDePago = async (id: number, cual: number) =>
  (await apiRequest(
    `${BASE}/${String(id)}/reserva/${String(cual)}/link`,
    "POST",
    {},
  )) as ReservaDelChat | null;

/** Cancela en Aloha una reserva sin pago. */
export const liberarReserva = async (id: number, cual: number) =>
  (await apiRequest(
    `${BASE}/${String(id)}/reserva/${String(cual)}/liberar`,
    "POST",
    {},
  )) as ReservaDelChat | null;

/** Un chat de ensayo nuevo, que atiende BelIA sola (doc 28 §26). */
export const abrirEnsayo = async () =>
  (await apiRequest(`${BASE}/ensayo`, "POST", {})) as Conversacion;

export const escribirComoCliente = async (id: number, texto: string) =>
  apiRequest(`${BASE}/ensayo/${String(id)}/mensaje`, "POST", { texto });

/** Lo que decide Recepción del late check-out. */
export const decidirLate = async (
  id: number,
  cual: number,
  que: "aceptar" | "rechazar" | "anular",
) =>
  apiRequest(
    `${BASE}/${String(id)}/late-checkout/${String(cual)}/${que}`,
    "POST",
    {},
  );

export const simularPago = async (
  id: number,
  que: "pagar" | "pagar_late" | "vencer",
) => apiRequest(`${BASE}/ensayo/${String(id)}/simular`, "POST", { que });

export const descartarReserva = async (id: number, cual: number) =>
  apiRequest(
    `${BASE}/${String(id)}/reserva/${String(cual)}/descartar`,
    "PATCH",
    {},
  );

const deLaCotizacion = (id: number, cual: number) =>
  `${BASE}/${String(id)}/cotizacion/${String(cual)}`;

/** Crea el cliente, la ficha y la cotización armada. Toma hasta un minuto. */
export const crearCotizacionDelChat = async (id: number, cual: number) =>
  (await apiRequest(
    deLaCotizacion(id, cual),
    "POST",
    {},
  )) as CotizacionDelChat | null;

/** Le manda el PDF al cliente por el chat. */
export const enviarCotizacionDelChat = async (id: number, cual: number) =>
  (await apiRequest(
    `${deLaCotizacion(id, cual)}/enviar`,
    "POST",
    {},
  )) as CotizacionDelChat | null;

export const descartarCotizacionDelChat = async (id: number, cual: number) =>
  apiRequest(`${deLaCotizacion(id, cual)}/descartar`, "PATCH", {});

export const descartarSugerencia = async (id: number, cual: number) =>
  apiRequest(
    `${BASE}/${String(id)}/sugerencia/${String(cual)}/descartar`,
    "PATCH",
    {},
  );

export const cambiarEstado = async (
  id: number,
  /** Con motivo se cierra; sin motivo se reabre. */
  motivo?: MotivoDeCierre,
) =>
  apiRequest(
    `${BASE}/${String(id)}/estado`,
    "PATCH",
    motivo ? { estado: "cerrada", motivo } : { estado: "persona" },
  );

/** «Que siga BelIA» o «Lo tomo yo». */
export const quienAtiende = async (id: number, quien: "belia" | "persona") =>
  apiRequest(`${BASE}/${String(id)}/estado`, "PATCH", { estado: quien });

export const getCliente = async (id: number) =>
  (await apiRequest(`${BASE}/${String(id)}/cliente`, "GET")) as FichaDelCliente;

/** `null`: la empresa no usa Aloha. */
export const getCabanas = async (id: number) =>
  (
    (await apiRequest(`${BASE}/${String(id)}/cabanas`, "GET")) as {
      reservas: EstadiaDelCliente[] | null;
    }
  ).reservas;

/** `null`: el chat queda sin reconocer. */
export const enlazarCliente = async (id: number, cliente: string | null) =>
  apiRequest(`${BASE}/${String(id)}/cliente`, "PATCH", { cliente });

export const getArchivo = async (id: number, mensaje: number, cual: number) =>
  (await apiRequest(
    `${BASE}/${String(id)}/archivos/${String(mensaje)}/${String(cual)}`,
    "GET",
  )) as { url: string };

export const avisarQueEscribo = async (id: number) =>
  apiRequest(`${BASE}/${String(id)}/escribiendo`, "POST", {});

/** `null`: vuelve a la bandeja ahora. */
export const posponer = async (id: number, hasta: string | null) =>
  apiRequest(`${BASE}/${String(id)}/posponer`, "PATCH", { hasta });

export const getRespuestas = async () =>
  (await apiRequest(`${BASE}/respuestas`, "GET")) as RespuestaGuardada[];

export const guardarRespuesta = async ({
  id,
  ...r
}: {
  id?: number;
  atajo: string;
  texto: string;
  pdf?: PdfDeRespuesta | null;
  belia?: boolean;
  cuando?: string;
}) =>
  (await apiRequest(
    `${BASE}/respuestas${id ? `/${String(id)}` : ""}`,
    id ? "PATCH" : "POST",
    r,
  )) as RespuestaGuardada[];

export const borrarRespuesta = async (id: number) =>
  (await apiRequest(
    `${BASE}/respuestas/${String(id)}`,
    "DELETE",
  )) as RespuestaGuardada[];

export const conectarCanal = async (llave: string) =>
  (await apiRequest(`${BASE}/canales`, "POST", { llave })) as Canal[];

export const conectarWhatsapp = async (d: {
  numero: string;
  cuenta: string;
  llave: string;
}) =>
  (await apiRequest(`${BASE}/canales/whatsapp`, "POST", {
    numero: d.numero.trim(),
    cuenta: d.cuenta.trim(),
    llave: d.llave.trim(),
  })) as Canal[];

// ---- El correo (doc 28 §78) ----

export interface BuzonParaConectar {
  direccion: string;
  conectado: boolean;
  tiene_llave: boolean;
  personal: boolean;
  /** En uno personal, la única persona que lo ve. */
  solo_lo_ve: string | null;
}

/** Un correo que no entró a Conversaciones. Sigue en su buzón. */
export interface CorreoAfuera {
  id: number;
  de: string;
  asunto: string | null;
  clase: "aviso" | "publicidad" | "duda" | "rebote";
  motivo: string;
  recibido_en: string;
}

export const getBuzones = async () =>
  (await apiRequest(`${BASE}/correo/buzones`, "GET")) as BuzonParaConectar[];

export const conectarBuzon = async (buzon: string) =>
  (await apiRequest(`${BASE}/correo/conectar`, "POST", { buzon })) as Canal[];

export const desconectarBuzon = async (buzon: string) =>
  (await apiRequest(`${BASE}/correo/desconectar`, "POST", {
    buzon,
  })) as Canal[];

export const getCorreosAfuera = async (canal: number) =>
  (await apiRequest(
    `${BASE}/correo/canales/${String(canal)}/afuera`,
    "GET",
  )) as CorreoAfuera[];

export const getCorreoCompleto = async (chat: number, mensaje: number) =>
  (await apiRequest(
    `${BASE}/correo/chats/${String(chat)}/mensajes/${String(mensaje)}`,
    "GET",
  )) as { html: string };

export const configurarCanal = async (id: number, cambios: CambiosDelCanal) =>
  (await apiRequest(
    `${BASE}/canales/${String(id)}`,
    "PATCH",
    cambios,
  )) as Canal[];

export const desconectarCanal = async (id: number) =>
  (await apiRequest(`${BASE}/canales/${String(id)}`, "DELETE")) as Canal[];

// ---- Los avisos al equipo por WhatsApp (doc 28 §46) ----

export interface ConfigDeAvisos {
  canal_id: number;
  hora: number;
  activo: boolean;
  dia: boolean;
  pendientes: boolean;
  chats: boolean;
  restaurante: boolean;
  contingencias: boolean;
  hora_restaurante: number;
}
export interface Avisos extends Omit<ConfigDeAvisos, "canal_id"> {
  canal_id: number | null;
  canales: { id: number; nombre: string }[];
  /** Quienes los reciben, todos iguales (doc 28 §81). */
  telefonos: TelefonoDeAvisos[];
}
export interface TelefonoDeAvisos {
  id: number;
  nombre: string;
  telefono: string;
  /** Puede recibir el texto entero ahora, sin plantilla. */
  abierta: boolean;
  ultimo: { error: string | null; created_at: string } | null;
}
export interface MuestraDeAvisos {
  dia: string;
  restaurante: string;
  contingencias: string;
  pendientes: string;
  chat: string;
  chat_de_ejemplo: boolean;
}

/** Mientras se publica puede contestar el motor de antes, sin la lista. */
export const getAvisos = async (): Promise<Avisos> => ({
  telefonos: [],
  ...((await apiRequest(`${BASE}/avisos`, "GET")) as Omit<Avisos, "telefonos">),
});
export const guardarAvisos = async (c: ConfigDeAvisos) =>
  (await apiRequest(`${BASE}/avisos`, "PUT", c)) as Avisos;
export const agregarTelefonoDeAvisos = async (o: {
  nombre: string;
  telefono: string;
}) => (await apiRequest(`${BASE}/avisos/telefonos`, "POST", o)) as Avisos;
export const quitarTelefonoDeAvisos = async (id: number) =>
  (await apiRequest(
    `${BASE}/avisos/telefonos/${String(id)}`,
    "DELETE",
  )) as Avisos;
export const getMuestraDeAvisos = async () =>
  (await apiRequest(`${BASE}/avisos/muestra`, "GET")) as MuestraDeAvisos;
export const mandarAvisoAhora = async () =>
  (await apiRequest(`${BASE}/avisos/ahora`, "POST")) as Avisos;

/** En un ensayo: el cliente no contesta. Primero BelIA le recuerda y, a la
 *  segunda, el chat se cierra. */
export const simularSilencio = async (id: number) =>
  (await apiRequest(`${BASE}/ensayo/${String(id)}/simular`, "POST", {
    que: "silencio",
  })) as { hizo: "recordado" | "cerrado" };
