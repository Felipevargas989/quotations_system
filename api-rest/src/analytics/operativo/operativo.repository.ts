import { Injectable, NotFoundException } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { SupabaseService } from 'src/supabase/supabase.service';
import {
  armarEventos,
  hoyEnChile,
  sumarDias,
  type Coordinacion,
  type CuotaDelEvento,
  type EventoCrudo,
  type EventoOperativo,
  type FijoDeLaCotizacion,
  type LineaDeReceta,
  type RecursoDelEvento,
  type ServicioFijoDelCatalogo,
  type SillaDelEvento,
} from './operativo';

/** Lo que se mira hacia adelante: el selector más largo de la pantalla. */
export const DIAS_HACIA_ADELANTE = 15;

/** Una cotización grande aún sin cerrar que cae en el rango. */
export const PERSONAS_DE_UNA_GRANDE = 100;

/** De a cuántos ids por consulta (viajan en la URL; lección de HOY). */
const TANDA = 200;

type Filtro = <T>(
  filas: T[],
  deQue: (fila: T) => string | null | undefined,
) => Promise<T[]>;

export type CotizacionCorta = {
  id: string;
  numero: number | null;
  cliente: string | null;
  fecha: string;
  personas: number | null;
  estado?: string;
  nota?: string | null;
};

export type PanelOperativo = {
  hoy: string;
  hasta: string;
  eventos: EventoOperativo[];
  /** Eventos que ya pasaron y siguen aceptados (nadie los marcó realizados). */
  sinCerrar: CotizacionCorta[];
  /** Cotizaciones grandes enviadas o en negociación con fecha en el rango. */
  porCerrar: CotizacionCorta[];
};

type FilaCotizacion = {
  id: string;
  quotation_number: number | null;
  event_date: string | null;
  event_end_date: string | null;
  people_count: number | null;
  quotation_status?: string;
  comentario_interno?: string | null;
  items?: { fixed_services?: FijoDeLaCotizacion[] } | null;
  clients?: { name: string | null } | null;
};

const enTandas = async <T>(
  ids: readonly (string | number)[],
  leer: (tanda: (string | number)[]) => Promise<T[]>,
): Promise<T[]> => {
  const salida: T[] = [];
  for (let i = 0; i < ids.length; i += TANDA) {
    salida.push(...(await leer(ids.slice(i, i + TANDA))));
  }
  return salida;
};

const corta = (q: FilaCotizacion): CotizacionCorta => ({
  id: q.id,
  numero: q.quotation_number,
  cliente: q.clients?.name ?? null,
  fecha: (q.event_date ?? '').slice(0, 10),
  personas: q.people_count,
});

