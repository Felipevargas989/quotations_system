import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { SupabaseService } from 'src/supabase/supabase.service';
import { type DatosDeRespaldo, TIPO_RESPALDO } from './respaldo';

// La empresa como oferente y su carpeta de documentos (migración 126). Toda
// consulta filtra por company_id. Los archivos se suben y borran con
// AdjuntosRepository (el mismo balde privado).

export type Oferente = {
  razon_social: string | null;
  rut: string | null;
  giro: string | null;
  direccion: string | null;
  comuna: string | null;
  region: string | null;
  telefono: string | null;
  correo: string | null;
  representante_nombre: string | null;
  representante_rut: string | null;
  representante_cargo: string | null;
  /** La nacionalidad y la profesión del representante (migración 197,
   *  decisión 121): el Anexo N°1 de Tomé las pedía. */
  representante_nacionalidad: string | null;
  representante_profesion: string | null;
  /** El contacto del representante y del coordinador de la licitación, y
   *  la página web (migración 154, decisión 43). */
  representante_correo: string | null;
  representante_telefono: string | null;
  representante_direccion: string | null;
  coordinador_nombre: string | null;
  coordinador_cargo: string | null;
  coordinador_correo: string | null;
  coordinador_telefono: string | null;
  /** En desuso desde el 19-10 (decisión 47): la página web vive en
   *  Configuración de empresa (`companies.sitio_web`). Queda para no
   *  romper una pantalla abierta de antes; la IA la usa solo si
   *  Configuración no tiene. */
  sitio_web: string | null;
  experiencia: string | null;
  instalaciones: string | null;
  firma_ruta: string | null;
  firma_subida_en: string | null;
  /** Los clientes privados (sus id de Eventia) que se pueden mostrar como
   *  experiencia (decisión 76, migración 164). Los públicos se muestran
   *  solos y los particulares nunca. */
  clientes_que_se_muestran: string[];
};

/** Los datos de texto del oferente (todos menos la lista de clientes). */
export type CampoDelOferente = Exclude<
  keyof Oferente,
  'clientes_que_se_muestran'
>;

export type DocumentoDeEmpresa = {
  id: number;
  tipo: string;
  nombre: string;
  ruta: string;
  tipo_archivo: string;
  bytes: number;
  vence: string | null;
  /** Los datos de un respaldo de experiencia (migración 150). */
  datos: Record<string, unknown> | null;
  creado_en: string;
  quien: { full_name: string | null } | null;
};

export type DocumentoNuevo = {
  company_id: number;
  tipo: string;
  nombre: string;
  ruta: string;
  tipo_archivo: string;
  bytes: number;
  vence: string | null;
  datos?: DatosDeRespaldo | null;
  subido_por: string | null;
};

/** Lo que ya vive en Configuración de empresa: el módulo lo lee, no lo
 *  repite. */
export type EmpresaDeConfiguracion = {
  name: string | null;
  /** El logo (balde público de Supabase); lo usa la propuesta técnica. */
  logo_url?: string | null;
  /** La página web (decisión 47): la misma de los correos y del formulario
   *  público. */
  sitio_web?: string | null;
  /** Los colores de la marca: los usa la cotización de la postulación
   *  (decisión 119), como la cotización que Eventia manda a los clientes. */
  colors?: { primary?: string | null; secondary?: string | null } | null;
  /** El WhatsApp de la empresa (Configuración): es su celular, el que va
   *  donde un formulario pide un celular de contacto o para el pago. */
  whatsapp?: string | null;
  bank_details: {
    rut?: string | null;
    banco?: string | null;
    numero?: string | null;
    titular?: string | null;
    tipo_cuenta?: string | null;
    correo_pagos?: string | null;
  } | null;
};

const COLUMNAS_OFERENTE =
  'razon_social, rut, giro, direccion, comuna, region, telefono, correo, representante_nombre, representante_rut, representante_cargo, representante_nacionalidad, representante_profesion, representante_correo, representante_telefono, representante_direccion, coordinador_nombre, coordinador_cargo, coordinador_correo, coordinador_telefono, sitio_web, experiencia, instalaciones, firma_ruta, firma_subida_en, clientes_que_se_muestran';

const COLUMNAS_DOCUMENTO =
  'id, tipo, nombre, ruta, tipo_archivo, bytes, vence, datos, creado_en, quien:user_profiles(full_name)';

