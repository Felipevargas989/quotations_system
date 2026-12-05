// EL PORQUÉ DE UN DESCARTE (decisión 113 del doc 17): los motivos, sin
// llamar a nadie. La llamada al motor, `ponerMotivoDelDescarte`, está con
// las demás de Oportunidades en oportunidades.service.ts.

export type MotivoDelDescarte =
  | "no_es_lo_mio"
  | "muy_chica"
  | "no_me_conviene"
  | "fecha_ocupada"
  | "muy_lejos"
  | "no_alcanzo"
  | "otro";

// Desde la decisión 162 (05-12-2026, migración 234; Felipe: «puede ser
// fecha no disponible, (...) que no me es rentable o no lo veo como
// atractivo»): siete motivos, cada uno con su línea chica. Con «Otro» se
// puede escribir el porqué (hasta 200 letras).
export const MOTIVOS_DEL_DESCARTE: ReadonlyArray<{
  valor: MotivoDelDescarte;
  etiqueta: string;
  detalle: string;
}> = [
  {
    valor: "no_es_lo_mio",
    etiqueta: "No es lo mío",
    detalle: "No es de mi rubro",
  },
  { valor: "muy_chica", etiqueta: "Muy chica", detalle: "El monto no da" },
  {
    valor: "no_me_conviene",
    etiqueta: "No me conviene",
    detalle: "No es rentable o no es atractiva",
  },
  {
    valor: "fecha_ocupada",
    etiqueta: "Fecha ocupada",
    detalle: "Ya tengo otro evento ese día",
  },
  { valor: "muy_lejos", etiqueta: "Muy lejos", detalle: "Fuera de mi zona" },
  { valor: "no_alcanzo", etiqueta: "No alcanzo", detalle: "No llego al plazo" },
  { valor: "otro", etiqueta: "Otro", detalle: "Escribe el porqué si quieres" },
];

/** Largo máximo de lo que se escribe con «Otro» (lo mismo pide el motor). */
export const LARGO_DEL_DETALLE = 200;
