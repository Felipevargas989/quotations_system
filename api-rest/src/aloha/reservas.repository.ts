import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { SupabaseService } from 'src/supabase/supabase.service';
import { hoyEnChile } from '../oportunidades/analisis/comun';
import type { ReservaDeAlohaApi } from './aloha.client';
import { canalDelCorreo } from './canales';

/** Una reserva de Aloha guardada en Eventia (migración 221). */
export interface ReservaDeAloha {
  reserva_id: string;
  codigo: string | null;
  estado: string | null;
  cabana: string | null;
  numero: string | null;
  huesped: string | null;
  correo: string | null;
  llegada: string | null;
  salida: string | null;
  noches: number | null;
  adultos: number | null;
  total: number;
  pagado: number;
  saldo: number;
  leida_en: string;
  /** Cuándo vio Eventia que subió lo pagado (migración 223). */
  pago_visto_en: string | null;
  /** Pesos dados por boleteados fuera de Eventia (migración 226). */
  boleteado_fuera: number;
  boleteado_fuera_en?: string | null;
  /** Doc 26 §4.3 (migración 249): si no es CLP, `total`, `pagado` y `saldo`
   *  NO son pesos. */
  moneda: string;
  /** Lo pagado en esa moneda, con decimales; nulo en pesos. */
  pagado_en_moneda: number | null;
  /** Doc 26 §7 (migración 251): de qué canal viene y cómo se supo. */
  canal?: string | null;
  canal_fuente?: 'correo' | 'aloha' | 'manual' | null;
  /** Lo pagado antes del día de llegada: no se cobra en recepción. */
  pagado_antes?: number;
  cobro_cerrado_en?: string | null;
}

const COLUMNAS =
  'reserva_id, codigo, estado, cabana, numero, huesped, correo, llegada, salida, noches, adultos, total, pagado, saldo, leida_en, pago_visto_en, boleteado_fuera, boleteado_fuera_en, moneda, pagado_en_moneda, canal, canal_fuente, pagado_antes, cobro_cerrado_en';

/** «168000.00» → 168000. Los montos de Aloha vienen como texto con
 *  decimales; en Chile se boletea en pesos enteros. */
const pesos = (v: string | number | null | undefined) =>
  Math.round(Number(v ?? 0)) || 0;

/** La moneda de la reserva; si Aloha no la dice, pesos (como siempre). */
export const monedaDe = (v: string | null | undefined) =>
  (v ?? '').trim().toUpperCase().slice(0, 3) || 'CLP';

/** La fila que se guarda, desde lo que entrega la API de Aloha. Pura. */
export const filaDeLaReserva = (r: ReservaDeAlohaApi) => {
  const nombre = [r.guest?.first_name, r.guest?.last_name]
    .map((p) => (p ?? '').trim())
    .filter(Boolean)
    .join(' ');
  const moneda = monedaDe(r.currency);
  return {
    reserva_id: r.id,
    codigo: r.code?.slice(0, 40) ?? null,
    estado: r.status?.slice(0, 40) ?? null,
    cabana: r.unit?.name?.replace(/\s+/g, ' ').trim().slice(0, 80) ?? null,
    numero: r.unit?.inventory?.label?.trim().slice(0, 20) ?? null,
    huesped: nombre.slice(0, 120) || null,
    correo: r.guest?.email?.trim().toLowerCase().slice(0, 200) || null,
    llegada: r.start_date ?? null,
    salida: r.end_date ?? null,
    noches: r.nights ?? null,
    adultos: r.adults ?? null,
    total: pesos(r.total_price),
    pagado: pesos(r.paid_amount),
    saldo: pesos(r.balance_due),
    moneda,
    pagado_en_moneda:
      moneda === 'CLP'
        ? null
        : Math.round(Number(r.paid_amount ?? 0) * 100) / 100 || 0,
  };
};

/** ¿Lo que dice Aloha es distinto de lo guardado? Una cancelada que Eventia
 *  nunca tuvo no se guarda. Pura (doc 26 §7). */
export const cambioEnAloha = (
  r: ReservaDeAlohaApi,
  antes: ReservaDeAloha | undefined,
): boolean => {
  const f = filaDeLaReserva(r);
  if (!antes) return !['cancelled', 'no_show'].includes(f.estado ?? '');
  return (
    f.estado !== antes.estado ||
    f.total !== antes.total ||
    f.pagado !== antes.pagado ||
    f.numero !== antes.numero ||
    f.llegada !== antes.llegada ||
    f.salida !== antes.salida
  );
};

/** Cuándo se vio el pago: ahora si lo pagado subió (o es la primera vez
 *  con algo pagado); si no, lo que ya estaba. Pura. */
export const pagoVistoEn = (
  antes: Pick<ReservaDeAloha, 'pagado' | 'pago_visto_en'> | null,
  pagado: number,
  ahora: string,
): string | null => {
  if (pagado > (antes?.pagado ?? 0)) return ahora;
  return antes?.pago_visto_en ?? null;
};

