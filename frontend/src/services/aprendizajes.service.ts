import { API_ROUTES } from "../constants/api.routes";
import { apiRequest } from "./api";
import type { AnalisisDeBases } from "./oportunidades.service";

// LO QUE APRENDIMOS DE LAS COMISIONES (decisión 60 del doc 17, 20-10).
// Felipe: "entender los criterios, las flexibilidades que tienen estos
// comités evaluadores... para intentar predecir quién va a ganar, nada
// más". El acta se sube con `subirAdjunto(id, archivo, "acta")`.

export type TipoDeDecision = "estricta" | "flexible" | "contra_las_bases";

export interface Aprendizaje {
  id: number;
  codigo: string;
  unidad: string | null;
  organismo: string | null;
  situacion: string;
  decision: string;
  tipo: TipoDeDecision;
  fuente: "caso" | "acta";
  oportunidad_id: number | null;
  creado_en: string;
}

/** Lo que había dicho la comparación de un oferente (decisión 165). */
export interface PronosticoDelOferente {
  puntaje: number | null;
  probabilidad: number | null;
  cumple_bases: "si" | "no" | "dudoso" | null;
  /** Lo pronosticado en cada criterio del acta, en su orden; ausente en las
   *  lecturas de antes del 15-12. */
  puntos?: Array<number | null>;
}

export interface OferenteDelActa {
  nombre: string;
  es_tuya: boolean;
  precio: string;
  estado: "gano" | "evaluada" | "fuera";
  por_que_fuera: string;
  /** Uno por criterio; null si el acta no lo trae. */
  puntos: Array<number | null>;
  /** Por qué perdió puntos en cada criterio, en hasta 4 palabras (decisión
   *  166); vacío si el acta no lo explica. */
  motivos?: string[];
  total: number | null;
  /** Cómo se llama en la comparación (decisión 166). */
  comparado?: string | null;
  pronostico: PronosticoDelOferente | null;
}

export interface LineaDelActa {
  /** Vacío si la licitación se adjudica completa. */
  nombre: string;
  criterios: Array<{ nombre: string; maximo: number | null }>;
  oferentes: OferenteDelActa[];
  que_lo_definio: string;
}

/** El cuadro de puntajes de la comisión, copiado del acta (decisión 165,
 *  14-12). Felipe: "decir esto fue lo que evaluó la comisión, con los
 *  puntajes, con todo". */
export interface EvaluacionDelActa {
  /** «2026-12-11»; null si no se ve. */
  fecha: string | null;
  lineas: LineaDelActa[];
}

export interface LoAprendido {
  ganador: string;
  prediccion: "acerto" | "fallo" | "sin_prediccion";
  por_que: string;
  resumen: string;
  aprendizajes: Array<{
    situacion: string;
    decision: string;
    tipo: TipoDeDecision;
  }>;
  /** null: el acta no trae quién ofertó. Las lecturas de antes de la
   *  decisión 165 no lo tienen. */
  evaluacion?: EvaluacionDelActa | null;
  /** Cuántas decisiones nuevas quedaron en la base. */
  guardados: number;
}

export interface TrabajoDeAprendizaje
  extends Omit<AnalisisDeBases, "resultado"> {
  tipo: "aprendizaje";
  resultado: LoAprendido | null;
}

export interface EstadoDeLoAprendido {
  /** Lo que se sabe de esta comisión (su unidad de compra). */
  comision: Aprendizaje[];
  /** Cuántas decisiones tiene la base, de todas las comisiones. */
  total: number;
  trabajo: TrabajoDeAprendizaje | null;
}

export const getAprendizajes = async (id: number) =>
  (await apiRequest(
    `${API_ROUTES.OPORTUNIDADES}/${id}/aprendizajes`,
    "GET",
  )) as EstadoDeLoAprendido;

export const pedirAprendizaje = async (id: number) =>
  (await apiRequest(
    `${API_ROUTES.OPORTUNIDADES}/${id}/aprendizajes`,
    "POST",
  )) as TrabajoDeAprendizaje;
