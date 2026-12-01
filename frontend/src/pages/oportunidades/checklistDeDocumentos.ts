import { type QuienLoHace, quienLoHace, sonFotos } from "@los-papeles";
import type { DocumentoPedido } from "../../services/exigencias.service";
import type {
  AdjuntoDeOportunidad,
  DocumentoDeEmpresa,
  ResultadoDeBases,
} from "../../services/oportunidades.service";
import { normalizeText } from "../../utils/searchMatch";

/** Una foto o imagen, por su extensión. */
const ES_IMAGEN = /\.(jpe?g|png|webp|heic|gif)$/i;

// EL CHECKLIST DE DOCUMENTOS (19-10). Felipe: "un checklist documental para
// saber si tengo toda la documentación... un cruce de documentación que ya
// tengo en el sistema y documentación que debo conseguir". Cada documento
// que piden las bases contra lo que ya está: la carpeta de «Mi empresa»
// (con su vencimiento contra el cierre) y «Mi postulación» (lo que hizo la
// IA, lo firmado y lo subido a mano). Sin IA: sale igual cada vez.

export type EstadoDelDocumento =
  | "firmado"
  | "en_tu_carpeta"
  | "en_tu_postulacion"
  | "hecho"
  | "lo_arma_la_ia"
  | "vencido"
  | "falta"
  /** Un formulario que, según el análisis, no aplica (el de UTP). */
  | "no_aplica"
  /** Se hace en Mercado Público al ofertar (decisión 119, parte 3b): la
   *  declaración jurada de requisitos para ofertar, el formulario de la
   *  oferta. No se sube. */
  | "portal";

export interface FilaDelChecklist extends DocumentoPedido {
  estado: EstadoDelDocumento;
  detalle: string | null;
}

const normalizar = (t: string) =>
  normalizeText(t).replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();

/** Para un análisis de antes (sin checklist) y para lo subido a mano: a
 *  qué parte de la carpeta corresponde, por el nombre. El orden importa:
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

/** La certificación de que el personal conoce el programa de integridad
 *  (decisión 102): la cubre el programa, que la trae dentro. */
const ES_DEL_PROGRAMA_DE_INTEGRIDAD = /integridad|probidad/;

/** El de UTP solo va si se postula como Unión Temporal de Proveedores
 *  (Felipe, 19-10: "en mi caso no es necesario que lo arme"). */
const ES_DE_UTP = /\butp\b|uniones? temporal(es)? de proveedores/;
const SOLO_SI_UTP = "Solo si postulas como Unión Temporal de Proveedores (UTP)";

/** Estar inscrito y hábil en el Registro de Proveedores (ChileProveedores)
 *  se da por hecho y no va en la lista (Felipe, 19-10: "déjalo como que
 *  siempre estará habilitado... es difícil no tener eso" y "sácalo de los
 *  documentos a entregar, no es necesario"). */
const ES_EL_REGISTRO = /registro (oficial )?de proveedores|chile ?proveedores/;

/** ¿Las bases fijan un plazo desde la emisión («no mayor a 30 días»,
 *  «emitido hace menos de quince (15) días»)? Entonces la vigencia la fijan
 *  ellas y no la fecha de vencimiento que anotó la empresa (decisión 90;
 *  Felipe: "los documentos vencen en función de lo que dicen las bases").
 *  Lo mismo que `fijaUnPlazo` del motor. */
export const fijaUnPlazo = (condicion: string | undefined): boolean =>
  /\b(\d+|quince|treinta|sesenta|noventa)\)?\s*(\(\d+\)\s*)?(dias?|mes(es)?)\b/.test(
    normalizar(condicion ?? ""),
  );

const carpetaPorElNombre = (nombre: string): string =>
  POR_EL_NOMBRE.find(([, patron]) => patron.test(normalizar(nombre)))?.[0] ??
  "otro";

/** «Formulario Anexo N°1», «Anexo_N1_Identificacion.pdf»: el número. */
const numeroDe = (t: string): string | null =>
  /\b(?:anexo|formulario|formato)\s*(?:n\s*[°º.o]*\s*)?(\d+)/.exec(
    normalizar(t),
  )?.[1] ?? null;

const GENERICAS = new Set(
  "certificado declaracion declaraciones jurada juradas simple documento vigente copia formulario anexo registro empresa oferente firmado firmada representante legal para emitido ultimos meses dias desde hasta segun bases".split(
    " ",
  ),
);
const palabrasClave = (t: string) =>
  normalizar(t)
    .split(/[^a-z0-9]+/)
    .filter((p) => p.length >= 4 && !GENERICAS.has(p));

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

