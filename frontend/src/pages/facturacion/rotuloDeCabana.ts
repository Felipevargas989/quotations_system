/** «18-12» desde «2026-12-18»: la fecha de Aloha ya es del día, sin hora. */
export const diaMes = (f: string | null) =>
  f ? `${f.slice(8, 10)}-${f.slice(5, 7)}` : "";

export const nombreDeLaCabana = (r: {
  numero: string | null;
  cabana: string | null;
}) => (r.numero ? `Cabaña ${r.numero}` : (r.cabana ?? "Cabaña"));
