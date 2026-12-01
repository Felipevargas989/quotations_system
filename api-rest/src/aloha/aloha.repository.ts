import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { SupabaseService } from 'src/supabase/supabase.service';

export type FirmaDelAviso = 'valida' | 'invalida' | 'sin_secreto';

export type AvisoParaGuardar = {
  companyId: number;
  avisoId: string | null;
  evento: string | null;
  firma: FirmaDelAviso;
  intento: number | null;
  cabeceras: Record<string, string>;
  cuerpo: string;
};

/** La única pieza que escribe los avisos de Aloha (doc 26 §3). */
@Injectable()
export class AlohaRepository {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AlohaRepository.name);
  }

  /** Guarda el aviso tal como llegó. Un aviso válido repetido (Aloha
   *  entrega «al menos una vez») choca con el índice único y se ignora:
   *  devuelve `false` en ese caso. */
  async guardar(aviso: AvisoParaGuardar): Promise<boolean> {
    const { error } = await this.supabase.client
      .from('avisos_de_aloha')
      .insert({
        company_id: aviso.companyId,
        aviso_id: aviso.avisoId,
        evento: aviso.evento,
        firma: aviso.firma,
        intento: aviso.intento,
        cabeceras: aviso.cabeceras,
        cuerpo: aviso.cuerpo,
      });
    if (!error) return true;
    if (error.code === '23505') {
      this.logger.info(`aviso de Aloha ${aviso.avisoId} repetido: ignorado`);
      return false;
    }
    throw error;
  }
}
