import { Injectable } from '@nestjs/common';
import { SupabaseService } from 'src/supabase/supabase.service';

/** Una fila de `uso_de_ia` (migración 228). */
export type FilaDeUsoDeIa = {
  company_id: number;
  funcion: string;
  modelo: string;
  quotation_id: string | null;
  tokens_entrada: number;
  tokens_salida: number;
  tokens_cache_escrita: number;
  tokens_cache_leida: number;
  costo_usd: number | null;
  segundos: number | null;
};

@Injectable()
export class UsoDeIaRepository {
  constructor(private readonly supabase: SupabaseService) {}

  /** La fila lleva su `company_id`: el motor entra con la llave de servicio
   *  y la base no separa las empresas. */
  async anotar(fila: FilaDeUsoDeIa): Promise<void> {
    const { error } = await this.supabase.client.from('uso_de_ia').insert(fila);
    if (error) throw error;
  }
}
