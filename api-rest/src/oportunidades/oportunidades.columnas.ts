// Las columnas que la bandeja y la ficha piden de una oportunidad y de su
// proceso. Viven aparte desde el 01-12-2026: `oportunidades.repository.ts`
// llegó a las 800 líneas (portero) y lo nuevo sale a su archivo.

export const COLUMNAS_DE_LISTA =
  'id, codigo, semaforo, etiquetas, se_hace_en_el_complejo, razon, alertas, estado, responsable_id, leida_con, leida_en, ' +
  'proceso:mp_procesos!inner(tipo, nombre, organismo, organismo_codigo, unidad, comuna, region, monto, fecha_publicacion, fecha_cierre, estado)';

export const COLUMNAS_DE_FICHA =
  'id, codigo, semaforo, etiquetas, se_hace_en_el_complejo, razon, alertas, leida_con, leida_en, estado, responsable_id, notas, quotation_id, exigencias_marcadas, actualizado_en, ' +
  'proceso:mp_procesos!inner(codigo, tipo, nombre, descripcion, organismo, organismo_codigo, unidad, comuna, region, monto, moneda, estado, fecha_publicacion, fecha_cierre, fechas, productos, adjudicacion, acta, primera_vez_visto, actualizado_en)';

// LA BANDEJA EN DOS VIAJES (01-12-2026): qué filas entran en cada parte,
// como filtro `or` de PostgREST.
//  - de_partida: lo que «Por revisar» muestra sin tocar nada. Verdes,
//    amarillas, lo sin leer y las rojas de comuna cercana (el reciclaje,
//    que la pantalla pinta de partida desde el 23-10). Felipe, 01-12: las
//    de comuna cercana llegaban en el segundo viaje y la lista saltaba.
//  - sin_rojas: todo menos las rojas. Lo pedía la app publicada el 01-12;
//    se conserva para que una pestaña vieja no reciba un 400.
export const PARTES = {
  de_partida: 'semaforo.neq.rojo,semaforo.is.null,alertas.cs.{comuna_cercana}',
  sin_rojas: 'semaforo.neq.rojo,semaforo.is.null',
} as const;

export type ParteDeLaBandeja = keyof typeof PARTES;
