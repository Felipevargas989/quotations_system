import type { DocumentoPedido } from "../../services/exigencias.service";
import type { ResultadoDeBases } from "../../services/oportunidades.service";
import { normalizeText } from "../../utils/searchMatch";

// LOS DOCUMENTOS QUE PIDEN LAS BASES (19-10). Felipe: "un checklist
// documental para saber si tengo toda la documentación". Desde la decisión
// 159.3 (05-12) esta lista solo dice QUÉ piden las bases, en su parte y su
// momento: si cada uno está, lo dice «Validar todo» (`el-veredicto.ts` del
// motor), que lee cada archivo del ZIP. Salió el cruce por el NOMBRE del
// archivo, que decía que faltaba el OS10 de Valle del Sol porque el archivo
// se llama «AUTOIZACION RENOVAC. EMPRESA 2024» (Felipe: "¿podemos dejar de
// hacer parche sobre parche sobre parche?").

const normalizar = (t: string) =>
  normalizeText(t).replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();

/** Para un análisis de antes (sin checklist): a qué parte de la carpeta
 *  corresponde lo que piden las bases, por el texto de las bases. El orden importa:
 *  las declaraciones de los trabajadores nombran el programa. */
const POR_EL_NOMBRE: ReadonlyArray<[string, RegExp]> = [
  ["patente", /patente/],
  ["inicio_actividades", /inicio( de)? actividades|iniciacion de actividades/],
  ["dj_trabajadores", /trabajador/],
  ["programa_integridad", /integridad|probidad/],
  // El F30-1 antes que el F30: «F30-1» también dice «F30». Felipe usa el
  // F30-1 para el de la Inspección del Trabajo de no tener reclamos (19-10).
  [
    "f30_1",
    /\bf ?30 ?1\b|cumplimiento de (las )?obligaciones laborales|reclamos? laborales/,
  ],
  ["f30", /\bf ?30\b|antecedentes laborales|obligaciones laborales/],
  ["f30_1", /inspeccion del trabajo/],
  ["erut", /\be ?rut\b|rut electronico/],
  ["no_quiebra", /quiebra|procedimiento concursal|boletin concursal/],
  // Decisión 89: la deuda fiscal y el informe comercial.
  ["tgr", /tesoreria|\btgr\b|deuda fiscal|certificado de deuda/],
  [
    "dicom",
    /dicom|equifax|informe comercial|antecedentes comerciales|boletin comercial/,
  ],
  [
    "estatutos",
    /estatutos?\b|escritura de constitucion|constitucion de (la )?sociedad/,
  ],
  ["vigencia", /certificado de vigencia|vigencia de la (sociedad|empresa)/],
  ["resolucion_sanitaria", /resolucion(es)? sanitaria|autorizacion sanitaria/],
  ["respaldo_experiencia", /orden(es)? de compra|factura|respaldo/],
];

/** Estar inscrito y hábil en el Registro de Proveedores (ChileProveedores)
 *  se da por hecho y no va en la lista (Felipe, 19-10: "déjalo como que
 *  siempre estará habilitado... es difícil no tener eso" y "sácalo de los
 *  documentos a entregar, no es necesario"). */
const ES_EL_REGISTRO = /registro (oficial )?de proveedores|chile ?proveedores/;

const carpetaPorElNombre = (nombre: string): string =>
  POR_EL_NOMBRE.find(([, patron]) => patron.test(normalizar(nombre)))?.[0] ??
  "otro";

/** «Formulario Anexo N°1», «Anexo_N1_Identificacion.pdf»: el número. */
const numeroDe = (t: string): string | null =>
  /\b(?:anexo|formulario|formato)\s*(?:n\s*[°º.o]*\s*)?(\d+)/.exec(
    normalizar(t),
  )?.[1] ?? null;

const ES_DOCUMENTO =
  /\b(formulario|anexo n|certificado|declaracion jurada|declaraciones juradas|copia de|patente|programa de integridad|registro|boleta|garantia|f ?30|estatutos|escritura|inicio de actividades|resolucion sanitaria)/;

const PARTE: Record<string, DocumentoPedido["parte"]> = {
  administrativo: "administrativa",
  tecnico: "tecnica",
  economico: "economica",
};

