import { Injectable } from '@nestjs/common';
import { SupabaseService } from 'src/supabase/supabase.service';
import type { ProcesoPasado } from '../historia/anterior';
import type { ProcesoDeLaZona, ProcesoReciente } from '../historia/mercado';
import type { ProcesoParaLeer } from '../lectura/lectura.service';
import { codigosDeRegiones } from '../mercado-publico/mapeo';
import {
  type FilaDeLaZona,
  procesoDeLaZona,
  procesoParaLeer,
  regionesDelMercado,
} from './mercado-de-la-zona';

// Lo que «Se viene» y los competidores leen del mercado (decisión 106):
// las licitaciones del rubro de los últimos 3 años en las regiones de la
// empresa, con sus ganadores. Dato público, sin empresa. Se guarda 10
// minutos en memoria: el mercado cambia de noche.
// Desde la decisión 109 (migración 172) se lee la capa resumida,
// `mercado_compras`: los ganadores ya vienen armados y con el RUT limpio, y
// se pide una región a la vez, por su código oficial (el mismo que usa el
// radar con la API de Compra Ágil), en orden de código y por su índice: 15 ms
// la página en el laboratorio, contra casi un segundo de la vista. Si la
// capa todavía está vacía, se lee la vista de la 169 como antes.
// Se pagina por código (después del último), no con «range»: saltarse
// miles de filas para llegar a la página siguiente pasaba el tope de
// tiempo de la base (medido en el laboratorio el 28-10).
// También de aquí sale «quién ganó el año anterior» (decisión 109): la
// historia ya no se pide a la API.
// El rubro es «la marca» de la 101, la de eventos y alimentación, que mira
// el nombre de la compra y el código de lo que se compra (decisión 112). La
// categoría de ChileCompra no sirve para esto: un comprador puede esconder
// una licitación en otra categoría.

const COMPRAS = 'mercado_compras';
const VISTA = 'mercado_licitaciones_con_ganadores';
const COLUMNAS_DE_LA_VISTA =
  'codigo, nombre, organismo, organismo_codigo, unidad, comuna, region, fecha_publicacion, fecha_cierre, monto_estimado, oferentes, rubros, ganadores';
/** Las mismas columnas en la capa resumida: el monto estimado es `monto`. */
const COLUMNAS_DE_COMPRAS =
  'codigo, nombre, organismo, organismo_codigo, unidad, comuna, region, fecha_publicacion, fecha_cierre, monto_estimado:monto, oferentes, rubros, ganadores';
/** Como la historia del radar: algo más de 3 años. */
const MESES_DE_LA_ZONA = 38;
/** «El año anterior» se busca entre 6 y 30 meses atrás (`anteriorDe`). */
const MESES_DEL_ANTERIOR = 31;
/** Lo de este año para «ya salió» (decisión 110): los últimos 8 meses. */
const DIAS_DE_LO_RECIENTE = 240;
const COLUMNAS_DE_LO_RECIENTE =
  'codigo, nombre, organismo, organismo_codigo, fecha_publicacion';
/** PostgREST no entrega más de mil filas por pedido. */
const PAGINA = 1000;
/** De a cuántos códigos se pregunta (la URL tiene tope). */
const LOTE = 100;
const VIGENCIA_MS = 10 * 60_000;
/** Cuántas respuestas de «el año anterior» se recuerdan a la vez. */
const ANTERIORES_EN_MEMORIA = 30;

@Injectable()
export class MercadoDeLaZonaRepository {
  private readonly guardadas = new Map<
    string,
    { en: number; procesos: ProcesoDeLaZona[] }
  >();

  private capa: { en: number; hay: boolean } | null = null;
  private readonly recientes = new Map<
    string,
    { en: number; procesos: ProcesoReciente[] }
  >();
  /** «Quién ganó el año anterior», por conjunto de compradores. */
  private readonly anteriores = new Map<
    string,
    { en: number; procesos: ProcesoPasado[] }
  >();

  constructor(private readonly supabase: SupabaseService) {}

  private get db() {
    return this.supabase.client;
  }

  /** ¿Ya tiene algo la capa resumida? Se mira una vez cada 10 minutos. */
  private async hayCapa(): Promise<boolean> {
    if (this.capa && Date.now() - this.capa.en < VIGENCIA_MS) {
      return this.capa.hay;
    }
    const { data, error } = await this.db
      .from(COMPRAS)
      .select('codigo')
      .limit(1);
    if (error) throw error;
    this.capa = { en: Date.now(), hay: (data ?? []).length > 0 };
    return this.capa.hay;
  }

