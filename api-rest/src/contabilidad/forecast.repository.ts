import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { SupabaseService } from 'src/supabase/supabase.service';
import type { CuentasDeHoy } from './cuentas';
import type {
  FilaDelForecast,
  LibrosDelForecast,
  ReglasDelForecast,
} from './forecast';
import type { ServiciosDelEvento } from './lineas-de-evento';

const PAGINA = 1000;
/** Los ids viajan en la dirección: de a pocos. */
const IDS_POR_LECTURA = 100;

export type EventoAceptado = {
  id: string;
  numero: number;
  cliente: string;
  fecha: string;
  hasta: string;
  total: number;
  personas: number;
};

/** Lo que el forecast lee y guarda (migración 287). Siempre por empresa. */
@Injectable()
export class ForecastRepository {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ForecastRepository.name);
  }

  /** Las empresas que calculan su forecast solas. */
  async empresas(): Promise<number[]> {
    const { data, error } = await this.supabase.client
      .from('contabilidad_forecast')
      .select('company_id')
      .eq('automatico', true);
    if (error) throw this.falla('leer las empresas', error);
    return (data as { company_id: number }[]).map((f) => f.company_id);
  }

  /** Las reglas de la empresa; nulo si nunca las tuvo. */
  async reglas(companyId: number): Promise<{
    parametros: ReglasDelForecast;
    automatico: boolean;
    pagos: Record<string, string>;
    cuentas: CuentasDeHoy | null;
    calculado_en: string | null;
  } | null> {
    const { data, error } = await this.supabase.client
      .from('contabilidad_forecast')
      .select('parametros, automatico, pagos, cuentas, calculado_en')
      .eq('company_id', companyId)
      .maybeSingle();
    if (error) throw this.falla('leer las reglas', error);
    return data as Awaited<ReturnType<ForecastRepository['reglas']>>;
  }

  async deLosLibros(
    companyId: number,
  ): Promise<Pick<LibrosDelForecast, 'ventasPorCotizacion' | 'deudas'>> {
    const { data, error } = await this.supabase.client.rpc(
      'contabilidad_para_el_forecast',
      { p_company: companyId },
    );
    if (error) throw this.falla('leer los libros', error);
    return data as Pick<LibrosDelForecast, 'ventasPorCotizacion' | 'deudas'>;
  }

  /** Los eventos aceptados o realizados desde una fecha. */
  async eventos(companyId: number, desde: string): Promise<EventoAceptado[]> {
    const filas: EventoAceptado[] = [];
    for (let i = 0; ; i += PAGINA) {
      const { data, error } = await this.supabase.client
        .from('quotations')
        .select(
          'id, quotation_number, total_amount, people_count, event_date, event_end_date, cliente:clients(name)',
        )
        .eq('company_id', companyId)
        .in('quotation_status', ['aceptada', 'realizada'])
        .gte('event_date', desde)
        .order('id')
        .range(i, i + PAGINA - 1);
      if (error) throw this.falla('leer los eventos', error);
      const tanda = data as unknown as {
        id: string;
        quotation_number: number;
        total_amount: number | string | null;
        people_count: number | null;
        event_date: string;
        event_end_date: string | null;
        cliente: { name: string | null } | null;
      }[];
      for (const q of tanda) {
        const fecha = q.event_date.slice(0, 10);
        const fin = q.event_end_date?.slice(0, 10) ?? fecha;
        filas.push({
          id: q.id,
          numero: q.quotation_number,
          cliente: q.cliente?.name?.trim() || 'Sin cliente',
          fecha,
          hasta: fin > fecha ? fin : fecha,
          total: Number(q.total_amount) || 0,
          personas: q.people_count ?? 0,
        });
      }
      if (tanda.length < PAGINA) return filas;
    }
  }

  /** Los servicios de esas cotizaciones, por id. */
  async servicios(
    companyId: number,
    ids: string[],
  ): Promise<Map<string, ServiciosDelEvento | null>> {
    const salida = new Map<string, ServiciosDelEvento | null>();
    for (let i = 0; i < ids.length; i += IDS_POR_LECTURA) {
      const { data, error } = await this.supabase.client
        .from('quotations')
        .select('id, items')
        .eq('company_id', companyId)
        .in('id', ids.slice(i, i + IDS_POR_LECTURA));
      if (error) throw this.falla('leer los servicios', error);
      for (const q of data as {
        id: string;
        items: ServiciosDelEvento | null;
      }[])
        salida.set(q.id, q.items);
    }
    return salida;
  }

  /** Los turnos de eventos por pagar, desde un día. */
  async turnos(
    companyId: number,
    desde: string,
  ): Promise<{ dia: string; monto: number }[]> {
    const filas: { dia: string; monto: number }[] = [];
    for (let i = 0; ; i += PAGINA) {
      const { data, error } = await this.supabase.client
        .from('event_staff')
        .select('day, amount')
        .eq('company_id', companyId)
        .eq('kind', 'freelance')
        .gte('day', desde)
        .is('payroll_id', null)
        .gt('amount', 0)
        .order('id')
        .range(i, i + PAGINA - 1);
      if (error) throw this.falla('leer los turnos', error);
      const tanda = data as { day: string; amount: number | string }[];
      filas.push(
        ...tanda.map((t) => ({ dia: t.day, monto: Number(t.amount) })),
      );
      if (tanda.length < PAGINA) return filas;
    }
  }

  async guardar(
    companyId: number,
    filas: FilaDelForecast[],
    cuentas: CuentasDeHoy,
  ): Promise<string> {
    const { data, error } = await this.supabase.client.rpc(
      'contabilidad_guardar_forecast',
      { p_company: companyId, p_filas: filas, p_cuentas: cuentas },
    );
    if (error) throw this.falla('guardar', error);
    return data as string;
  }

  /** Falso si ese proveedor ya no está en la lista. */
  async mesDePago(
    companyId: number,
    clave: string,
    mes: string,
  ): Promise<boolean> {
    const { data, error } = await this.supabase.client.rpc(
      'contabilidad_mes_de_pago',
      { p_company: companyId, p_clave: clave, p_mes: mes },
    );
    if (error) throw this.falla('cambiar el mes de pago', error);
    return data as boolean;
  }

  private falla(que: string, error: { message: string }): Error {
    this.logger.error({ error }, `Forecast: no se pudo ${que}`);
    return new Error(error.message);
  }
}
