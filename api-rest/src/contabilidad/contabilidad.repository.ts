import { BadRequestException, Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { SupabaseService } from 'src/supabase/supabase.service';
import type { Apertura, CuentaDelPlan } from './apertura';
import type { Cierres } from './cierres';
import type {
  AsientoCompleto,
  Balance8,
  LibroDiario,
  LibroMayor,
  PedidoDeLibro,
} from './libros';
import type { DatosDelPanel } from './panel';

const comoParametros = (companyId: number, p: PedidoDeLibro) => ({
  p_company: companyId,
  p_desde: p.desde,
  p_hasta: p.hasta,
  p_busca: p.busca,
  p_limite: p.limite,
  p_salto: p.salto,
});

export type TipoDeDetalle = 'resultado' | 'caja' | 'balance';

export type LineaDelDetalle = {
  nombre: string;
  /** El tipo de cabaña, cuando la línea va dentro de otra. */
  dentro?: string;
  mes: string;
  monto: number;
  proyectado: boolean;
};

// Los libros se leen ya sumados por la base (migración 286): son miles de
// líneas y la pantalla solo muestra los meses.
@Injectable()
export class ContabilidadRepository {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ContabilidadRepository.name);
  }

  async panel(companyId: number): Promise<DatosDelPanel> {
    const { data, error } = await this.supabase.client.rpc(
      'contabilidad_panel',
      { p_company: companyId },
    );
    if (error) throw this.falla('leer el panel', error);
    return data as DatosDelPanel;
  }

  async detalle(
    companyId: number,
    tipo: TipoDeDetalle,
    clave: string,
  ): Promise<LineaDelDetalle[]> {
    const { data, error } = await this.supabase.client.rpc(
      'contabilidad_detalle',
      { p_company: companyId, p_tipo: tipo, p_clave: clave },
    );
    if (error) throw this.falla('leer el detalle', error);
    return data as LineaDelDetalle[];
  }

  async cuentas(
    companyId: number,
  ): Promise<{ codigo: string; nombre: string; clase: string }[]> {
    const { data, error } = await this.supabase.client
      .from('contabilidad_cuentas')
      .select('codigo, nombre, clase')
      .eq('company_id', companyId)
      .order('codigo');
    if (error) throw this.falla('leer las cuentas', error);
    return data;
  }

  async mayor(
    companyId: number,
    codigo: string,
    pedido: PedidoDeLibro,
  ): Promise<LibroMayor> {
    const { data, error } = await this.supabase.client.rpc(
      'contabilidad_mayor',
      { ...comoParametros(companyId, pedido), p_codigo: codigo },
    );
    if (error) throw this.falla('leer el Libro Mayor', error);
    return data as LibroMayor;
  }

  async diario(companyId: number, pedido: PedidoDeLibro): Promise<LibroDiario> {
    const { data, error } = await this.supabase.client.rpc(
      'contabilidad_diario',
      comoParametros(companyId, pedido),
    );
    if (error) throw this.falla('leer el Libro Diario', error);
    return data as LibroDiario;
  }

  async balance8(
    companyId: number,
    desde: string,
    hasta: string,
    provisiones: boolean,
  ): Promise<Balance8> {
    const { data, error } = await this.supabase.client.rpc(
      'contabilidad_balance8',
      {
        p_company: companyId,
        p_desde: desde,
        p_hasta: hasta,
        p_provisiones: provisiones,
      },
    );
    if (error) throw this.falla('leer el Balance de 8 Columnas', error);
    return data as Balance8;
  }

  async asiento(
    companyId: number,
    id: string,
  ): Promise<AsientoCompleto | null> {
    const { data, error } = await this.supabase.client.rpc(
      'contabilidad_asiento',
      { p_company: companyId, p_id: id },
    );
    if (error) throw this.falla('leer el asiento', error);
    return data as AsientoCompleto | null;
  }

  async cierres(companyId: number): Promise<Cierres> {
    const { data, error } = await this.supabase.client.rpc(
      'contabilidad_ver_cierres',
      { p_company: companyId },
    );
    if (error) throw this.falla('leer los cierres', error);
    return data as Cierres;
  }

  /** Falso si el mes ya estaba así. */
  async cerrarMes(
    companyId: number,
    mes: string,
    cerrar: boolean,
    por: string,
  ): Promise<boolean> {
    const { data, error } = await this.supabase.client.rpc(
      'contabilidad_cerrar_mes',
      {
        p_company: companyId,
        p_mes: `${mes}-01`,
        p_cerrar: cerrar,
        p_por: por,
      },
    );
    if (error) throw this.falla(cerrar ? 'cerrar' : 'abrir', error);
    return data as boolean;
  }

  async plan(companyId: number): Promise<CuentaDelPlan[]> {
    const { data, error } = await this.supabase.client.rpc(
      'contabilidad_ver_plan',
      { p_company: companyId },
    );
    if (error) throw this.falla('leer el Plan de Cuentas', error);
    return data as CuentaDelPlan[];
  }

  async cargarPlan(companyId: number, plan: unknown[]): Promise<void> {
    const { error } = await this.supabase.client.rpc(
      'contabilidad_cargar_plan',
      { p_company: companyId, p_plan: plan },
    );
    if (error) throw this.falla('cargar el Plan de Cuentas', error);
  }

  async apertura(companyId: number, anio: number): Promise<Apertura> {
    const { data, error } = await this.supabase.client.rpc(
      'contabilidad_ver_apertura',
      { p_company: companyId, p_anio: anio },
    );
    if (error) throw this.falla('leer la apertura', error);
    return data as Apertura;
  }

  /** La base arma el asiento con los saldos de ese momento. */
  async guardarApertura(companyId: number, anio: number): Promise<void> {
    const { error } = await this.supabase.client.rpc(
      'contabilidad_guardar_apertura',
      { p_company: companyId, p_anio: anio },
    );
    if (error) throw this.falla('guardar la apertura', error);
  }

  /** Sus líneas se van con él. Con enero cerrado, la base no deja. */
  async quitarApertura(companyId: number, anio: number): Promise<void> {
    const { error } = await this.supabase.client
      .from('contabilidad_asientos')
      .delete()
      .eq('company_id', companyId)
      .eq('tipo', 'apertura')
      .eq('origen', 'eventia')
      .eq('fecha', `${anio}-01-01`);
    if (error) throw this.falla('quitar la apertura', error);
  }

  async cargar(
    companyId: number,
    origen: string,
    datos: unknown,
  ): Promise<number> {
    const { data, error } = await this.supabase.client.rpc(
      'contabilidad_cargar',
      { p_company: companyId, p_origen: origen, p_datos: datos },
    );
    if (error) throw this.falla('cargar los libros', error);
    return data as number;
  }

  private falla(que: string, error: { message: string; code?: string }): Error {
    this.logger.error({ error }, `Contabilidad: no se pudo ${que}`);
    // P0001 = una regla de la base (un mes cerrado, un asiento descuadrado):
    // su mensaje es para la persona.
    if (error.code === 'P0001') return new BadRequestException(error.message);
    return new Error(error.message);
  }
}
