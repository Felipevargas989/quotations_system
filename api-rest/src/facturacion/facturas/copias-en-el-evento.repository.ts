import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { BUCKET_PRIVADO } from 'src/storage/storage.service';
import { SupabaseService } from 'src/supabase/supabase.service';
import type { DocumentoTributario } from './documentos-tributarios.repository';

/**
 * LO QUE LEE EL REPASO DE LAS COPIAS EN EL EVENTO (doc 19 §9.64): los
 * documentos emitidos de un evento en los últimos días, y si su PDF está en
 * los Documentos del evento y en el balde. Aparte de
 * `DocumentosTributariosRepository`, que ya está en el tope de 800 líneas.
 * El repaso corre por detrás para todas las empresas; cada fila trae su
 * `company_id` y todo lo que se escribe después lo filtra por él.
 */

/** Los días hacia atrás que mira el repaso. */
export const DIAS_DEL_REPASO = 60;

@Injectable()
export class CopiasEnElEventoRepository {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(CopiasEnElEventoRepository.name);
  }

  /** Los emitidos de un evento desde `desde` (ISO) que no tienen su PDF o
   *  no están en los Documentos de su evento. */
  async queFaltanEnSuEvento(desde: string): Promise<DocumentoTributario[]> {
    const { data, error } = await this.supabase.client
      .from('documentos_tributarios')
      .select(
        'id, company_id, tipo, ambiente, folio, estado, referencias, total, quotation_id, pdf_path, created_at',
      )
      .eq('estado', 'emitido')
      .not('quotation_id', 'is', null)
      .not('folio', 'is', null)
      .gte('created_at', desde)
      .order('created_at', { ascending: true })
      .limit(500);
    if (error) throw error;
    const docs = (data ?? []) as unknown as DocumentoTributario[];
    const conPdf = docs.filter((d) => d.pdf_path);
    if (!conPdf.length) return docs;
    const { data: filas, error: e2 } = await this.supabase.client
      .from('event_documents')
      .select('quotation_id, file_url')
      .in('file_url', [...new Set(conPdf.map((d) => d.pdf_path as string))]);
    if (e2) throw e2;
    const enElEvento = new Set(
      ((filas ?? []) as { quotation_id: string; file_url: string }[]).map(
        (f) => `${f.quotation_id}|${f.file_url}`,
      ),
    );
    return docs.filter(
      (d) => !d.pdf_path || !enElEvento.has(`${d.quotation_id}|${d.pdf_path}`),
    );
  }

  /** Si el PDF sigue en el balde (alguien pudo quitarlo de Documentos, y al
   *  quitarlo se borra también el archivo). */
  async existeElPdf(ruta: string): Promise<boolean> {
    const corte = ruta.lastIndexOf('/');
    const carpeta = ruta.slice(0, corte);
    const archivo = ruta.slice(corte + 1);
    const { data, error } = await this.supabase.client.storage
      .from(BUCKET_PRIVADO)
      .list(carpeta, { search: archivo, limit: 100 });
    if (error) throw error;
    return (data ?? []).some((o) => o.name === archivo);
  }

  /** El documento sin su ruta, para pedir el PDF de nuevo. */
  async olvidarElPdf(id: number, companyId: number, ruta: string) {
    const { error } = await this.supabase.client
      .from('documentos_tributarios')
      .update({ pdf_path: null })
      .eq('id', id)
      .eq('company_id', companyId)
      .eq('pdf_path', ruta);
    if (error) throw error;
  }
}
