import { Injectable } from '@nestjs/common';
import { SupabaseService } from 'src/supabase/supabase.service';

/** La conexión de una empresa con Aloha (migración 251), cifrada. */
export interface Conexion {
  company_id: number;
  cliente_id: string;
  vuelta: string;
  permiso_cifrado: string | null;
  renovacion_cifrada: string | null;
  vence_en: string | null;
  estado: string | null;
  verificador_cifrado: string | null;
  estado_vence_en: string | null;
  conectado_por_nombre: string | null;
  conectado_en: string | null;
  ultimo_error: string | null;
}

@Injectable()
export class ConexionConAlohaRepository {
  constructor(private readonly supabase: SupabaseService) {}

  private get tabla() {
    return this.supabase.client.from('conexion_con_aloha');
  }

  async de(companyId: number): Promise<Conexion | null> {
    const { data, error } = await this.tabla
      .select('*')
      .eq('company_id', companyId)
      .maybeSingle();
    if (error) throw error;
    return (data as Conexion | null) ?? null;
  }

  async porEstado(estado: string): Promise<Conexion | null> {
    const { data, error } = await this.tabla
      .select('*')
      .eq('estado', estado)
      .maybeSingle();
    if (error) throw error;
    return (data as Conexion | null) ?? null;
  }

  async guardar(
    c: Partial<Conexion> &
      Pick<Conexion, 'company_id' | 'cliente_id' | 'vuelta'>,
  ): Promise<void> {
    const { error } = await this.tabla.upsert([c], {
      onConflict: 'company_id',
    });
    if (error) throw error;
  }

  async cambiar(companyId: number, c: Partial<Conexion>): Promise<void> {
    const { error } = await this.tabla.update(c).eq('company_id', companyId);
    if (error) throw error;
  }
}
