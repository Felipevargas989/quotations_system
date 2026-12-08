import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { SupabaseService } from 'src/supabase/supabase.service';
import type { SeccionesDelCatalogo } from './revision-del-servicio';

// Las secciones del catálogo que lee la revisión antes del envío (doc 13
// §«La revisión de lo que lleva»): qué servicio es Principal, Guarnición o
// Postre en cada categoría. Todo filtrado por empresa: la llave de servicio
// salta el RLS. Incluye categorías apagadas: una cotización vieja puede
// usarlas y su caja igual se revisa.

const PAGINA = 1000;

@Injectable()
export class RevisionDelServicioRepository {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(RevisionDelServicioRepository.name);
  }

  private async todas<T>(
    consulta: (
      desde: number,
      hasta: number,
    ) => PromiseLike<{ data: unknown; error: unknown }>,
  ): Promise<T[]> {
    const filas: T[] = [];
    for (let desde = 0; ; desde += PAGINA) {
      const { data, error } = await consulta(desde, desde + PAGINA - 1);
      if (error) throw new Error((error as { message?: string }).message);
      const lote = (data ?? []) as T[];
      filas.push(...lote);
      if (lote.length < PAGINA) break;
    }
    return filas;
  }

  async secciones(companyId: number): Promise<SeccionesDelCatalogo> {
    const db = this.supabase.client;
    const [categorias, secciones, enlaces] = await Promise.all([
      this.todas<{ id: number; name: string }>((d, h) =>
        db
          .from('service_categories')
          .select('id, name')
          .eq('company_id', companyId)
          .order('id')
          .range(d, h),
      ),
      this.todas<{ id: number; name: string }>((d, h) =>
        db
          .from('category_sections')
          .select('id, name')
          .eq('company_id', companyId)
          .order('id')
          .range(d, h),
      ),
      this.todas<{
        variable_service_id: number;
        category_id: number;
        section_id: number | null;
      }>((d, h) =>
        db
          .from('variable_service_categories')
          .select('variable_service_id, category_id, section_id')
          .eq('company_id', companyId)
          .order('id')
          .range(d, h),
      ),
    ]);
    const nombreCategoria = new Map(
      categorias.map((c) => [c.id, c.name.trim()]),
    );
    const nombreSeccion = new Map(secciones.map((s) => [s.id, s.name.trim()]));
    const mapa: SeccionesDelCatalogo = new Map();
    for (const e of enlaces) {
      const categoria = nombreCategoria.get(e.category_id);
      const seccion =
        e.section_id != null ? nombreSeccion.get(e.section_id) : undefined;
      if (!categoria || !seccion) continue;
      let deLaCategoria = mapa.get(categoria);
      if (!deLaCategoria) mapa.set(categoria, (deLaCategoria = new Map()));
      deLaCategoria.set(String(e.variable_service_id), seccion);
    }
    this.logger.info(
      { companyId, categorias: mapa.size },
      'secciones del catálogo para la revisión',
    );
    return mapa;
  }
}
