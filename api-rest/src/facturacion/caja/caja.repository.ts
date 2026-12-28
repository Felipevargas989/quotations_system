import { Injectable } from '@nestjs/common';
import { SupabaseService } from 'src/supabase/supabase.service';
import type { ConceptoCobrado } from '../aloha/conceptos';
import type { MedioDePago } from '../facturas/pago-de-la-factura';
import type { DocumentoDelTurno, PagoParaCuadrar } from './cuadre';
import type {
  DecisionDeLaRevision,
  ParteDelPago,
  ResultadoDeLaRevision,
  Validacion,
} from './validacion';
import type { VentaDividida } from './venta-dividida';

/** Un turno de la caja de recepción, como se guarda (migración 199). */
export interface TurnoDeCaja {
  id: number;
  company_id: number;
  caja: string;
  abierta_por: string | null;
  abierta_por_nombre: string;
  abierta_en: string;
  sencillo_inicial: number;
  cerrada_por: string | null;
  cerrada_por_nombre: string | null;
  cerrada_en: string | null;
  declarado_efectivo: number | null;
  declarado_debito: number | null;
  declarado_credito: number | null;
  declarado_transferencia: number | null;
  comentario: string | null;
  revisado_por: string | null;
  revisado_por_nombre: string | null;
  revisado_en: string | null;
  nota_revision: string | null;
  // §9.89 (migración 285); opcionales: las pruebas de antes no los traen.
  validaciones?: Validacion[];
  resultado_revision?: ResultadoDeLaRevision | null;
  revisiones?: DecisionDeLaRevision[];
  /** §9.90: las ventas pagadas con dos medios. */
  ventas_divididas?: VentaDividida[];
}

/** §9.51: lo que se anota en `retiros_de_caja` (la tabla guarda los dos
 *  tipos desde la 208; sin tipo, retiro). */
export type TipoDeMovimiento = 'ingreso' | 'retiro' | 'gasto';

export interface MovimientoDeCaja {
  id: number;
  turno_id: number;
  tipo: TipoDeMovimiento;
  monto: number;
  motivo: string;
  creado_por_nombre: string | null;
  created_at: string;
  // §9.86 (migración 250); opcionales: las pruebas de antes no los traen.
  medio?: MedioDePago;
  despues_del_cierre?: boolean;
  pago_grupo?: string | null;
  cambios?: CambioDeMovimiento[];
  anulado_en?: string | null;
  anulado_por_nombre?: string | null;
}

/** §9.86: una corrección, con lo que el movimiento decía antes. */
export interface CambioDeMovimiento {
  antes: {
    tipo: TipoDeMovimiento;
    monto: number;
    motivo: string;
    medio: MedioDePago;
  };
  por: string | null;
  en: string;
}

/** §9.86: una parte de un pago de evento (un pago puede llenar varias
 *  cuotas: todas llevan el mismo `pago_grupo`). */
export interface ParteDePago {
  pago_grupo: string;
  monto: number;
  medio: string | null;
  creado_en: string;
  numero: number | null;
  cliente: string | null;
}

export interface CorreccionDeCaja {
  id: number;
  documento_id: number | null;
  /** §9.45: o la solicitud de recepción corregida. */
  solicitud_id: number | null;
  medio_antes: string | null;
  medio_despues: string;
  corregido_por_nombre: string | null;
  created_at: string;
}

/** Doc 26 §6: un pago de cabaña registrado en Aloha con la caja abierta
 *  (migración 235). */
export interface PagoDeAlohaDelTurno {
  id: number;
  reserva_id?: string;
  turno_de_caja_id: number;
  codigo: string | null;
  huesped: string | null;
  cabana: string | null;
  monto: number;
  metodo: string;
  medio: PagoParaCuadrar['medio'];
  registrado_en: string;
  /** Doc 26 §7.5: «aloha», entró solo. */
  origen?: 'aloha' | 'eventia';
  /** Qué se cobró (doc 26 §7.3). */
  conceptos?: ConceptoCobrado[] | null;
  /** §9.89: dividido en varios medios; nulo, entero con `medio`. */
  partes?: ParteDelPago[] | null;
  /** §9.89: cada corrección, con lo que decía antes. */
  cambios?: {
    antes: { medio: PagoParaCuadrar['medio']; monto: number }[];
    por: string | null;
    en: string;
  }[];
}

