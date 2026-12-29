import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { SupabaseService } from 'src/supabase/supabase.service';
import {
  SIN_CARGO,
  type PagoAlStaff,
  type PersonaDelStaff,
  type TurnoPagado,
} from './reparto';

const PAGINA = 1000;

type Pagina = PromiseLike<{
  data: unknown;
  error: { message: string } | null;
}>;

/** Lo que se le pagó al staff y en qué cargo trabaja (doc 29 §3.4). Siempre
 *  por empresa, y nunca los datos bancarios de la persona. */
@Injectable()
export class RepartoRepository {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(RepartoRepository.name);
  }

  async pagosAlStaff(
    companyId: number,
    codigo: string,
  ): Promise<PagoAlStaff[]> {
    const filas = await this.todas<{
      debe: number | string;
      haber: number | string;
      asiento: {
        fecha: string;
        glosa: string;
        contraparte: string | null;
        contraparte_rut: string | null;
      };
    }>((a, b) =>
      this.supabase.client
        .from('contabilidad_lineas')
        .select(
          'debe, haber, asiento:contabilidad_asientos!inner(fecha, glosa, contraparte, contraparte_rut)',
        )
        .eq('company_id', companyId)
        .eq('codigo', codigo)
        .order('id')
        .range(a, b),
    );
    return filas.map(({ debe, haber, asiento }) => ({
      nombre: asiento.contraparte ?? asiento.glosa,
      rut: asiento.contraparte_rut,
      mes: asiento.fecha.slice(0, 7),
      monto: Number(haber) - Number(debe),
    }));
  }

  async personasYTurnos(
    companyId: number,
  ): Promise<{ personas: PersonaDelStaff[]; turnos: TurnoPagado[] }> {
    const [cargos, gente, dias] = await Promise.all([
      this.todas<{ id: number; name: string }>((a, b) =>
        this.supabase.client
          .from('management_resources')
          .select('id, name')
          .eq('company_id', companyId)
          .order('id')
          .range(a, b),
      ),
      this.todas<{
        id: number;
        name: string;
        rut: string | null;
        default_role_id: number | null;
      }>((a, b) =>
        this.supabase.client
          .from('people')
          .select('id, name, rut, default_role_id')
          .eq('company_id', companyId)
          .order('id')
          .range(a, b),
      ),
      this.todas<{
        person_id: number;
        role_id: number;
        amount: number | string | null;
        monto_pagado: number | string | null;
      }>((a, b) =>
        this.supabase.client
          .from('event_staff')
          .select('person_id, role_id, amount, monto_pagado')
          .eq('company_id', companyId)
          .eq('kind', 'freelance')
          .not('person_id', 'is', null)
          .not('role_id', 'is', null)
          .order('id')
          .range(a, b),
      ),
    ]);
    const nombre = new Map(cargos.map((c) => [c.id, c.name.trim()]));
    return {
      personas: gente.map((p) => ({
        id: p.id,
        nombre: p.name,
        rut: p.rut,
        cargo: nombre.get(p.default_role_id ?? 0) ?? null,
      })),
      turnos: dias.map((d) => ({
        persona: d.person_id,
        cargo: nombre.get(d.role_id) ?? SIN_CARGO,
        monto: Number(d.monto_pagado ?? d.amount ?? 0),
      })),
    };
  }

  private async todas<T>(
    pagina: (desde: number, hasta: number) => Pagina,
  ): Promise<T[]> {
    const filas: T[] = [];
    for (let i = 0; ; i += PAGINA) {
      const { data, error } = await pagina(i, i + PAGINA - 1);
      if (error) {
        this.logger.error({ error }, 'Reparto: no se pudo leer');
        throw new Error(error.message);
      }
      const tanda = data as T[];
      filas.push(...tanda);
      if (tanda.length < PAGINA) return filas;
    }
  }
}
