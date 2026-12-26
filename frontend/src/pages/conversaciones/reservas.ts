import type {
  LateCheckout,
  Mensaje,
  ReservaDelChat,
} from "../../services/conversaciones.service";

/** «5 de enero»: la fecha viene sin hora, no se convierte. */
export const diaDeEstadia = (fecha: string) =>
  new Date(`${fecha}T00:00:00Z`).toLocaleDateString("es-CL", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
  });

export const cuandoVence = (momento: string) =>
  new Date(momento).toLocaleString("es-CL", {
    timeZone: "America/Santiago",
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

/** Cambia cuando lo que BelIA diría de la reserva ya es otra cosa. Mientras se
 *  aprueba o se crea, no. */
export const pasoDeLaReserva = (r?: ReservaDelChat | null) =>
  !r || r.estado === "preparada" || r.estado === "creando"
    ? ""
    : [r.estado, r.link_pago && "con link", r.late && `late ${r.late.estado}`]
        .filter(Boolean)
        .join(" ");

/** Si al cliente ya le salió el link: no se ofrece mandarlo de nuevo. */
export const linkMandado = (
  { link_pago: link }: { link_pago: string | null },
  mensajes: Pick<Mensaje, "sentido" | "estado" | "texto">[],
) => {
  return (
    !!link &&
    mensajes.some(
      (m) =>
        m.sentido === "sale" &&
        m.estado !== "fallo" &&
        Boolean(m.texto?.includes(link)),
    )
  );
};

/** Una cancelada se deja de mostrar cuando la conversación sigue. */
export const quedoAtras = (
  r: ReservaDelChat,
  mensajes: Pick<Mensaje, "enviado_en">[],
) => {
  const ultimo = mensajes[mensajes.length - 1];
  return (
    r.estado === "liberada" &&
    !!r.resuelta_en &&
    !!ultimo &&
    Date.parse(ultimo.enviado_en) > Date.parse(r.resuelta_en)
  );
};

export const ESTADO_DEL_LATE: Record<LateCheckout["estado"], string> = {
  pedido: "Por confirmar",
  cobrando: "Cobrando…",
  por_revisar: "Revísalo en Aloha",
  por_pagar: "Falta el pago",
  pagado: "Pagado",
  rechazado: "No se pudo",
  anulado: "Anulado",
};

type Salido = Pick<Mensaje, "sentido" | "estado" | "texto" | "enviado_en">[];

/** Si el equipo tiene algo que decidir: solo entonces la reserva ocupa el chat
 *  sin que la abran (doc 28 §80). */
export const porDecidir = (
  r: ReservaDelChat,
  mensajes: Salido,
  ahora = Date.now(),
) => {
  if (r.estado === "liberada") return !quedoAtras(r, mensajes);
  if (r.estado === "reservada")
    return (
      !linkMandado(r, mensajes) ||
      (!!r.vence_en && Date.parse(r.vence_en) < ahora)
    );
  if (r.estado !== "confirmada") return true;
  const late = r.late;
  if (!late) return false;
  return (
    late.estado === "pedido" ||
    late.estado === "cobrando" ||
    late.estado === "por_revisar" ||
    (late.estado === "por_pagar" && !linkMandado(late, mensajes))
  );
};

/** La que va en la ficha: ya tomada y sin terminar. */
export const esProxima = (r: ReservaDelChat, ahora = new Date()) =>
  ["reservada", "por_revisar", "confirmada"].includes(r.estado) &&
  r.salida >=
    ahora.toLocaleDateString("sv-SE", { timeZone: "America/Santiago" });
