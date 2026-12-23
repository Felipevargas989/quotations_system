import type { ReservaDelChat } from "../../services/conversaciones.service";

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
    : `${r.estado}${r.link_pago ? " con link" : ""}`;

/** Quita un aviso de reserva anterior: si no, se manda dos veces. */
export const sinAvisoAnterior = (borrador: string) =>
  borrador.replace(/^Hola, .*Dejamos tomada tu .*$/gm, "").trim();

/** Lo que se le propone mandar al cliente cuando la cabaña ya está tomada. */
export const textoDeReserva = (r: ReservaDelChat) =>
  `Hola, ${r.nombre}. Dejamos tomada tu ${r.cabana.toLowerCase()}, del ${diaDeEstadia(r.llegada)} al ${diaDeEstadia(r.salida)}: $${r.total.toLocaleString("es-CL")} en total, con IVA. Para confirmarla falta el pago de una noche ($${(r.link_monto ?? r.una_noche).toLocaleString("es-CL")})${r.vence_en ? `, hasta el ${cuandoVence(r.vence_en)}` : ""}${r.link_pago ? `. Puedes pagarla aquí: ${r.link_pago}` : ". En un momento te mandamos el link de pago."}`;