/** Un documento del período, para «Lo vendido» (sprint 3). */
export interface DocumentoVendido {
  id: number;
  tipo: number;
  detalle: DocumentoDelTurno['detalle'];
  turno_de_caja_id: number | null;
  creado_por: string | null;
  /** El evento; sin él, salió de «Nuevo DTE». */
  quotation_id: string | null;
  /** Traída de facturacion.cl (§9.36): no se vendió en Eventia. */
  traida: boolean | null;
}

// Las filas de cada pedido a la base: lo más que entrega de una vez.
const PAGINA = 1000;
// Los id que van en un `in (...)`: que la dirección no se haga eterna.
const TROZO = 300;
const enTrozos = <T>(xs: T[]) =>
  Array.from({ length: Math.ceil(xs.length / TROZO) }, (_, i) =>
    xs.slice(i * TROZO, (i + 1) * TROZO),
  );

/** Los pagos de cabañas que suman en la caja (doc 26 §7 y §7.5): lo que una
 *  persona registró en Eventia y, de lo que llega de Aloha, solo lo que
 *  entró a ese turno. */
const CUENTAN = 'origen.eq.eventia,entrada.eq.en_caja';

const MOVIMIENTO =
  'id, turno_id, tipo, monto, motivo, creado_por_nombre, created_at, medio, despues_del_cierre, pago_grupo, cambios, anulado_en, anulado_por_nombre';

const comoMovimiento = (r: MovimientoDeCaja): MovimientoDeCaja => ({
  ...r,
  // Sin tipo (antes de la 208), retiro. §9.56: el gasto, aparte.
  tipo: r.tipo === 'ingreso' || r.tipo === 'gasto' ? r.tipo : 'retiro',
  monto: Number(r.monto),
  creado_por_nombre: r.creado_por_nombre ?? null,
});

const TURNO =
  'id, company_id, caja, abierta_por, abierta_por_nombre, abierta_en, sencillo_inicial, cerrada_por, cerrada_por_nombre, cerrada_en, declarado_efectivo, declarado_debito, declarado_credito, declarado_transferencia, comentario, revisado_por, revisado_por_nombre, revisado_en, nota_revision, validaciones, resultado_revision, revisiones, ventas_divididas';

const numeros = (t: TurnoDeCaja): TurnoDeCaja => ({
  ...t,
  sencillo_inicial: Number(t.sencillo_inicial),
  declarado_efectivo:
    t.declarado_efectivo == null ? null : Number(t.declarado_efectivo),
  declarado_debito:
    t.declarado_debito == null ? null : Number(t.declarado_debito),
  declarado_credito:
    t.declarado_credito == null ? null : Number(t.declarado_credito),
  declarado_transferencia:
    t.declarado_transferencia == null
      ? null
      : Number(t.declarado_transferencia),
});

/**
 * LA CAJA DE RECEPCIÓN EN LA BASE (doc 19 §9.43, migración 199). Toda
 * consulta va con `company_id`: el motor usa la llave de servicio.
 */
@Injectable()
export class CajaRepository {
  constructor(private readonly supabase: SupabaseService) {}

  private get db() {
    return this.supabase.client;
  }

  /** La caja de recepción abierta de la empresa, si hay. */
  async turnoAbierto(companyId: number): Promise<TurnoDeCaja | null> {
    const { data, error } = await this.db
      .from('turnos_de_caja')
      .select(TURNO)
      .eq('company_id', companyId)
      .eq('caja', 'recepcion')
      .is('cerrada_en', null)
      .maybeSingle();
    if (error) throw error;
    return data ? numeros(data as TurnoDeCaja) : null;
  }

  /** Abre la caja. Si ya hay una abierta, la base lo rechaza (23505). */
  async abrir(fila: {
    company_id: number;
    abierta_por: string | null;
    abierta_por_nombre: string;
    sencillo_inicial: number;
  }): Promise<TurnoDeCaja> {
    const { data, error } = await this.db
      .from('turnos_de_caja')
      .insert([{ ...fila, caja: 'recepcion' }])
      .select(TURNO)
      .single();
    if (error) throw error;
    return numeros(data as TurnoDeCaja);
  }

