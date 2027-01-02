/** Cierre y Apertura por mes (doc 29 §3.8), como lo entrega la base. */
export type Cierres = {
  cerrados: string[];
  /** Del último cambio al primero. */
  historial: {
    id: number;
    mes: string;
    /** Falso si lo abrió. */
    cerro: boolean;
    por: string;
    en: string;
  }[];
  /** Lo que la última carga traía distinto en un mes cerrado. */
  distintos: { mes: string; cuantos: number }[];
};
