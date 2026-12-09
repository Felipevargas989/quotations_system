import type { SupabaseClient } from '@supabase/supabase-js';
import type { DocumentoTributario } from './documentos-tributarios.repository';

// Lo que la pantalla ve: ni el archivo enviado ni la respuesta cruda.
export const COLUMNAS =
  'id, company_id, tipo, ambiente, folio, fecha_emision, estado, receptor, detalle, referencias, neto, exento, iva, total, quotation_id, orden_de_compra_id, porcentaje, modifica_id, codigo_referencia, error, pdf_path, creado_por, emitido_por, emitido_en, created_at, forma_de_pago, vencimiento, medio_de_pago';

/** Lo que lee la lista de Facturación de cada documento (§9.22): además
 *  de sus columnas, el N° del evento, la OC y si fue traído (§9.36); y
 *  el turno de caja y la reserva de Aloha, para su origen (§9.70). */
export const COLUMNAS_DE_LA_LISTA = `${COLUMNAS}, turno_de_caja_id, aloha_reserva_id, origen, traida:respuesta->traida, cotizacion:quotations(quotation_number, cliente:clients(name)), oc:ordenes_de_compra(numero)`;

// Lo que cuenta como facturado: lo emitido y lo que quedó por confirmar
// (puede haber salido: L5). Las notas de crédito restan en el paso 4.
export const FACTURADO = ['emitido', 'por_confirmar', 'enviando'];

export type FilaDeLaLista = DocumentoTributario & {
  cotizacion: {
    quotation_number: number;
    cliente: { name: string | null } | null;
  } | null;
  oc: { numero: string } | null;
  /** §9.36: traída de facturacion.cl (de la respuesta, solo la marca). */
  traida?: boolean | null;
};

/** §9.68: los de otro período que van en la lista por su historia (la
 *  factura de una nota del período, o la nota de una factura), con las
 *  mismas columnas. Cada consulta filtra por company_id (mapa 22). */
export const deLaListaPorIds = async (
  cliente: SupabaseClient,
  companyId: number,
  ids: number[],
) => {
  if (!ids.length) return [];
  const { data, error } = await cliente
    .from('documentos_tributarios')
    .select(COLUMNAS_DE_LA_LISTA)
    .eq('company_id', companyId)
    .in('estado', FACTURADO)
    .in('id', ids);
  if (error) throw error;
  return (data ?? []) as unknown as FilaDeLaLista[];
};