  /** Cierra la caja con lo declarado; nulo si ya estaba cerrada. */
  async cerrar(
    companyId: number,
    id: number,
    cierre: {
      cerrada_por: string | null;
      cerrada_por_nombre: string;
      declarado_efectivo: number;
      declarado_debito: number;
      declarado_credito: number;
      declarado_transferencia: number;
      comentario: string | null;
      /** §9.49: solo si la empresa cuenta pulseras (la columna es de la
       *  migración 207; sin el dato, el cierre no la nombra). */
      pulseras_contadas?: number | null;
    },
  ): Promise<TurnoDeCaja | null> {
    const { data, error } = await this.db
      .from('turnos_de_caja')
      .update({ ...cierre, cerrada_en: new Date().toISOString() })
      .eq('company_id', companyId)
      .eq('id', id)
      .is('cerrada_en', null)
      .select(TURNO)
      .maybeSingle();
    if (error) throw error;
    return data ? numeros(data as TurnoDeCaja) : null;
  }

  /** Los turnos de la empresa, del más nuevo al más viejo. */
  async turnos(companyId: number, limite = 60): Promise<TurnoDeCaja[]> {
    const { data, error } = await this.db
      .from('turnos_de_caja')
      .select(TURNO)
      .eq('company_id', companyId)
      .order('abierta_en', { ascending: false })
      .limit(limite);
    if (error) throw error;
    return ((data ?? []) as TurnoDeCaja[]).map(numeros);
  }

  /** §9.54: los turnos abiertos desde `desde` (la ventana de 7 días de la
   *  cadena del efectivo), del más nuevo al más viejo. */
  async turnosDesde(companyId: number, desde: string): Promise<TurnoDeCaja[]> {
    const { data, error } = await this.db
      .from('turnos_de_caja')
      .select(TURNO)
      .eq('company_id', companyId)
      .gte('abierta_en', desde)
      .order('abierta_en', { ascending: false });
    if (error) throw error;
    return ((data ?? []) as TurnoDeCaja[]).map(numeros);
  }

