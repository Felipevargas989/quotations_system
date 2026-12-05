import type { DocumentoPedido } from "../../services/exigencias.service";
import type {
  EstadoDeLaFila,
  VeredictoDeLaValidacion,
} from "../../services/veredicto.service";

// «Validar todo» de mentira para las pruebas de «Bases y criterios»
// (decisión 159.3): de ahí salen sus documentos y sus sellos.

/** «Validar todo» terminada, con sus filas (decisión 159.3). */
export const validadaCon = (
  filas: Array<[string, EstadoDeLaFila, string?]>,
): VeredictoDeLaValidacion => ({
  cartel: filas.some(([, e]) =>
    ["falta", "vencido", "firmar", "corregir"].includes(e),
  )
    ? "no"
    : "listo",
  filas: filas.map(([que, estado, donde = ""]) => ({
    que,
    estado,
    detalle: [],
    donde,
    de: "ia",
  })),
  vigente: true,
  cambios: [],
  validacion: {
    id: 9,
    estado: "listo",
    creado_en: "2026-12-05T12:00:00Z",
    terminado_en: "2026-12-05T12:02:00Z",
    costo_usd: null,
    error: null,
    resumen: null,
    archivos_leidos: 3,
    no_leidos: [],
  },
});
export const SIN_VALIDAR: VeredictoDeLaValidacion = {
  cartel: "sin_validar",
  filas: [],
  vigente: false,
  cambios: [],
  validacion: null,
};

/** Lo que piden unas bases con su checklist (19-10). */
export const DOCUMENTOS_QUE_PIDEN: DocumentoPedido[] = [
  {
    nombre: "Formulario Anexo N°1 Identificación",
    parte: "administrativa",
    cuando: "con_la_oferta",
    obligatorio: true,
    condicion: "",
    carpeta: "formulario",
    pagina: 16,
  },
  {
    nombre: "Patente municipal",
    parte: "administrativa",
    cuando: "con_la_oferta",
    obligatorio: true,
    condicion: "",
    carpeta: "patente",
    pagina: 9,
  },
  {
    nombre: "Inicio de actividades",
    parte: "administrativa",
    cuando: "con_la_oferta",
    obligatorio: true,
    condicion: "",
    carpeta: "inicio_actividades",
    pagina: 9,
  },
  {
    nombre: "Programa de integridad",
    parte: "administrativa",
    cuando: "con_la_oferta",
    obligatorio: false,
    condicion: "",
    carpeta: "programa_integridad",
    pagina: 11,
  },
  {
    nombre: "Certificado DICOM",
    parte: "administrativa",
    cuando: "al_adjudicar",
    obligatorio: true,
    condicion: "emitido hace menos de 15 días",
    carpeta: "otro",
    pagina: 20,
  },
];
