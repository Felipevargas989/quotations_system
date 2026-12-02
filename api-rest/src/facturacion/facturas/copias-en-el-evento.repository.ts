import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { SupabaseService } from 'src/supabase/supabase.service';
import type { DocumentoTributario } from './documentos-tributarios.repository';

/**
 * LOS QUE SIGUEN ESPERANDO SU PDF (doc 19 §9.64): lo emitido desde `desde`
 * que todavía no tiene su copia. Lo lee el motor una sola vez, al encender,
 * para retomar sus intentos (`RetomarPdfsAlEncender`). Es para todas las
 * empresas; cada fila trae su `company_id` y lo que se escribe después
 * (`guardarCopiaDelPdf`) lo filtra por él. Aparte de
 * `DocumentosTributariosRepository`, que está en el tope de 800 líneas.
 */
@Injectable()
export class CopiasEnElEventoRepository {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(CopiasEnElEventoRepository.name);
  }

  async esperandoPdf(desde: string): Promise<DocumentoTributario[]> {
    const { data, error } = await this.supabase.client
      .from('documentos_tributarios')
      .select(
        'id, company_id, tipo, ambiente, folio, estado, referencias, total, quotation_id, pdf_path, created_at',
      )
      .eq('estado', 'emitido')
      .is('pdf_path', null)
      .not('folio', 'is', null)
      .gte('created_at', desde)
      .limit(200);
    if (error) throw error;
    return (data ?? []) as unknown as DocumentoTributario[];
  }
}