  async procesosDeLaZona(regiones: string[]): Promise<ProcesoDeLaZona[]> {
    const codigos = codigosDeRegiones(regiones);
    if (codigos.length === 0) return [];
    const clave = codigos.join('|');
    const guardada = this.guardadas.get(clave);
    if (guardada && Date.now() - guardada.en < VIGENCIA_MS) {
      return guardada.procesos;
    }
    const desde = new Date();
    desde.setUTCMonth(desde.getUTCMonth() - MESES_DE_LA_ZONA);
    const dia = desde.toISOString().slice(0, 10);
    const filas: FilaDeLaZona[] = [];
    for (const region of codigos) {
      filas.push(...(await this.deLaCapaResumida(region, dia)));
    }
    if (filas.length === 0) {
      filas.push(...(await this.deLaVista(regionesDelMercado(regiones), dia)));
    }
    const procesos = filas.map(procesoDeLaZona);
    this.guardadas.set(clave, { en: Date.now(), procesos });
    return procesos;
  }

  /** Las licitaciones del rubro de una región, desde `mercado_compras`. */
  private async deLaCapaResumida(
    region: number,
    desde: string,
  ): Promise<FilaDeLaZona[]> {
    const filas: FilaDeLaZona[] = [];
    for (let ultimo = ''; ; ) {
      let consulta = this.licitacionesDelRubro()
        .eq('region_codigo', region)
        .gte('mes', desde)
        .order('codigo', { ascending: true })
        .limit(PAGINA);
      if (ultimo) consulta = consulta.gt('codigo', ultimo);
      const { data, error } = await consulta;
      if (error) throw error;
      const pagina = (data ?? []) as unknown as FilaDeLaZona[];
      filas.push(...pagina);
      if (pagina.length < PAGINA) return filas;
      ultimo = pagina[pagina.length - 1].codigo;
    }
  }

  /** Las licitaciones del rubro en la capa resumida: las de «la marca». */
  private licitacionesDelRubro() {
    return this.db
      .from(COMPRAS)
      .select(COLUMNAS_DE_COMPRAS)
      .eq('tipo', 'licitacion')
      .eq('del_rubro', true);
  }

  /** «Quién ganó el año anterior» (decisión 109): lo adjudicado de estos
   *  compradores en la capa resumida, solo licitaciones del rubro de la
   *  empresa y de los últimos 31 meses. null = la capa todavía está vacía:
   *  el que llama usa la historia del radar, como antes. */
  async historialDeOrganismos(
    organismos: string[],
  ): Promise<ProcesoPasado[] | null> {
    if (!(await this.hayCapa())) return null;
    // Ordenados: la misma bandeja pregunta siempre por los mismos, en el
    // orden que sea, y tiene que caer en la misma memoria.
    const unicos = [...new Set(organismos.filter(Boolean))].sort();
    // Diez minutos en memoria (medición de salud, 01-12-2026): abrir la
    // bandeja bajaba 1,7 MB de historia cada vez (3.261 licitaciones, en 5
    // viajes uno tras otro), y la primera del día salía del disco frío:
    // 3 a 8 s. La historia cambia cuando se cargan archivos del mercado.
    const clave = unicos.join('|');
    const guardado = this.anteriores.get(clave);
    if (guardado && Date.now() - guardado.en < VIGENCIA_MS) {
      return guardado.procesos;
    }
    const desde = new Date();
    desde.setUTCMonth(desde.getUTCMonth() - MESES_DEL_ANTERIOR);
    const dia = desde.toISOString().slice(0, 10);
    const lotes: string[][] = [];
    for (let i = 0; i < unicos.length; i += LOTE) {
      lotes.push(unicos.slice(i, i + LOTE));
    }
    // Los lotes van a la vez: no dependen uno del otro.
    const porLote = await Promise.all(
      lotes.map((lote) => this.historialDelLote(lote, dia)),
    );
    const procesos = porLote.flat();
    this.anteriores.set(clave, { en: Date.now(), procesos });
    // La ficha pregunta por un organismo a la vez: que la memoria no crezca
    // sin fin. Se va la más vieja (un Map recuerda el orden de entrada).
    while (this.anteriores.size > ANTERIORES_EN_MEMORIA) {
      const masVieja = this.anteriores.keys().next().value as string;
      this.anteriores.delete(masVieja);
    }
    return procesos;
  }

  /** Lo adjudicado de un lote de compradores, página a página. */
  private async historialDelLote(
    lote: string[],
    desde: string,
  ): Promise<ProcesoPasado[]> {
    const pasados: ProcesoPasado[] = [];
    for (let ultimo = ''; ; ) {
      let consulta = this.licitacionesDelRubro()
        .in('organismo_codigo', lote)
        .not('ganadores', 'is', null)
        .gte('fecha_publicacion', desde)
        .order('codigo', { ascending: true })
        .limit(PAGINA);
      if (ultimo) consulta = consulta.gt('codigo', ultimo);
      const { data, error } = await consulta;
      if (error) throw error;
      const pagina = (data ?? []) as unknown as FilaDeLaZona[];
      pasados.push(...pagina.map(procesoDeLaZona));
      if (pagina.length < PAGINA) return pasados;
      ultimo = pagina[pagina.length - 1].codigo;
    }
  }

