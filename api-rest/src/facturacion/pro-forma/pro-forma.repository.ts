import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { BUCKET_PRIVADO } from 'src/storage/storage.service';
import { SupabaseService } from 'src/supabase/supabase.service';
import type { EmisorDeLaProForma } from './hoja-de-la-pro-forma';

/**
 * LO QUE LA PRO FORMA LEE Y DEJA (doc 19 §9.63). Lee los datos del emisor
 * —los de «Mi empresa» (`oportunidades_oferente`: razón social, RUT, giro,
 * domicilio), con el nombre, el logo y los contactos de Configuración de
 * empresa (`companies`)— y, si se pide, deja el PDF en Documentos → «Otros»
 * del evento. NUNCA escribe en `documentos_tributarios`: una pro forma no es
 * un documento tributario.
 *
 * Por qué «Otros» y no «Facturas»: lo que está en Facturas lo leen otras
 * partes como factura —el aviso «Tiene factura en Documentos» de «Por
 * facturar», la factura traída por su folio (que busca el número en el
 * nombre, y el monto de la pro forma lo tiene) y los respaldos de
 * experiencia de las licitaciones—. En «Otros» no la lee nadie más.
 */
export const CATEGORIA_DE_LA_PRO_FORMA = 'otros';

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

  /** El PDF en el balde privado y en Documentos → «Otros» del evento. */
  async guardarEnElEvento(
    quotationId: string,
    ruta: string,
    nombre: string,
    pdf: Buffer,
  ) {
    this.logger.info(`pro forma de ${quotationId} en Documentos`);
    const { error: alSubir } = await this.supabase.client.storage
      .from(BUCKET_PRIVADO)
      .upload(ruta, pdf, { contentType: 'application/pdf', upsert: true });
    if (alSubir) throw alSubir;
    const { data, error } = await this.supabase.client
      .from('event_documents')
      .insert({
        quotation_id: quotationId,
        category: CATEGORIA_DE_LA_PRO_FORMA,
        file_name: nombre,
        file_url: ruta,
      })
      .select('id, file_name, category')
      .single();
    if (error) throw error;
    return data as { id: number; file_name: string; category: string };
  }
}