/**
 * Doc 26 §7: lo que se aprende de una reserva al leerla. Lo pagado antes del
 * día de llegada (web, transferencia o el canal) no se cobra en recepción; y
 * el correo de Booking o Expedia dice de dónde viene, si no se sabía. Pura.
 */
export const loDelCobro = (
  antes: Pick<ReservaDeAloha, 'canal' | 'pagado_antes'> | null,
  fila: Pick<ReservaDeAloha, 'llegada' | 'pagado' | 'correo'>,
  hoy: string,
): Partial<Pick<ReservaDeAloha, 'pagado_antes' | 'canal' | 'canal_fuente'>> => {
  const canal = antes?.canal ? null : canalDelCorreo(fila.correo);
  return {
    ...(fila.llegada && hoy < fila.llegada
      ? { pagado_antes: fila.pagado }
      : // Aloha devolvió parte de lo pagado antes: eso ya no está pagado.
        fila.pagado < (antes?.pagado_antes ?? 0)
        ? { pagado_antes: fila.pagado }
        : {}),
    ...(canal ? { canal, canal_fuente: 'correo' as const } : {}),
  };
};

/** Lo que Eventia guarda de las reservas de Aloha. Siempre por empresa. */
@Injectable()
export class ReservasDeAlohaRepository {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ReservasDeAlohaRepository.name);
  }

  async guardar(companyId: number, r: ReservaDeAlohaApi): Promise<void> {
    const fila = filaDeLaReserva(r);
    const antes = await this.una(companyId, r.id);
    const ahora = new Date().toISOString();
    const { error } = await this.supabase.client
      .from('reservas_de_aloha')
      .upsert(
        [
          {
            company_id: companyId,
            ...fila,
            leida_en: ahora,
            pago_visto_en: pagoVistoEn(antes, fila.pagado, ahora),
            ...loDelCobro(antes, fila, hoyEnChile()),
          },
        ],
        { onConflict: 'company_id,reserva_id' },
      );
    if (error) throw error;
    this.logger.info(`reserva de Aloha ${r.code ?? r.id} al día`);
  }

  /** Las reservas que salen desde `desde` (o más adelante), en cualquier
   *  estado: las candidatas a «Por boletear». Cuáles aparecen (check-in o
   *  llegada pasada) lo decide `filasPorBoletear` (doc 26 §5.6). Con lo
   *  pagado en $0 también, para ver en rojo un pago revertido después de
   *  boletear. */
  async candidatas(
    companyId: number,
    desde: string,
  ): Promise<ReservaDeAloha[]> {
    const { data, error } = await this.supabase.client
      .from('reservas_de_aloha')
      .select(COLUMNAS)
      .eq('company_id', companyId)
      .gte('salida', desde)
      .order('llegada', { ascending: true })
      .limit(500);
    if (error) throw error;
    return (data ?? []) as ReservaDeAloha[];
  }

  /** «Ya está boleteada» (doc 26 §4.2): suma lo dado por boleteado fuera
   *  de Eventia. `guardar` no toca estas columnas. */
  async boleteadoFuera(
    companyId: number,
    reservaId: string,
    monto: number,
    quien: string | null,
  ): Promise<void> {
    const { error } = await this.supabase.client
      .from('reservas_de_aloha')
      .update({
        boleteado_fuera: monto,
        boleteado_fuera_por: quien,
        boleteado_fuera_en: new Date().toISOString(),
      })
      .eq('company_id', companyId)
      .eq('reserva_id', reservaId);
    if (error) throw error;
  }

  /** Doc 26 §7: lo que dice el conector de Aloha. Lo elegido a mano manda;
   *  lo pagado antes solo sube. */
  async completar(
    companyId: number,
    reservaId: string,
    canal: string | null,
    pagadoFuera: number,
  ): Promise<void> {
    const r = await this.una(companyId, reservaId);
    if (!r) return;
    const cambios = {
      ...(canal && r.canal_fuente !== 'manual'
        ? { canal, canal_fuente: 'aloha' }
        : {}),
      ...(pagadoFuera > (r.pagado_antes ?? 0)
        ? { pagado_antes: pagadoFuera }
        : {}),
    };
    if (Object.keys(cambios).length)
      await this.cambiar(companyId, reservaId, cambios);
  }

  /** Doc 26 §7: el canal elegido a mano, o el cobro cerrado. */
  async cambiar(
    companyId: number,
    reservaId: string,
    cambios: Record<string, string | number | null | undefined>,
  ): Promise<void> {
    const { error } = await this.supabase.client
      .from('reservas_de_aloha')
      .update(cambios)
      .eq('company_id', companyId)
      .eq('reserva_id', reservaId);
    if (error) throw error;
  }

  async una(
    companyId: number,
    reservaId: string,
  ): Promise<ReservaDeAloha | null> {
    const { data, error } = await this.supabase.client
      .from('reservas_de_aloha')
      .select(COLUMNAS)
      .eq('company_id', companyId)
      .eq('reserva_id', reservaId)
      .maybeSingle();
    if (error) throw error;
    return (data as ReservaDeAloha | null) ?? null;
  }
}