  /** Lo que salió este año en las regiones de la empresa, para que «Se
   *  viene» no anuncie lo que ya ocurrió (decisión 110): las licitaciones y
   *  compras ágiles que trajo el radar, que es lo de hoy y no trae el código
   *  del organismo en las compras ágiles, y las compras ágiles del rubro de
   *  los archivos, que llegan con un mes de atraso. Diez minutos en memoria. */
  async recientesDeLaZona(regiones: string[]): Promise<ProcesoReciente[]> {
    const nombres = regionesDelMercado(regiones);
    const codigos = codigosDeRegiones(regiones);
    if (nombres.length === 0) return [];
    const clave = nombres.join('|');
    const guardada = this.recientes.get(clave);
    if (guardada && Date.now() - guardada.en < VIGENCIA_MS) {
      return guardada.procesos;
    }
    const desde = new Date(Date.now() - DIAS_DE_LO_RECIENTE * 24 * 3_600_000)
      .toISOString()
      .slice(0, 10);
    const procesos: ProcesoReciente[] = [];
    for (let ultimo = ''; ; ) {
      let consulta = this.db
        .from('mp_procesos')
        .select(COLUMNAS_DE_LO_RECIENTE)
        .in('region', nombres)
        .gte('fecha_publicacion', desde)
        .order('codigo', { ascending: true })
        .limit(PAGINA);
      if (ultimo) consulta = consulta.gt('codigo', ultimo);
      const { data, error } = await consulta;
      if (error) throw error;
      const pagina = (data ?? []) as ProcesoReciente[];
      procesos.push(...pagina);
      if (pagina.length < PAGINA) break;
      ultimo = pagina[pagina.length - 1].codigo;
    }
    for (const region of codigos) {
      for (let ultimo = ''; ; ) {
        let consulta = this.db
          .from(COMPRAS)
          .select(COLUMNAS_DE_LO_RECIENTE)
          .eq('tipo', 'compra_agil')
          .eq('del_rubro', true)
          .eq('region_codigo', region)
          .gte('fecha_publicacion', desde)
          .order('codigo', { ascending: true })
          .limit(PAGINA);
        if (ultimo) consulta = consulta.gt('codigo', ultimo);
        const { data, error } = await consulta;
        if (error) throw error;
        const pagina = (data ?? []) as ProcesoReciente[];
        procesos.push(...pagina);
        if (pagina.length < PAGINA) break;
        ultimo = pagina[pagina.length - 1].codigo;
      }
    }
    this.recientes.set(clave, { en: Date.now(), procesos });
    return procesos;
  }

  /** Lo mismo desde la vista de la 169, mientras la capa resumida esté
   *  vacía (una base recién migrada, antes de su primera carga). */
  private async deLaVista(
    nombres: string[],
    desde: string,
  ): Promise<FilaDeLaZona[]> {
    const filas: FilaDeLaZona[] = [];
    for (let ultimo = ''; ; ) {
      let consulta = this.db
        .from(VISTA)
        .select(COLUMNAS_DE_LA_VISTA)
        .eq('del_rubro', true)
        .in('region', nombres)
        .gte('mes', desde)
        .order('codigo', { ascending: true })
        .limit(PAGINA);
      if (ultimo) consulta = consulta.gt('codigo', ultimo);
      const { data, error } = await consulta;
      if (error) throw error;
      const pagina = (data ?? []) as FilaDeLaZona[];
      filas.push(...pagina);
      if (pagina.length < PAGINA) return filas;
      ultimo = pagina[pagina.length - 1].codigo;
    }
  }

  /** Para la IA de «Se viene», las que el radar no tiene guardadas: de la
   *  capa resumida, y de la vista las que todavía no estén ahí. */
  async paraLeer(codigos: string[]): Promise<ProcesoParaLeer[]> {
    const unicos = [...new Set(codigos)];
    const filas = await this.porCodigo(COMPRAS, COLUMNAS_DE_COMPRAS, unicos);
    const encontrados = new Set(filas.map((f) => f.codigo));
    const faltan = unicos.filter((c) => !encontrados.has(c));
    if (faltan.length > 0) {
      filas.push(
        ...(await this.porCodigo(VISTA, COLUMNAS_DE_LA_VISTA, faltan)),
      );
    }
    return filas.map(procesoParaLeer);
  }

  private async porCodigo(
    tabla: string,
    columnas: string,
    codigos: string[],
  ): Promise<FilaDeLaZona[]> {
    const filas: FilaDeLaZona[] = [];
    for (let i = 0; i < codigos.length; i += LOTE) {
      const { data, error } = await this.db
        .from(tabla)
        .select(columnas)
        .in('codigo', codigos.slice(i, i + LOTE));
      if (error) throw error;
      filas.push(...((data ?? []) as unknown as FilaDeLaZona[]));
    }
    return filas;
  }
}
