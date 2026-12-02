import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { SupabaseService } from 'src/supabase/supabase.service';
import type { EmisorDeLaProForma } from './hoja-de-la-pro-forma';

/**
 * LO QUE LA PRO FORMA LEE (doc 19 §9.63). Lee los datos del emisor
 * —los de «Mi empresa» (`oportunidades_oferente`: razón social, RUT, giro,
 * domicilio), con el nombre, el logo y los contactos de Configuración de
 * empresa (`companies`). NO escribe nada: la pro forma es solo para verla
 * (Felipe, 02-12) y nunca va a `documentos_tributarios`.
 */

@Injectable()
export class ProFormaRepository {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ProFormaRepository.name);
  }

  async emisor(
    companyId: number,
  ): Promise<Omit<EmisorDeLaProForma, 'logo'> & { logo_url: string | null }> {
    const [{ data: empresa }, { data: oferente }] = await Promise.all([
      this.supabase.client
        .from('companies')
        .select('name, logo_url, whatsapp, sitio_web')
        .eq('id', companyId)
        .maybeSingle(),
      this.supabase.client
        .from('oportunidades_oferente')
        .select(
          'razon_social, rut, giro, direccion, comuna, region, telefono, correo',
        )
        .eq('company_id', companyId)
        .maybeSingle(),
    ]);
    const c = (empresa ?? {}) as Record<string, string | null>;
    const o = (oferente ?? {}) as Record<string, string | null>;
    return {
      razon_social: o.razon_social || c.name || null,
      rut: o.rut || null,
      giro: o.giro || null,
      direccion: o.direccion || null,
      comuna: o.comuna || null,
      region: o.region || null,
      telefono: o.telefono || c.whatsapp || null,
      correo: o.correo || null,
      sitio_web: c.sitio_web || null,
      logo_url: c.logo_url || null,
    };
  }

  /** El logo de la empresa, adentro de la hoja (`data:`): el navegador que
   *  imprime no sale a internet. Si no se puede traer, la hoja va sin logo. */
  async logoComoDato(url: string): Promise<string | null> {
    if (!/^https:\/\//.test(url)) return null;
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(5_000) });
      const tipo = r.headers.get('content-type') ?? '';
      if (!r.ok || !tipo.startsWith('image/')) return null;
      const bytes = Buffer.from(await r.arrayBuffer());
      if (bytes.length > 2_000_000) return null;
      return `data:${tipo};base64,${bytes.toString('base64')}`;
    } catch {
      this.logger.warn('pro forma: no se pudo traer el logo');
      return null;
    }
  }
}
