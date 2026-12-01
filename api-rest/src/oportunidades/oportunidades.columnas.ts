// Las columnas que la bandeja y la ficha piden de una oportunidad y de su
// proceso. Viven aparte desde el 01-12-2026: `oportunidades.repository.ts`
// llegó a las 800 líneas (portero) y lo nuevo sale a su archivo.

export const COLUMNAS_DE_LISTA =
  'id, codigo, semaforo, etiquetas, se_hace_en_el_complejo, razon, alertas, estado, responsable_id, leida_con, leida_en, ' +
  'proceso:mp_procesos!inner(tipo, nombre, organismo, organismo_codigo, unidad, comuna, region, monto, fecha_publicacion, fecha_cierre, estado)';

export const COLUMNAS_DE_FICHA =
  'id, codigo, semaforo, etiquetas, se_hace_en_el_complejo, razon, alertas, leida_con, leida_en, estado, responsable_id, notas, quotation_id, exigencias_marcadas, actualizado_en, ' +
  'proceso:mp_procesos!inner(codigo, tipo, nombre, descripcion, organismo, organismo_codigo, unidad, comuna, region, monto, moneda, estado, fecha_publicacion, fecha_cierre, fechas, productos, adjudicacion, acta, primera_vez_visto, actualizado_en)';
