import type { SupabaseService } from 'src/supabase/supabase.service';

/** Anota el PDF en Documentos → Facturas del evento, una sola vez (doc 19
 *  §9.85): si ese archivo ya está anotado en el evento, no se repite. La
 *  parte de la base de `DocumentosTributariosRepository.agregarAlEvento`. */
export async function anotarEnElEvento(
  supabase: SupabaseService,
  quotationId: string,
  nombre: string,
  ruta: string,
): Promise<void> {
  const ya = await supabase.client
    .from('event_documents')
    .select('id')
    .eq('quotation_id', quotationId)
    .eq('file_url', ruta)
    .limit(1);
  if (ya.error) throw ya.error;
  if (ya.data?.length) return;
  const { error } = await supabase.client.from('event_documents').insert({
    quotation_id: quotationId,
    category: 'facturas',
    file_name: nombre,
    file_url: ruta,
  });
  if (error) throw error;
}