  /** §9.53: el turno cerrado de la misma caja abierto justo antes de
   *  `abiertaEn` (para comparar la apertura con su cierre). */
  async turnoAnterior(
    companyId: number,
    caja: string,
    abiertaEn: string,
  ): Promise<TurnoDeCaja | null> {
    const { data, error } = await this.db
      .from('turnos_de_caja')
      .select(TURNO)
      .eq('company_id', companyId)
      .eq('caja', caja)
      .not('cerrada_en', 'is', null)
      .lt('abierta_en', abiertaEn)
      .order('abierta_en', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return data ? numeros(data as TurnoDeCaja) : null;
  }

  async turno(companyId: number, id: number): Promise<TurnoDeCaja | null> {
    const { data, error } = await this.db
      .from('turnos_de_caja')
      .select(TURNO)
      .eq('company_id', companyId)
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    return data ? numeros(data as TurnoDeCaja) : null;
  }

  /** Los ingresos y retiros de esos turnos, por hora (§9.51). Sin los
   *  quitados (§9.86): lo que sale de acá es lo que cuenta. */
  async movimientos(
    companyId: number,
    turnoIds: number[],
  ): Promise<MovimientoDeCaja[]> {
    if (!turnoIds.length) return [];
    const { data, error } = await this.db
      .from('retiros_de_caja')
      .select(MOVIMIENTO)
      .eq('company_id', companyId)
      .in('turno_id', turnoIds)
      .is('anulado_en', null)
      .order('created_at', { ascending: true });
    if (error) throw error;
    return ((data ?? []) as MovimientoDeCaja[]).map(comoMovimiento);
  }

  /** §9.86: los quitados de un turno. No cuentan; se muestran tachados. */
  async movimientosQuitados(
    companyId: number,
    turnoId: number,
  ): Promise<MovimientoDeCaja[]> {
    const { data, error } = await this.db
      .from('retiros_de_caja')
      .select(MOVIMIENTO)
      .eq('company_id', companyId)
      .eq('turno_id', turnoId)
      .not('anulado_en', 'is', null)
      .order('created_at', { ascending: true });
    if (error) throw error;
    return ((data ?? []) as MovimientoDeCaja[]).map(comoMovimiento);
  }

  /** §9.86: corrige o quita un movimiento que sigue contando; falso si no
   *  es de ese turno o ya se quitó. */
  async cambiarMovimiento(
    companyId: number,
    turnoId: number,
    id: number,
    cambio: Partial<
      Pick<
        MovimientoDeCaja,
        | 'tipo'
        | 'monto'
        | 'motivo'
        | 'medio'
        | 'cambios'
        | 'anulado_en'
        | 'anulado_por_nombre'
      >
    > & { anulado_por?: string | null },
  ): Promise<boolean> {
    const { data, error } = await this.db
      .from('retiros_de_caja')
      .update(cambio)
      .eq('company_id', companyId)
      .eq('turno_id', turnoId)
      .eq('id', id)
      .is('anulado_en', null)
      .select('id');
    if (error) throw error;
    return (data ?? []).length > 0;
  }

  /** §9.86: los pagos de eventos con fecha entre esos días (o solo uno). */
  async pagosDeEventos(
    companyId: number,
    q: { desde: string; hasta: string; grupo?: string },
  ): Promise<ParteDePago[]> {
    let consulta = this.db
      .from('payment_transactions')
      .select(
        'pago_grupo, amount, payment_method, created_at, quotations!inner(company_id, quotation_number, clients(name))',
      )
      .eq('quotations.company_id', companyId)
      .gte('transaction_date', q.desde)
      .lte('transaction_date', q.hasta)
      .not('pago_grupo', 'is', null)
      .order('created_at', { ascending: true });
    if (q.grupo) consulta = consulta.eq('pago_grupo', q.grupo);
    const { data, error } = await consulta;
    if (error) throw error;
    return (
      (data ?? []) as unknown as {
        pago_grupo: string;
        amount: number | string;
        payment_method: string | null;
        created_at: string;
        quotations: {
          quotation_number: number | null;
          clients: { name: string | null } | null;
        };
      }[]
    ).map((p) => ({
      pago_grupo: p.pago_grupo,
      monto: Number(p.amount),
      medio: p.payment_method,
      creado_en: p.created_at,
      numero: p.quotations.quotation_number,
      cliente: p.quotations.clients?.name ?? null,
    }));
  }

  /** §9.86: cuáles de esos pagos ya están en alguna caja. */
  async pagosEnCaja(companyId: number, grupos: string[]): Promise<Set<string>> {
    if (!grupos.length) return new Set();
    const { data, error } = await this.db
      .from('retiros_de_caja')
      .select('pago_grupo')
      .eq('company_id', companyId)
      .in('pago_grupo', grupos)
      .is('anulado_en', null);
    if (error) throw error;
    return new Set(
      ((data ?? []) as { pago_grupo: string }[]).map((r) => r.pago_grupo),
    );
  }

  async agregarMovimiento(fila: {
    company_id: number;
    turno_id: number;
    tipo: TipoDeMovimiento;
    monto: number;
    motivo: string;
    creado_por: string | null;
    creado_por_nombre: string;
    medio?: MedioDePago;
    despues_del_cierre?: boolean;
    pago_grupo?: string | null;
  }): Promise<void> {
    const { error } = await this.db.from('retiros_de_caja').insert([fila]);
    if (error) throw error;
  }

  /** Los documentos que entraron a esos turnos. */
  async documentos(
    companyId: number,
    turnoIds: number[],
  ): Promise<(DocumentoDelTurno & { turno_de_caja_id: number })[]> {
    if (!turnoIds.length) return [];
    const { data, error } = await this.db
      .from('documentos_tributarios')
      .select(
        'id, tipo, folio, estado, total, medio_de_pago, emitido_en, detalle, turno_de_caja_id, aloha_reserva_id',
      )
      .eq('company_id', companyId)
      .in('turno_de_caja_id', turnoIds)
      .order('id', { ascending: true });
    if (error) throw error;
    return (
      (data ?? []) as (DocumentoDelTurno & { turno_de_caja_id: number })[]
    ).map((d) => ({ ...d, total: Number(d.total), detalle: d.detalle ?? [] }));
  }

  /** Doc 26 §6: los pagos de cabañas de Aloha de esos turnos que cuentan
   *  en la caja (efectivo o tarjeta, sin los revertidos). */
  async pagosDeAloha(
    companyId: number,
    turnoIds: number[],
  ): Promise<PagoDeAlohaDelTurno[]> {
    if (!turnoIds.length) return [];
    const { data, error } = await this.db
      .from('pagos_de_aloha')
      .select(
        'id, reserva_id, turno_de_caja_id, codigo, huesped, cabana, monto, metodo, medio, registrado_en, conceptos, partes, cambios, origen',
      )
      .eq('company_id', companyId)
      .in('turno_de_caja_id', turnoIds)
      .or(CUENTAN)
      .not('medio', 'is', null)
      .is('revertido_en', null)
      .order('registrado_en', { ascending: true });
    if (error) throw error;
    return ((data ?? []) as PagoDeAlohaDelTurno[]).map((p) => ({
      ...p,
      monto: Number(p.monto),
    }));
  }

  /** El medio de pago de un documento del turno, corregido en la revisión. */
  async cambiarMedio(
    companyId: number,
    turnoId: number,
    documentoId: number,
    medio: string,
  ): Promise<{ medio_antes: string | null } | null> {
    const { data: antes, error: e1 } = await this.db
      .from('documentos_tributarios')
      .select('medio_de_pago')
      .eq('company_id', companyId)
      .eq('id', documentoId)
      .eq('turno_de_caja_id', turnoId)
      .maybeSingle();
    if (e1) throw e1;
    if (!antes) return null;
    const { error } = await this.db
      .from('documentos_tributarios')
      .update({ medio_de_pago: medio })
      .eq('company_id', companyId)
      .eq('id', documentoId)
      .eq('turno_de_caja_id', turnoId);
    if (error) throw error;
    return {
      medio_antes: (antes as { medio_de_pago: string | null }).medio_de_pago,
    };
  }

  async anotarCorreccion(fila: {
    company_id: number;
    turno_id: number;
    documento_id: number | null;
    solicitud_id?: number | null;
    medio_antes: string | null;
    medio_despues: string;
    corregido_por: string | null;
    corregido_por_nombre: string | null;
  }): Promise<void> {
    const { error } = await this.db.from('correcciones_de_caja').insert([fila]);
    if (error) throw error;
  }

  async correcciones(
    companyId: number,
    turnoId: number,
  ): Promise<CorreccionDeCaja[]> {
    const { data, error } = await this.db
      .from('correcciones_de_caja')
      .select(
        'id, documento_id, solicitud_id, medio_antes, medio_despues, corregido_por_nombre, created_at',
      )
      .eq('company_id', companyId)
      .eq('turno_id', turnoId)
      .order('created_at', { ascending: true });
    if (error) throw error;
    return (data ?? []) as CorreccionDeCaja[];
  }

  /** §9.89: lo que cambia la revisión de un turno cerrado. */
  async cambiarTurno(
    companyId: number,
    id: number,
    cambio: Partial<
      Pick<
        TurnoDeCaja,
        | 'validaciones'
        | 'resultado_revision'
        | 'revisiones'
        | 'ventas_divididas'
        | 'revisado_por'
        | 'revisado_por_nombre'
        | 'revisado_en'
        | 'nota_revision'
      >
    >,
  ): Promise<void> {
    const { error } = await this.db
      .from('turnos_de_caja')
      .update(cambio)
      .eq('company_id', companyId)
      .eq('id', id)
      .not('cerrada_en', 'is', null);
    if (error) throw error;
  }

  /** §9.89: con qué se pagó una cabaña de ese turno; falso si ya se quitó. */
  async cambiarPago(
    companyId: number,
    turnoId: number,
    id: number,
    cambio: Pick<PagoDeAlohaDelTurno, 'medio' | 'partes' | 'cambios'>,
  ): Promise<boolean> {
    const { data, error } = await this.db
      .from('pagos_de_aloha')
      .update(cambio)
      .eq('company_id', companyId)
      .eq('turno_de_caja_id', turnoId)
      .or(CUENTAN)
      .eq('id', id)
      .is('revertido_en', null)
      .select('id');
    if (error) throw error;
    return (data ?? []).length > 0;
  }

  /** Las boletas y facturas emitidas del período, por páginas. */
  async documentosDelPeriodo(
    companyId: number,
    desde: string,
    hasta: string,
  ): Promise<DocumentoVendido[]> {
    const filas: DocumentoVendido[] = [];
    for (let fila = 0; ; fila += PAGINA) {
      const { data, error } = await this.db
        .from('documentos_tributarios')
        .select(
          'id, tipo, detalle, turno_de_caja_id, creado_por, quotation_id, traida:respuesta->traida',
        )
        .eq('company_id', companyId)
        .in('tipo', [33, 39])
        .eq('estado', 'emitido')
        .gte('fecha_emision', desde)
        .lte('fecha_emision', hasta)
        .order('id', { ascending: true })
        .range(fila, fila + PAGINA - 1);
      if (error) throw error;
      filas.push(...((data ?? []) as DocumentoVendido[]));
      if (!data || data.length < PAGINA) break;
    }
    return filas;
  }

  /** Los que anuló una nota de crédito emitida (código 1). */
  async anulados(companyId: number, ids: number[]): Promise<Set<number>> {
    const anulados = new Set<number>();
    for (const trozo of enTrozos(ids)) {
      const { data, error } = await this.db
        .from('documentos_tributarios')
        .select('modifica_id')
        .eq('company_id', companyId)
        .eq('tipo', 61)
        .eq('codigo_referencia', 1)
        .eq('estado', 'emitido')
        .in('modifica_id', trozo);
      if (error) throw error;
      for (const d of (data ?? []) as { modifica_id: number }[])
        anulados.add(d.modifica_id);
    }
    return anulados;
  }

  /** Quién abrió cada turno. */
  async nombresDeTurnos(
    companyId: number,
    ids: number[],
  ): Promise<Map<number, string>> {
    const nombres = new Map<number, string>();
    for (const trozo of enTrozos(ids)) {
      const { data, error } = await this.db
        .from('turnos_de_caja')
        .select('id, abierta_por_nombre')
        .eq('company_id', companyId)
        .in('id', trozo);
      if (error) throw error;
      for (const t of (data ?? []) as {
        id: number;
        abierta_por_nombre: string;
      }[])
        nombres.set(t.id, t.abierta_por_nombre);
    }
    return nombres;
  }

  /** El nombre de cada persona por su id de sesión. */
  async nombresDePersonas(
    companyId: number,
    ids: string[],
  ): Promise<Map<string, string>> {
    const nombres = new Map<string, string>();
    for (const trozo of enTrozos(ids)) {
      const { data, error } = await this.db
        .from('user_profiles')
        .select('user_id, full_name')
        .eq('company_id', companyId)
        .in('user_id', trozo);
      if (error) throw error;
      for (const u of (data ?? []) as {
        user_id: string;
        full_name: string | null;
      }[])
        if (u.full_name) nombres.set(u.user_id, u.full_name);
    }
    return nombres;
  }

  /** El tarifario de la empresa: el nombre de hoy y la unidad de cada ítem. */
  async tarifario(
    companyId: number,
  ): Promise<{ id: number; nombre: string; unidad: string }[]> {
    const { data, error } = await this.db
      .from('tarifario_de_boletas')
      .select('id, nombre, unidad')
      .eq('company_id', companyId);
    if (error) throw error;
    return (data ?? []) as { id: number; nombre: string; unidad: string }[];
  }

  /** Los correos de las personas de esos cargos. */
  async correosDe(companyId: number, cargos: string[]): Promise<string[]> {
    if (!cargos.length) return [];
    const { data, error } = await this.db
      .from('user_profiles')
      .select('email')
      .eq('company_id', companyId)
      .in('role', cargos);
    if (error) throw error;
    return [
      ...new Set(
        ((data ?? []) as { email: string | null }[])
          .map((u) => (u.email ?? '').trim())
          .filter(Boolean),
      ),
    ];
  }

  async nombreDeLaEmpresa(companyId: number): Promise<string | null> {
    const { data, error } = await this.db
      .from('companies')
      .select('name')
      .eq('id', companyId)
      .maybeSingle();
    if (error) throw error;
    return (data as { name: string | null } | null)?.name ?? null;
  }
}
