import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { BUCKET_PRIVADO } from 'src/storage/storage.service';
import { SupabaseService } from 'src/supabase/supabase.service';

// LA VARITA «ORDENAR PAGOS» Y LO QUE LEE BELIA DE LOS COMPROBANTES (doc 14
// §Ordenar pagos, migración 240). Las cuotas y las piezas se escriben con
// `PaymentsRepository`; acá van las dos tablas nuevas, la descarga del
// comprobante y la cuota nueva. Todo filtra por empresa.

/** Una foto del plan antes de ordenar (`fotos_del_plan_de_pagos`). */
export interface FotoDelPlan {
  id: number;
  cuotas: Array<{
    id: string;
    payment_number: number;
    amount: number;
    due_date: string;
    status: string;
    payment_type: string | null;
    notes: string | null;
  }>;
  pagos: unknown[];
  ordenado_por_nombre: string | null;
  creado_en: string;
}

/** Lo que BelIA leyó de un comprobante (`lecturas_de_comprobantes`). */
export interface LecturaGuardada {
  ruta: string;
  es_comprobante: boolean;
  monto: number | null;
  fecha: string | null;
  medio: string | null;
  /** Voucher de tarjeta (migración 245): el monto es el consumo. */
  propina?: number | null;
  total?: number | null;
  tarjeta?: string | null;
  /** Número de operación y hora (migración 248); nulo: leída antes. */
  operacion?: string | null;
  hora?: string | null;
}

@Injectable()
export class OrdenarPagosRepository {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(OrdenarPagosRepository.name);
  }

  async cotizacionDeLaEmpresa(quotationId: string, companyId: number) {
    const { data, error } = await this.supabase.client
      .from('quotations')
      .select('id')
      .eq('id', quotationId)
      .eq('company_id', companyId)
      .maybeSingle();
    if (error) throw error;
    return !!data;
  }

  /** El comprobante, del balde privado. La ruta ya se verificó por empresa
   *  y cotización (`rutaDelComprobante`). */
  async descargarComprobante(ruta: string): Promise<Buffer> {
    this.logger.info(`descargarComprobante ${ruta}`);
    const { data, error } = await this.supabase.client.storage
      .from(BUCKET_PRIVADO)
      .download(ruta);
    if (error || !data) throw error ?? new Error(`sin datos: ${ruta}`);
    return Buffer.from(await data.arrayBuffer());
  }

  async guardarFoto(foto: {
    company_id: number;
    quotation_id: string;
    cuotas: unknown[];
    pagos: unknown[];
    ordenado_por: string | null;
    ordenado_por_nombre: string | null;
  }): Promise<number> {
    this.logger.info(
      `guardarFoto empresa ${foto.company_id} evento ${foto.quotation_id}`,
    );
    const { data, error } = await this.supabase.client
      .from('fotos_del_plan_de_pagos')
      .insert(foto)
      .select('id')
      .single();
    if (error) throw error;
    return (data as { id: number }).id;
  }

  /** Lo cobrado como adicional en esta cotización (caso 353, migración
   *  241): la suma de lo anotado en cada orden de la varita. */
  async adicionalCobrado(
    companyId: number,
    quotationId: string,
  ): Promise<number> {
    const { data, error } = await this.supabase.client
      .from('fotos_del_plan_de_pagos')
      .select('adicional_cobrado')
      .eq('company_id', companyId)
      .eq('quotation_id', quotationId);
    if (error) throw error;
    return ((data as { adicional_cobrado: number | null }[]) ?? []).reduce(
      (s, f) => s + (Number(f.adicional_cobrado) || 0),
      0,
    );
  }

  /** Lo anotado como adicional al registrar un pago (migración 242). */
  async adicionalDelRegistro(
    companyId: number,
    quotationId: string,
  ): Promise<number> {
    const { data, error } = await this.supabase.client
      .from('adicionales_cobrados')
      .select('monto')
      .eq('company_id', companyId)
      .eq('quotation_id', quotationId);
    if (error) throw error;
    return ((data as { monto: number | null }[]) ?? []).reduce(
      (s, f) => s + (Number(f.monto) || 0),
      0,
    );
  }

  /** «Se cobró un adicional» al registrar un pago (migración 242). */
  async anotarAdicionalDelRegistro(
    companyId: number,
    quotationId: string,
    monto: number,
    creadoPor?: string,
  ) {
    this.logger.info(`anotarAdicionalDelRegistro ${quotationId} ${monto}`);
    const { error } = await this.supabase.client
      .from('adicionales_cobrados')
      .insert({
        company_id: companyId,
        quotation_id: quotationId,
        monto,
        origen: 'registro',
        creado_por: creadoPor ?? null,
      });
    if (error) throw error;
  }

  /** «Se cobró un adicional»: queda en la foto del orden que lo decidió. */
  async anotarAdicional(companyId: number, fotoId: number, monto: number) {
    this.logger.info(`anotarAdicional foto ${fotoId} monto ${monto}`);
    const { error } = await this.supabase.client
      .from('fotos_del_plan_de_pagos')
      .update({ adicional_cobrado: monto })
      .eq('company_id', companyId)
      .eq('id', fotoId);
    if (error) throw error;
  }

  /** La foto más antigua: el plan acordado con el cliente. */
  async planAcordado(
    companyId: number,
    quotationId: string,
  ): Promise<FotoDelPlan | null> {
    this.logger.info(`planAcordado empresa ${companyId} evento ${quotationId}`);
    const { data, error } = await this.supabase.client
      .from('fotos_del_plan_de_pagos')
      .select('id, cuotas, pagos, ordenado_por_nombre, creado_en')
      .eq('company_id', companyId)
      .eq('quotation_id', quotationId)
      .order('creado_en', { ascending: true })
      .order('id', { ascending: true })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return (data as FotoDelPlan | null) ?? null;
  }

  async lecturas(
    companyId: number,
    rutas: string[],
  ): Promise<LecturaGuardada[]> {
    if (rutas.length === 0) return [];
    const { data, error } = await this.supabase.client
      .from('lecturas_de_comprobantes')
      .select(
        'ruta, es_comprobante, monto, fecha, medio, propina, total, tarjeta, operacion, hora',
      )
      .eq('company_id', companyId)
      .in('ruta', rutas);
    if (error) throw error;
    return (data as LecturaGuardada[]) ?? [];
  }

  async guardarLectura(
    l: LecturaGuardada & { company_id: number; quotation_id: string },
  ) {
    const { error } = await this.supabase.client
      .from('lecturas_de_comprobantes')
      .upsert(
        { ...l, leido_en: new Date().toISOString() },
        { onConflict: 'company_id,ruta' },
      );
    if (error) throw error;
  }

  /** Una cuota nueva del plan ordenado (cuando hay más pagos que filas). */
  async crearCuota(cuota: {
    quotation_id: string;
    payment_number: number;
    amount: number;
    due_date: string;
    status: string;
    payment_type: string;
    notes: string | null;
  }): Promise<string> {
    this.logger.info(`crearCuota ${JSON.stringify(cuota)}`);
    const { data, error } = await this.supabase.client
      .from('payments')
      .insert(cuota)
      .select('id')
      .single();
    if (error) throw error;
    return (data as { id: string }).id;
  }
}
