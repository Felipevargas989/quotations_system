import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { SupabaseService } from 'src/supabase/supabase.service';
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

  private falla(que: string, error: { message: string }): Error {
    this.logger.error({ error }, `Contabilidad: no se pudo ${que}`);
    return new Error(error.message);
  }
}
