// Los porqués de «No emitir» (doc 19 §9.82), en una lista corta e igual en
// Eventos, Cabañas y Recepción.
export const MOTIVOS_DE_NO_EMITIR = [
  "Ya está facturado",
  "Está repetida",
  "Tiene un error",
] as const;
export type MotivoDeNoEmitir = (typeof MOTIVOS_DE_NO_EMITIR)[number];