@Injectable()
export class OperativoRepository {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(OperativoRepository.name);
  }

  /** El panel: de hoy a 15 días, con lo que ve quien pregunta (`ve`, los
   *  tipos de cliente de su cargo, doc 22 §9.8). */
  async panel(
    companyId: number,
    ve: Filtro,
    ahora: Date = new Date(),
  ): Promise<PanelOperativo> {
    this.logger.info(`dashboard operativo company ${companyId}`);
    const db = this.supabase.client;
    const hoy = hoyEnChile(ahora);
    const hasta = sumarDias(hoy, DIAS_HACIA_ADELANTE);
    const COLUMNAS =
      'id, quotation_number, event_date, event_end_date, people_count, items, clients(name)';

    const [enRango, pasadas, abiertas] = await Promise.all([
      db
        .from('quotations')
        .select(COLUMNAS)
        .eq('company_id', companyId)
        .eq('request_type', 'cotizacion')
        .eq('quotation_status', 'aceptada')
        .lte('event_date', `${hasta}T23:59:59`)
        .or(`event_date.gte.${hoy},event_end_date.gte.${hoy}`),
      db
        .from('quotations')
        .select(
          'id, quotation_number, event_date, event_end_date, people_count, clients(name)',
        )
        .eq('company_id', companyId)
        .eq('request_type', 'cotizacion')
        .eq('quotation_status', 'aceptada')
        .lt('event_date', hoy)
        .order('event_date', { ascending: true }),
      db
        .from('quotations')
        .select(
          'id, quotation_number, event_date, event_end_date, people_count, quotation_status, comentario_interno, clients(name)',
        )
        .eq('company_id', companyId)
        .eq('request_type', 'cotizacion')
        .in('quotation_status', ['enviada', 'en_negociacion'])
        .gte('event_date', hoy)
        .lte('event_date', `${hasta}T23:59:59`)
        .gte('people_count', PERSONAS_DE_UNA_GRANDE)
        .order('event_date', { ascending: true }),
    ]);
    if (enRango.error) throw enRango.error;
    if (pasadas.error) throw pasadas.error;
    if (abiertas.error) throw abiertas.error;

    const filas = await ve(
      (enRango.data || []) as unknown as FilaCotizacion[],
      (q) => q.id,
    );
    const ids = filas.map((q) => q.id);
    const eventos: EventoCrudo[] = filas.map((q) => ({
      id: q.id,
      quotation_number: q.quotation_number,
      event_date: q.event_date,
      event_end_date: q.event_end_date,
      people_count: q.people_count,
      cliente: q.clients?.name ?? null,
      fijos: Array.isArray(q.items?.fixed_services)
        ? q.items.fixed_services
        : [],
    }));
    const idsDeFijos = [
      ...new Set(
        eventos
          .flatMap((e) => e.fijos.map((f) => Number(f.codigo)))
          .filter((n) => Number.isFinite(n) && n > 0),
      ),
    ];

    const [catalogo, recetas, recursos, sillas, coordinaciones, cuotas] =
      await Promise.all([
        this.catalogo(companyId, idsDeFijos),
        this.recetas(companyId, idsDeFijos),
        this.recursos(companyId, ids),
        this.sillas(companyId, ids),
        this.coordinaciones(companyId, ids),
        this.cuotas(ids),
      ]);

    const sinCerrar = (
      await ve((pasadas.data || []) as unknown as FilaCotizacion[], (q) => q.id)
    )
      .filter(
        (q) => ((q.event_end_date || q.event_date) ?? '').slice(0, 10) < hoy,
      )
      .map(corta);

    const porCerrar = (
      await ve(
        (abiertas.data || []) as unknown as FilaCotizacion[],
        (q) => q.id,
      )
    ).map((q) => ({
      ...corta(q),
      estado: q.quotation_status,
      nota: q.comentario_interno?.trim().split('\n')[0] || null,
    }));

    return {
      hoy,
      hasta,
      eventos: armarEventos({
        eventos,
        catalogo,
        recetas,
        recursos,
        sillas,
        coordinaciones,
        cuotas,
        hoy,
      }),
      sinCerrar,
      porCerrar,
    };
  }

  private async catalogo(
    companyId: number,
    ids: number[],
  ): Promise<Map<number, ServicioFijoDelCatalogo>> {
    const filas = await enTandas(ids, async (tanda) => {
      const { data, error } = await this.supabase.client
        .from('fixed_services')
        .select('id, no_cost')
        .eq('company_id', companyId)
        .in('id', tanda);
      if (error) throw error;
      return (data || []) as ServicioFijoDelCatalogo[];
    });
    return new Map(filas.map((f) => [Number(f.id), f]));
  }

  private async recetas(
    companyId: number,
    ids: number[],
  ): Promise<LineaDeReceta[]> {
    return enTandas(ids, async (tanda) => {
      const { data, error } = await this.supabase.client
        .from('fixed_service_cost_items')
        .select(
          'fixed_service_id, management_resources(supplier_id, suppliers(name, phone))',
        )
        .eq('company_id', companyId)
        .in('fixed_service_id', tanda);
      if (error) throw error;
      return (
        (data || []) as unknown as {
          fixed_service_id: number;
          management_resources: {
            supplier_id: number | null;
            suppliers: { name: string | null; phone: string | null } | null;
          } | null;
        }[]
      ).map((l) => ({
        fixed_service_id: Number(l.fixed_service_id),
        supplier_id: l.management_resources?.supplier_id ?? null,
        proveedor: l.management_resources?.suppliers?.name ?? null,
        telefono: l.management_resources?.suppliers?.phone ?? null,
      }));
    });
  }

  private async recursos(
    companyId: number,
    ids: string[],
  ): Promise<RecursoDelEvento[]> {
    return enTandas(ids, async (tanda) => {
      const { data, error } = await this.supabase.client
        .from('event_resources')
        .select(
          'quotation_id, origin_fixed_service_id, management_resources(name, supplier_id, suppliers(name, phone))',
        )
        .eq('company_id', companyId)
        .in('quotation_id', tanda);
      if (error) throw error;
      return (
        (data || []) as unknown as {
          quotation_id: string;
          origin_fixed_service_id: number | null;
          management_resources: {
            name: string | null;
            supplier_id: number | null;
            suppliers: { name: string | null; phone: string | null } | null;
          } | null;
        }[]
      ).map((r) => ({
        quotation_id: r.quotation_id,
        origin_fixed_service_id:
          r.origin_fixed_service_id == null
            ? null
            : Number(r.origin_fixed_service_id),
        recurso: r.management_resources?.name ?? null,
        supplier_id: r.management_resources?.supplier_id ?? null,
        proveedor: r.management_resources?.suppliers?.name ?? null,
        telefono: r.management_resources?.suppliers?.phone ?? null,
      }));
    });
  }

  private async sillas(
    companyId: number,
    ids: string[],
  ): Promise<SillaDelEvento[]> {
    return enTandas(ids, async (tanda) => {
      const { data, error } = await this.supabase.client
        .from('event_staff')
        .select('quotation_id, person_id, status, solo_propina')
        .eq('company_id', companyId)
        .in('quotation_id', tanda);
      if (error) throw error;
      return (data || []) as SillaDelEvento[];
    });
  }

  private async coordinaciones(
    companyId: number,
    ids: string[],
  ): Promise<Coordinacion[]> {
    return enTandas(ids, async (tanda) => {
      const { data, error } = await this.supabase.client
        .from('coordinacion_de_proveedores')
        .select(
          'quotation_id, supplier_id, coordinado_por_nombre, coordinado_en',
        )
        .eq('company_id', companyId)
        .in('quotation_id', tanda);
      if (error) throw error;
      return ((data || []) as Coordinacion[]).map((c) => ({
        ...c,
        supplier_id: Number(c.supplier_id),
      }));
    });
  }

  /** Las cuotas de los eventos con lo abonado a cada una. Las cotizaciones
   *  ya vienen filtradas por empresa. */
  private async cuotas(ids: string[]): Promise<CuotaDelEvento[]> {
    const cuotas = await enTandas(ids, async (tanda) => {
      const { data, error } = await this.supabase.client
        .from('payments')
        .select('id, quotation_id, amount, status, due_date')
        .in('quotation_id', tanda);
      if (error) throw error;
      return (data || []) as {
        id: string;
        quotation_id: string;
        amount: number | string | null;
        status: string | null;
        due_date: string | null;
      }[];
    });
    const abonos = await enTandas(
      cuotas.map((c) => c.id),
      async (tanda) => {
        const { data, error } = await this.supabase.client
          .from('payment_transactions')
          .select('payment_id, amount')
          .in('payment_id', tanda);
        if (error) throw error;
        return (data || []) as { payment_id: string; amount: number }[];
      },
    );
    const abonado = new Map<string, number>();
    for (const a of abonos)
      abonado.set(
        a.payment_id,
        (abonado.get(a.payment_id) || 0) + (Number(a.amount) || 0),
      );
    return cuotas.map((c) => ({
      quotation_id: c.quotation_id,
      amount: c.amount,
      status: c.status,
      due_date: c.due_date,
      abonado: abonado.get(c.id) || 0,
    }));
  }

  /** Marca el proveedor como coordinado en ese evento. Repetir no duplica. */
  async marcar(
    companyId: number,
    quotationId: string,
    supplierId: number,
    quien: { id: string; nombre: string | null },
  ) {
    const db = this.supabase.client;
    // Las dos de la empresa: la tabla no lo puede exigir sola.
    const [{ data: prov, error: errProv }, { data: cot, error: errCot }] =
      await Promise.all([
        db
          .from('suppliers')
          .select('id')
          .eq('company_id', companyId)
          .eq('id', supplierId)
          .maybeSingle(),
        db
          .from('quotations')
          .select('id')
          .eq('company_id', companyId)
          .eq('id', quotationId)
          .maybeSingle(),
      ]);
    if (errProv) throw errProv;
    if (errCot) throw errCot;
    if (!prov) throw new NotFoundException('No existe ese proveedor');
    if (!cot) throw new NotFoundException('No existe esa cotización');
    const { data, error } = await db
      .from('coordinacion_de_proveedores')
      .upsert(
        {
          company_id: companyId,
          quotation_id: quotationId,
          supplier_id: supplierId,
          coordinado_por: quien.id,
          coordinado_por_nombre: quien.nombre,
        },
        { onConflict: 'quotation_id,supplier_id', ignoreDuplicates: true },
      )
      .select(
        'quotation_id, supplier_id, coordinado_por_nombre, coordinado_en',
      );
    if (error) throw error;
    return data?.[0] ?? null;
  }

  /** Lo desmarca (borra la fila). */
  async desmarcar(companyId: number, quotationId: string, supplierId: number) {
    const { error } = await this.supabase.client
      .from('coordinacion_de_proveedores')
      .delete()
      .eq('company_id', companyId)
      .eq('quotation_id', quotationId)
      .eq('supplier_id', supplierId);
    if (error) throw error;
    return { ok: true };
  }
}
