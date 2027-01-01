import { BadRequestException, Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { SupabaseService } from 'src/supabase/supabase.service';
import type { CruceSolo, YaCruzado } from './automatico';
import type { FacturaPorPagar, MovimientoPendiente } from './propuesta';

export type CuentaDeBanco = {
  banco: string;
  saldo: number;
  saldo_al: string | null;
  leido_en: string;
};

export type Cruzado = Pick<
  MovimientoPendiente,
  'id' | 'banco' | 'fecha' | 'glosa' | 'monto' | 'cruces'
> & { grupo: string; hecho_por: string | null; hecho_en: string };

/** Lo que la base rechaza a propósito llega con este prefijo. */
const PARA_LA_PERSONA = 'BANCO: ';

/** EL BANCO DE CADA EMPRESA (doc 29 §8, migración 289). */
@Injectable()
export class BancoRepository {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(BancoRepository.name);
  }

  async cuentas(companyId: number): Promise<CuentaDeBanco[]> {
    const { data, error } = await this.supabase.client
      .from('banco_cuentas')
      .select('banco, saldo, saldo_al, leido_en')
      .eq('company_id', companyId)
      .order('saldo', { ascending: false });
    if (error) throw this.falla('leer las cuentas', error);
    return data as CuentaDeBanco[];
  }

  pendientes(companyId: number) {
    return this.funcion<MovimientoPendiente[]>('banco_pendientes', {
      p_company: companyId,
    });
  }

  porPagar(companyId: number) {
    return this.funcion<FacturaPorPagar[]>('banco_por_pagar', {
      p_company: companyId,
    });
  }

  cruzados(companyId: number, mes: string) {
    return this.funcion<Cruzado[]>('banco_cruzados', {
      p_company: companyId,
      p_mes: mes,
    });
  }

  cruzar(
    companyId: number,
    cruce: {
      movimiento: number;
      facturas: number[];
      clase: string;
      detalle: string;
      usuario: string;
    },
  ) {
    return this.funcion<string>('banco_cruzar', {
      p_company: companyId,
      p_movimiento: cruce.movimiento,
      p_recibidos: cruce.facturas,
      p_clase: cruce.clase,
      p_detalle: cruce.detalle,
      p_usuario: cruce.usuario,
    });
  }

  /** Lo que hay que saber de la empresa para cruzar solo (migración 291). */
  loPropio(companyId: number) {
    return this.funcion<{
      rut: string | null;
      nombre: string;
      historia: YaCruzado[];
      deshechos: number[];
    }>('banco_lo_propio', { p_company: companyId });
  }

  /** Devuelve cuántos cruzó. */
  cruzarSolos(companyId: number, cruces: CruceSolo[]) {
    return this.funcion<number>('banco_cruzar_solos', {
      p_company: companyId,
      p_cruces: cruces,
    });
  }

  /** Nada se borra: queda quién lo deshizo. Falso si no había qué deshacer. */
  async deshacer(companyId: number, grupo: string, usuario: string) {
    const { data, error } = await this.supabase.client
      .from('banco_cruces')
      .update({
        deshecho_por: usuario,
        deshecho_en: new Date().toISOString(),
      })
      .eq('company_id', companyId)
      .eq('grupo', grupo)
      .is('deshecho_en', null)
      .select('id');
    if (error) throw this.falla('deshacer el cruce', error);
    return data.length > 0;
  }

  async esperar(companyId: number, movimiento: number, enEspera: boolean) {
    const { data, error } = await this.supabase.client
      .from('banco_movimientos')
      .update({ en_espera: enEspera })
      .eq('company_id', companyId)
      .eq('id', movimiento)
      .select('id');
    if (error) throw this.falla('dejar en espera', error);
    return data.length > 0;
  }

  cargar(companyId: number, origen: string, datos: unknown) {
    return this.funcion<{
      movimientos: number;
      facturas: number;
      cruces: number;
    }>('banco_cargar', {
      p_company: companyId,
      p_origen: origen,
      p_datos: datos,
    });
  }

  private async funcion<T>(
    nombre: string,
    datos: Record<string, unknown>,
  ): Promise<T> {
    const { data, error } = await this.supabase.client.rpc(nombre, datos);
    if (error) {
      if (error.message.startsWith(PARA_LA_PERSONA))
        throw new BadRequestException(
          error.message.slice(PARA_LA_PERSONA.length),
        );
      throw this.falla(nombre, error);
    }
    return data as T;
  }

  private falla(que: string, error: { message: string }): Error {
    this.logger.error({ error }, `Banco: no se pudo ${que}`);
    return new Error(error.message);
  }
}