const fechaCorta = (iso: string) =>
  iso.slice(0, 10).split("-").reverse().join("-");

const ORDEN_DEL_MOMENTO = { con_la_oferta: 0, al_adjudicar: 1, al_pagar: 2 };
const ORDEN_DE_LA_PARTE = {
  administrativa: 0,
  tecnica: 1,
  economica: 2,
  otra: 3,
};

/** Lo que dice la fila de un papel que hace Eventia y todavía no está. */
const LO_ARMA: Record<"cotizacion" | "propuesta" | "declaracion", string> = {
  // Decisión 120 (08-11): también sin cotización vinculada, con lo
  // postulado y los precios de tu catálogo.
  cotizacion: "Lo arma «Armar postulación» con lo postulado o tu cotización",
  propuesta: "Va en la propuesta técnica de «Armar postulación»",
  declaracion: "Lo arma «Armar postulación» con tus datos de «Mi empresa»",
};

/** ¿Es el mismo papel? La cotización, la propuesta o la misma
 *  declaración. */
const mismoPapel = (a: QuienLoHace, b: QuienLoHace | null): boolean =>
  b !== null &&
  a.quien === b.quien &&
  (a.quien !== "declaracion" ||
    (b.quien === "declaracion" && a.tipo === b.tipo));

export function checklistDeDocumentos(d: {
  r: Pick<ResultadoDeBases, "requisitos" | "formularios" | "documentos">;
  carpeta: DocumentoDeEmpresa[];
  postulacion: AdjuntoDeOportunidad[];
  /** AAAA-MM-DD: el cierre (o hoy), contra el que se vence. */
  corte: string;
}): FilaDelChecklist[] {
  const pedidos = (
    d.r.documentos?.length
      ? d.r.documentos
      : documentosDeUnAnalisisAnterior(d.r)
  ).filter(
    (p) =>
      !ES_EL_REGISTRO.test(normalizar(`${p.nombre} ${p.condicion}`)) &&
      // La factura para cobrar no es de la postulación (Felipe, 19-10: "la
      // factura no es relevante ahora"); la que acredita experiencia se
      // pide con la oferta y se queda.
      !(
        p.cuando !== "con_la_oferta" &&
        ES_UNA_FACTURA.test(normalizar(p.nombre))
      ),
  );
  const masNuevo = <T extends { creado_en: string }>(xs: T[]) =>
    [...xs].sort((a, b) => b.creado_en.localeCompare(a.creado_en))[0];

  const porId = new Map(d.postulacion.map((a) => [a.id, a]));
  /** ¿Es un anexo que la IA llenó desde un archivo del comprador? El
   *  firmado, por su Word si sigue ahí. */
  const delComprador = (a: AdjuntoDeOportunidad) => {
    const w = a.origen === "firmado" ? (porId.get(a.viene_de ?? -1) ?? a) : a;
    return w.origen !== "subido" && w.viene_de != null;
  };
  /** ¿Las bases nombran este formulario y no trajeron su formato? */
  const sinSuFormato = (p: DocumentoPedido) => {
    const numero = numeroDe(p.nombre);
    const suyos = (d.r.formularios ?? []).filter((f) =>
      numero !== null
        ? numeroDe(f.nombre) === numero
        : normalizar(f.nombre) === normalizar(p.nombre),
    );
    return (
      suyos.length > 0 &&
      suyos.every((f) => typeof f.archivo === "string" && !f.archivo.trim())
    );
  };

  /** Decisión 119, parte 3b (08-11): lo que las bases piden sin formato
   *  lo hace Eventia, se hace en el portal o lo sube la empresa (con el
   *  porqué). Felipe: "me arma todos los documentos que necesito subir
   *  según las bases y según la ley". */
  const estadoDelPapel = (
    p: DocumentoPedido,
    q: QuienLoHace,
  ): Omit<FilaDelChecklist, keyof DocumentoPedido> => {
    if (q.quien === "portal") {
      return {
        estado: "portal",
        detalle: "Se hace en Mercado Público al ofertar",
      };
    }
    // Lo que sube la empresa (o lo de UTP, si postula así): lo subido a
    // mano, por sus palabras. Lo de Eventia: su archivo, por su nombre.
    const porSusPalabras = q.quien === "empresa" || q.quien === "no_aplica";
    // Si piden fotos, cualquier imagen subida cuenta, se llame como se llame
    // (01-12, 3904-1131-COT26: «17.- Piscina.jpeg» salía «no está»).
    const esFoto = sonFotos(p.nombre);
    const suyos = porSusPalabras
      ? d.postulacion.filter(
          (a) =>
            palabrasClave(p.nombre).some((c) =>
              normalizar(a.nombre).includes(c),
            ) ||
            (esFoto && ES_IMAGEN.test(a.nombre)),
        )
      : d.postulacion.filter(
          (a) => !delComprador(a) && mismoPapel(q, quienLoHace(a.nombre)),
        );
    const firmado = suyos.find((a) => a.origen === "firmado");
    if (firmado) return { estado: "firmado", detalle: firmado.nombre };
    const subido = suyos.find((a) => a.origen === "subido");
    if (subido) return { estado: "en_tu_postulacion", detalle: subido.nombre };
    if (q.quien === "no_aplica")
      return { estado: "no_aplica", detalle: q.porque };
    if (q.quien === "empresa") {
      // Las fotos del recinto de «Mi empresa» van solas al ZIP (decisión 143).
      const fotos = esFoto
        ? d.carpeta.filter((x) => x.tipo === "fotos_recinto")
        : [];
      if (fotos.length > 0) {
        return {
          estado: "en_tu_carpeta",
          detalle: `${fotos.length} ${fotos.length === 1 ? "foto" : "fotos"} del recinto`,
        };
      }
      return { estado: "falta", detalle: `Lo subes tú: ${q.porque}` };
    }
    const hecho = suyos.find((a) => a.origen === "generado");
    if (hecho) {
      return {
        estado: "hecho",
        detalle: `${q.quien === "propuesta" ? "Hecho por la IA" : "Hecho por Eventia"}, falta firmarlo · ${hecho.nombre}`,
      };
    }
    return { estado: "lo_arma_la_ia", detalle: LO_ARMA[q.quien] };
  };

  const estadoDe = (
    p: DocumentoPedido,
  ): Omit<FilaDelChecklist, keyof DocumentoPedido> => {
    const deUtp = ES_DE_UTP.test(normalizar(`${p.nombre} ${p.condicion}`));
    if (
      p.carpeta === "otro" ||
      (p.carpeta === "formulario" && sinSuFormato(p))
    ) {
      const q = quienLoHace(p.nombre, p.condicion);
      if (q) return estadoDelPapel(p, q);
    }
    if (p.carpeta === "formulario" && !sinSuFormato(p)) {
      const numero = numeroDe(p.nombre);
      const suyos = d.postulacion.filter((a) =>
        numero !== null
          ? numeroDe(a.nombre) === numero
          : palabrasClave(p.nombre).some((c) =>
              normalizar(a.nombre).includes(c),
            ),
      );
      const firmado = suyos.find((a) => a.origen === "firmado");
      if (firmado) return { estado: "firmado", detalle: firmado.nombre };
      const subido = suyos.find((a) => a.origen === "subido");
      if (subido)
        return { estado: "en_tu_postulacion", detalle: subido.nombre };
      const hecho = suyos.find((a) => a.origen === "generado");
      if (hecho)
        return { estado: "hecho", detalle: "Hecho por la IA, falta firmarlo" };
      // Si el análisis dice que ese formulario no aplica, no se arma.
      const delAnalisis = (d.r.formularios ?? []).filter(
        (f) => numero !== null && numeroDe(f.nombre) === numero,
      );
      if (delAnalisis.length > 0 && delAnalisis.every((f) => !f.aplica)) {
        return {
          estado: "no_aplica",
          detalle:
            delAnalisis[0].por_que_no_aplica || (deUtp ? SOLO_SI_UTP : null),
        };
      }
      if (deUtp) return { estado: "no_aplica", detalle: SOLO_SI_UTP };
      return {
        estado: "lo_arma_la_ia",
        detalle: "Lo arma «Armar postulación»",
      };
    }
    // Un documento que el análisis dejó en «otro» se reconoce por su
    // nombre (el certificado de la Inspección del Trabajo, 19-10).
    // Un formulario que llega aquí no trajo su formato: también por su
    // nombre (el «Anexo N°2 Programa de integridad» sin archivo).
    const porSuCarpeta =
      p.carpeta === "otro" || p.carpeta === "formulario"
        ? carpetaPorElNombre(p.nombre)
        : p.carpeta;
    // Decisión 102 (28-10): la certificación de que el personal conoce el
    // programa de integridad va dentro del mismo programa, en su registro
    // de difusión (Felipe: "mientras el representante legal y el
    // coordinador del evento estén, el papel es válido"). Salía «Falta».
    const tipo =
      porSuCarpeta === "dj_trabajadores" &&
      ES_DEL_PROGRAMA_DE_INTEGRIDAD.test(normalizar(p.nombre)) &&
      !d.carpeta.some((x) => x.tipo === "dj_trabajadores")
        ? "programa_integridad"
        : porSuCarpeta;
    if (tipo === "respaldo_experiencia") {
      const n = d.carpeta.filter(
        (x) => x.tipo === "respaldo_experiencia",
      ).length;
      if (n > 0) {
        return {
          estado: "en_tu_carpeta",
          detalle:
            n === 1
              ? "1 respaldo en tu carpeta"
              : `${n} respaldos en tu carpeta`,
        };
      }
    } else if (tipo !== "otro") {
      const doc = masNuevo(d.carpeta.filter((x) => x.tipo === tipo));
      // Si las bases fijan un plazo, manda ese plazo: lo revisa «Validar
      // todo» con la fecha de emisión del documento (decisión 90).
      if (doc && fijaUnPlazo(p.condicion)) {
        return {
          estado: "en_tu_carpeta",
          detalle: `${doc.nombre} · las bases piden: ${p.condicion}`,
        };
      }
      if (doc) {
        return doc.vence && doc.vence < d.corte
          ? {
              estado: "vencido",
              detalle: `${doc.nombre}: venció el ${fechaCorta(doc.vence)}`,
            }
          : {
              estado: "en_tu_carpeta",
              detalle: doc.vence
                ? `${doc.nombre} · vence el ${fechaCorta(doc.vence)}`
                : doc.nombre,
            };
      }
    }
    // Lo de «Mi postulación», reconocido por el nombre: lo subido a mano y,
    // desde la decisión 91, también lo que hizo la IA, como en un
    // formulario. La propuesta técnica firmada de la 1030177-85-COT26 salía
    // como «falta».
    const claves = palabrasClave(p.nombre);
    const suyos = d.postulacion.filter(
      (a) =>
        (tipo !== "otro" && carpetaPorElNombre(a.nombre) === tipo) ||
        claves.some((c) => normalizar(a.nombre).includes(c)),
    );
    const firmado = suyos.find((a) => a.origen === "firmado");
    if (firmado) return { estado: "firmado", detalle: firmado.nombre };
    const subido = suyos.find((a) => a.origen === "subido");
    if (subido) return { estado: "en_tu_postulacion", detalle: subido.nombre };
    const hecho = suyos.find((a) => a.origen === "generado");
    if (hecho)
      return { estado: "hecho", detalle: "Hecho por la IA, falta firmarlo" };
    if (deUtp) return { estado: "no_aplica", detalle: SOLO_SI_UTP };
    if (p.carpeta === "formulario") {
      return {
        estado: "falta",
        detalle: "Las bases no traen su formato: súbelo hecho",
      };
    }
    return { estado: "falta", detalle: null };
  };

  return pedidos
    .map((p) => ({ ...p, ...estadoDe(p) }))
    .sort(
      (a, b) =>
        ORDEN_DEL_MOMENTO[a.cuando] - ORDEN_DEL_MOMENTO[b.cuando] ||
        ORDEN_DE_LA_PARTE[a.parte] - ORDEN_DE_LA_PARTE[b.parte],
    );
}

/** Lo que ya está y lo que falta, para el encabezado. */
export const resumenDelChecklist = (filas: FilaDelChecklist[]) => {
  // Lo del portal no se prepara: se hace al ofertar.
  const conLaOferta = filas.filter(
    (f) =>
      f.cuando === "con_la_oferta" &&
      f.estado !== "no_aplica" &&
      f.estado !== "portal",
  );
  return {
    listos: conLaOferta.filter((f) =>
      ["firmado", "en_tu_carpeta", "en_tu_postulacion"].includes(f.estado),
    ).length,
    faltan: conLaOferta.filter(
      (f) => f.estado === "falta" || f.estado === "vencido",
    ).length,
    total: conLaOferta.length,
  };
};