/** Para un análisis de antes del 19-10: los formularios y los requisitos
 *  que son documentos. Lo de adjudicar y pagar solo sale volviendo a
 *  analizar. */
export function documentosDeUnAnalisisAnterior(
  r: Pick<ResultadoDeBases, "requisitos" | "formularios">,
): DocumentoPedido[] {
  const formularios = (r.formularios ?? []).filter((f) => f.aplica);
  const numeros = new Set(formularios.map((f) => numeroDe(f.nombre)));
  const documentos: DocumentoPedido[] = formularios.map((f) => ({
    nombre: f.nombre,
    parte:
      f.se_entrega_en === "otra"
        ? "otra"
        : (f.se_entrega_en as DocumentoPedido["parte"]),
    cuando: "con_la_oferta",
    obligatorio: true,
    condicion: "",
    carpeta: "formulario",
    pagina: Number(/\d+/.exec(f.paginas ?? "")?.[0] ?? 0),
  }));
  for (const q of r.requisitos) {
    const texto = normalizar(q.que);
    if (!ES_DOCUMENTO.test(texto) || /^todos? (los|las)\b/.test(texto)) {
      continue;
    }
    const numero = numeroDe(q.que);
    const esFormulario = numero !== null && numeros.has(numero);
    if (!esFormulario) {
      documentos.push({
        nombre: q.que,
        parte: PARTE[q.tipo] ?? "otra",
        cuando: "con_la_oferta",
        obligatorio: q.obligatorio,
        condicion: "",
        // Un análisis de antes del 18-10 no trae los formularios: el
        // «Anexo N°1» de los requisitos es uno.
        carpeta:
          numero !== null || /^(formulario|formato)\b/.test(texto)
            ? "formulario"
            : carpetaPorElNombre(q.que),
        pagina: q.pagina,
      });
    }
    // El de experiencia pide además las copias de sus respaldos.
    if (esFormulario && /orden(es)? de compra|factura/.test(texto)) {
      documentos.push({
        nombre: "Copias de las órdenes de compra o facturas de la experiencia",
        parte: PARTE[q.tipo] ?? "tecnica",
        cuando: "con_la_oferta",
        obligatorio: q.obligatorio,
        condicion: "",
        carpeta: "respaldo_experiencia",
        pagina: q.pagina,
      });
    }
  }
  return documentos;
}

const ES_UNA_FACTURA = /\bfactura\b/;

/** Lo que piden al adjudicar o para el pago no hace falta para postular:
 *  va al final de la lista, como opcional (Felipe, 19-10: "dejar los otros
 *  dos como opcionales, así dejamos una sola lista para efectos de la
 *  postulación"). */
export const esOpcional = (f: Pick<DocumentoPedido, "cuando">): boolean =>
  f.cuando !== "con_la_oferta";

const ORDEN_DEL_MOMENTO = { con_la_oferta: 0, al_adjudicar: 1, al_pagar: 2 };
const ORDEN_DE_LA_PARTE = {
  administrativa: 0,
  tecnica: 1,
  economica: 2,
  otra: 3,
};

/** Lo que piden las bases para postular, al adjudicar y para el pago, en
 *  el orden del portal. Sin el Registro de Proveedores (se da por hecho) ni
 *  la factura para cobrar. */
export function documentosQuePiden(
  r: Pick<ResultadoDeBases, "requisitos" | "formularios" | "documentos">,
): DocumentoPedido[] {
  return (
    r.documentos?.length ? r.documentos : documentosDeUnAnalisisAnterior(r)
  )
    .filter(
      (p) =>
        !ES_EL_REGISTRO.test(normalizar(`${p.nombre} ${p.condicion}`)) &&
        // La factura para cobrar no es de la postulación (Felipe, 19-10:
        // "la factura no es relevante ahora"); la que acredita experiencia
        // se pide con la oferta y se queda.
        !(
          p.cuando !== "con_la_oferta" &&
          ES_UNA_FACTURA.test(normalizar(p.nombre))
        ),
    )
    .sort(
      (a, b) =>
        ORDEN_DEL_MOMENTO[a.cuando] - ORDEN_DEL_MOMENTO[b.cuando] ||
        ORDEN_DE_LA_PARTE[a.parte] - ORDEN_DE_LA_PARTE[b.parte],
    );
}
