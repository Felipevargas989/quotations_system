/** «09:40». */
export const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString("es-CL", {
    hour: "2-digit",
    minute: "2-digit",
  });
/** «16-12 09:40»: lo de después del cierre puede ser de otro día. */
export const diaYHora = (iso: string) =>
  `${new Date(iso).toLocaleDateString("es-CL", { day: "2-digit", month: "2-digit" })} ${hora(iso)}`;
