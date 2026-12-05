/**
 * ¿En qué está el pago de esa persona?
 *
 * UN SOLO MONTO (Felipe, 17-08): "como se carga el total, no por
 * separado, hay dos estados: pendiente y pagada, no existe el parcial".
 * Al banco sube UNA transferencia por persona —su total consolidado—,
 * así que no hay pago a medias que mostrar.
 *
 * EL TERCER ESTADO, SELECCIONADA (doc 10 §22, 05-12-2026): en Office
 * Banking primero se SELECCIONA cada transferencia y después se aprueban
 * hasta 20 con Santander Pass. Seleccionada no es pagada: si el banco se
 * cae antes de aprobar, nadie cobró. La Nómina 05-12-2026 dejó 7 personas
 * pagadas en Eventia sin haber recibido nada por mezclar los dos tiempos.
 *
 * En la base el pago sigue guardándose en dos marcas (jornada y
 * propina) porque así nació; acá se tratan como una sola cosa: pagada
 * cuando TODO lo que se le debe está marcado.
 */
export type EstadoDelPago = "pagada" | "seleccionada" | "pendiente";

export const estadoDelPago = (p: {
  totalJornada: number;
  totalPropina: number;
  pagos: readonly {
    jornada_paid?: boolean | null;
    propina_paid?: boolean | null;
    selected_at?: string | null;
  }[];
}): EstadoDelPago => {
  if (p.pagos.length === 0) return "pendiente";
  // Nada que pagar tampoco es "pagada": no hubo transferencia.
  if (p.totalJornada === 0 && p.totalPropina === 0) return "pendiente";
  const jornadaLista =
    p.totalJornada === 0 || p.pagos.every((g) => !!g.jornada_paid);
  const propinaLista =
    p.totalPropina === 0 || p.pagos.every((g) => !!g.propina_paid);
  if (jornadaLista && propinaLista) return "pagada";
  // Una línea con dos fichas (mismo RUT) se selecciona entera.
  return p.pagos.every((g) => !!g.selected_at) ? "seleccionada" : "pendiente";
};

/**
 * LA PLANTA QUE LA FICHA TRAE A UN EVENTO NO ES PLANIFICACIÓN (Felipe,
 * 18-08: "por alguna razón apareció el personal de planta en el evento"
 * — en la sábana). Esas filas existen solo para la liquidación: propina
 * y asignación extra. En un evento, lo planificado es SIEMPRE freelance
 * (la silla vacía y la persona puesta desde la casilla), así que la
 * regla es limpia: en un evento, `kind = planta` = viene de la ficha.
 * Medido en producción el 18-08: 4 filas planta en eventos, las 4 del
 * 423, las 4 de la ficha.
 */
export const esPlanificacion = (a: {
  quotation_id: string | null;
  kind: string;
  solo_propina?: boolean;
  ajuste?: "trabaja" | "descansa" | null;
}): boolean =>
  // La fila solo-de-propina (migración 88) tampoco: existe para que el
  // que vino a un evento entre al pozo del día. Un turno, una jornada.
  // Y el que DESCANSA por cambio de día (migración 89) no viene: su
  // fila existe solo para que la proyección no recree el día.
  !a.solo_propina &&
  a.ajuste !== "descansa" &&
  (a.quotation_id === null || a.kind !== "planta");