@Injectable()
export class OferenteRepository {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(OferenteRepository.name);
  }

  private get db() {
    return this.supabase.client;
  }

  async oferente(companyId: number): Promise<Oferente | null> {
    const { data, error } = await this.db
      .from('oportunidades_oferente')
      .select(COLUMNAS_OFERENTE)
      .eq('company_id', companyId)
      .maybeSingle();
    if (error) throw error;
    return (data as Oferente | null) ?? null;
  }

  /** El RUT de una persona de la empresa (módulo de Personas, `people`),
   *  por su nombre exacto, sin mayúsculas ni espacios de más. Solo si hay
   *  una sola con ese nombre. Lo usa el armado de los formularios para el
   *  RUT de la coordinadora (01-12): no se escribe en ningún registro. */
  async rutDeLaPersona(
    companyId: number,
    nombre: string,
  ): Promise<string | null> {
    const limpio = nombre.trim().replace(/\s+/g, ' ');
    if (!limpio) return null;
    const { data, error } = await this.db
      .from('people')
      .select('rut')
      .eq('company_id', companyId)
      .ilike(
        'name',
        limpio.replace(/[%_\\]/g, (c) => `\\${c}`),
      )
      .limit(2);
    if (error) throw error;
    const filas = (data ?? []) as Array<{ rut: string | null }>;
    return filas.length === 1 ? filas[0].rut?.trim() || null : null;
  }

  /** Guarda solo lo que viene (un upsert por empresa no toca las demás
   *  columnas). */
  async guardar(companyId: number, cambios: Partial<Oferente>): Promise<void> {
    const { error } = await this.db.from('oportunidades_oferente').upsert(
      {
        company_id: companyId,
        ...cambios,
        actualizado_en: new Date().toISOString(),
      },
      { onConflict: 'company_id' },
    );
    if (error) throw error;
  }

  /** De esos id, los que son clientes de la empresa (decisión 76). */
  async clientesDeLaEmpresa(
    companyId: number,
    ids: readonly string[],
  ): Promise<string[]> {
    if (ids.length === 0) return [];
    const { data, error } = await this.db
      .from('clients')
      .select('id')
      .eq('company_id', companyId)
      .in('id', [...ids]);
    if (error) throw error;
    return ((data ?? []) as Array<{ id: string }>).map((c) => c.id);
  }

  async empresa(companyId: number): Promise<EmpresaDeConfiguracion | null> {
    const { data, error } = await this.db
      .from('companies')
      .select('name, logo_url, bank_details, sitio_web, colors, whatsapp')
      .eq('id', companyId)
      .maybeSingle();
    if (error) throw error;
    return (data as EmpresaDeConfiguracion | null) ?? null;
  }

  async documentos(companyId: number): Promise<DocumentoDeEmpresa[]> {
    const { data, error } = await this.db
      .from('oportunidades_documentos')
      .select(COLUMNAS_DOCUMENTO)
      .eq('company_id', companyId)
      .order('tipo', { ascending: true })
      .order('creado_en', { ascending: false });
    if (error) throw error;
    return (data ?? []) as unknown as DocumentoDeEmpresa[];
  }

  async guardarDocumento(
    documento: DocumentoNuevo,
  ): Promise<DocumentoDeEmpresa> {
    const { data, error } = await this.db
      .from('oportunidades_documentos')
      .insert(documento)
      .select(COLUMNAS_DOCUMENTO)
      .single();
    if (error) throw error;
    return data as unknown as DocumentoDeEmpresa;
  }

  /** Los respaldos de experiencia (decisión 34), del más nuevo al más
   *  viejo: lo que lee la IA para el anexo de experiencia. */
  async respaldos(
    companyId: number,
  ): Promise<Array<DatosDeRespaldo & { archivo: string }>> {
    const { data, error } = await this.db
      .from('oportunidades_documentos')
      .select('nombre, datos')
      .eq('company_id', companyId)
      .eq('tipo', TIPO_RESPALDO)
      .order('creado_en', { ascending: false });
    if (error) throw error;
    return (
      (data ?? []) as Array<{ nombre: string; datos: DatosDeRespaldo | null }>
    )
      .filter((f) => f.datos?.numero)
      .map((f) => ({ ...(f.datos as DatosDeRespaldo), archivo: f.nombre }));
  }

  /** Marca o desmarca un respaldo «No usar» (decisión 56): junta la marca
   *  con sus datos. null = no es un respaldo de la empresa. */
  async marcarNoUsar(
    companyId: number,
    id: number,
    noUsar: boolean,
  ): Promise<DocumentoDeEmpresa | null> {
    const { data: fila, error: errorLeer } = await this.db
      .from('oportunidades_documentos')
      .select('datos')
      .eq('company_id', companyId)
      .eq('id', id)
      .eq('tipo', TIPO_RESPALDO)
      .maybeSingle();
    if (errorLeer) throw errorLeer;
    if (!fila) return null;
    // La marca vieja de «las 10 de siempre» (decisión 53) se va con esta.
    const {
      no_usar: _antes,
      siempre: _deSiempre,
      ...datos
    } = ((fila as { datos: DatosDeRespaldo | null }).datos ??
      {}) as DatosDeRespaldo & { siempre?: boolean };
    void _antes;
    void _deSiempre;
    const { data, error } = await this.db
      .from('oportunidades_documentos')
      .update({ datos: noUsar ? { ...datos, no_usar: true } : datos })
      .eq('company_id', companyId)
      .eq('id', id)
      .eq('tipo', TIPO_RESPALDO)
      .select(COLUMNAS_DOCUMENTO)
      .maybeSingle();
    if (error) throw error;
    return (data as unknown as DocumentoDeEmpresa | null) ?? null;
  }

  /** Borra la fila y devuelve dónde estaba el archivo; null = no era de
   *  esta empresa. */
  async borrarDocumento(
    companyId: number,
    id: number,
  ): Promise<{ ruta: string } | null> {
    const { data, error } = await this.db
      .from('oportunidades_documentos')
      .delete()
      .eq('company_id', companyId)
      .eq('id', id)
      .select('ruta')
      .maybeSingle();
    if (error) throw error;
    return (data as { ruta: string } | null) ?? null;
  }
}
