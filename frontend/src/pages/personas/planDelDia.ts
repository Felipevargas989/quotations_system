// Lo compartido del Plan del día, sin conexiones: la clave de las tareas
// en la caché y la forma del «en vivo» (planEnVivo.ts, doc 10 §23). Vive
// aparte para que TareasDelPlan y sus pruebas no carguen Supabase.

export const claveDeTareas = (dia: string) =>
  ["people", "tareas-del-dia", dia] as const;

/** La casilla: «<persona>:AM», «<persona>:PM» o «notas». */
export type Celda = string;

export interface Otro {
  readonly nombre: string;
}

export interface EnVivo {
  /** Quién (otro) está escribiendo en cada casilla. */
  readonly ocupadas: Readonly<Record<Celda, Otro>>;
  /** Lo que el otro va escribiendo, mientras no se relee lo guardado. */
  readonly textos: Readonly<Record<Celda, string>>;
  /** Los otros que tienen abierto este día. */
  readonly presentes: readonly string[];
  readonly enfocar: (celda: Celda | null) => void;
  readonly teclear: (celda: Celda, texto: string) => void;
  readonly guardado: (celda: Celda) => void;
}
