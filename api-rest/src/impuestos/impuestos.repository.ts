import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { SupabaseService } from 'src/supabase/supabase.service';
import type { MesDelArchivo } from './archivo';
import type { MesDeImpuestos } from './calculo';

const COLUMNAS =
  'mes, ventas, compras, sin_aceptar, anticipos, honorarios, utm, utm_siguiente, declarado, pagado, registro_al, impuesto_unico';

/** LOS IMPUESTOS DE CADA EMPRESA (doc 29 §9, migración 290). */
@Injectable()
export class ImpuestosRepository {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ImpuestosRepository.name);
  }

  async meses(companyId: number): Promise<MesDeImpuestos[]> {
    const { data, error } = await this.supabase.client
      .from('impuestos_meses')
      .select(COLUMNAS)
      .eq('company_id', companyId)
      .order('mes');
    if (error) throw this.falla('leer los meses', error);
    return data as MesDeImpuestos[];
  }

  /** Reemplaza lo leído del SII; lo escrito a mano no se toca. */
  async guardar(companyId: number, meses: readonly MesDelArchivo[]) {
    const leido_en = new Date().toISOString();
    const { error } = await this.supabase.client.from('impuestos_meses').upsert(
      meses.map((m) => ({ ...m, company_id: companyId, leido_en })),
      { onConflict: 'company_id,mes' },
    );
    if (error) throw this.falla('guardar los meses', error);
  }

  async impuestoUnico(
    companyId: number,
    mes: string,
    monto: number,
    usuario: string,
  ) {
    const { data, error } = await this.supabase.client
      .from('impuestos_meses')
      .update({ impuesto_unico: monto, impuesto_unico_por: usuario })
      .eq('company_id', companyId)
      .eq('mes', mes)
      .select('mes');
    if (error) throw this.falla('guardar el impuesto de los sueldos', error);
    return data.length > 0;
  }

  private falla(que: string, error: { message: string }): Error {
    this.logger.error({ error }, `Impuestos: no se pudo ${que}`);
    return new Error(error.message);
  }
}
