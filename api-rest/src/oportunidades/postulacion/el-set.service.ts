import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { extensionDe } from '../adjuntos/adjuntos.service';
import { AnalisisRepository } from '../analisis/analisis.repository';
import { hoyEnChile } from '../analisis/comun';
import { textoDeDocx } from '../analisis/docx';
import { OferenteRepository } from '../oferente/oferente.repository';
import { respaldosDePostVenta } from '../oferente/respaldos-de-post-venta';
import {
  armarElSet,
  type Carpeta,
  type DatosDelSet,
  type FormularioDeLasBases,
  type PiezaDelSet,
  rutasEnElZip,
} from './el-set';
import { archivosEnElZip } from './hechos-del-armado';
import { enUnaSolaCarpeta } from './la-compra-agil';
import type { DocumentoDeLaSeccion4 } from './la-seccion-4';
import {
  conLaPropuestaQueNombran,
  conLosRespaldos,
} from './los-respaldos-del-set';
import { conNombresDelPortal } from './nombres-del-portal';
import { PostulacionRepository } from './postulacion.repository';
import { type ParaUnir, pdfEnBlanco, unirPdf } from './unir-pdf';
import { type ArchivoParaElZip, armarZip } from './zip';

// «DESCARGAR PARA MERCADO PÚBLICO» (decisión 34 del doc 17, sprint I,
// 19-10): lo que va en el ZIP y lo que falta (`revisar`, para mostrarlo
// antes de bajar) y el ZIP mismo (`zip`). Qué va lo decide `el-set.ts`;
// aquí se juntan los datos y se bajan los archivos del balde.

/** Todo pasa por la memoria del motor: un set normal pesa 10 a 30 MB. */
const MAX_BYTES_DEL_SET = 150 * 1024 * 1024;

export type PiezaParaMostrar = {
  nombre: string;
  /** Dónde queda dentro del ZIP: «2. Técnica/Respaldos de experiencia». */
  carpetas: string[];
  que_es: PiezaDelSet['que_es'];
  aviso: string | null;
};

export type SetParaMostrar = {
  piezas: PiezaParaMostrar[];
  /** Cuántos archivos lleva el ZIP (02-12): «15 documentos». */
  archivos: number;
  faltan: string[];
  bytes: number;
};

const pesoDe = (piezas: PiezaDelSet[]) =>
  piezas.reduce(
    (total, p) =>
      total +
      (p.bytes + (p.adjuntos ?? []).reduce((s, a) => s + a.bytes, 0)) *
        p.carpetas.length,
    0,
  );

/** Un precio anotado en un trabajo, o null. */
const precioDe = (v: unknown): number | null =>
  typeof v === 'number' && v > 0 ? v : null;

@Injectable()
export class ElSetService {
  constructor(
    private readonly repo: PostulacionRepository,
    private readonly analisis: AnalisisRepository,
    private readonly oferente: OferenteRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ElSetService.name);
  }

  async revisar(
    companyId: number,
    oportunidadId: number,
  ): Promise<SetParaMostrar> {
    const { set } = await this.armar(companyId, oportunidadId);
    const rutas = rutasEnElZip(set.piezas);
    return {
      piezas: set.piezas.map((p, i) => ({
        nombre: p.nombre,
        carpetas: rutas[i].map((r) => r.slice(0, r.lastIndexOf('/'))),
        que_es: p.que_es,
        aviso: p.aviso,
      })),
      archivos: archivosEnElZip(set.piezas),
      faltan: set.faltan,
      bytes: pesoDe(set.piezas),
    };
  }

  async zip(
    companyId: number,
    oportunidadId: number,
  ): Promise<{ nombre: string; datos: Buffer }> {
    const { set, codigo, bajados } = await this.armar(companyId, oportunidadId);
    if (set.piezas.length === 0) {
      throw new BadRequestException(
        'Todavía no hay nada que bajar: genera los anexos o sube a «Mi postulación» lo que vas a presentar.',
      );
    }
    if (pesoDe(set.piezas) > MAX_BYTES_DEL_SET) {
      throw new BadRequestException(
        'El set pesa más de 150 MB: baja los archivos uno por uno desde «Mi postulación».',
      );
    }
    const rutas = rutasEnElZip(set.piezas);
    const archivos: ArchivoParaElZip[] = [];
    const sinBajar: string[] = [];
    for (const [i, p] of set.piezas.entries()) {
      // Decisión 152: sin ruta, el PDF parte en blanco (las fotos).
      const datos = p.ruta
        ? (bajados.get(p.ruta) ?? (await this.bajar(p.ruta)))
        : await pdfEnBlanco();
      if (!datos) {
        sinBajar.push(p.nombre);
        continue;
      }
      const { unido, aparte } = await this.conSusAdjuntos(p, datos, sinBajar);
      // Un PDF de fotos sin ninguna pegada no va vacío (decisión 152).
      const vacio = !p.ruta && aparte.length >= (p.adjuntos?.length ?? 0);
      for (const nombre of rutas[i]) {
        if (!vacio) archivos.push({ nombre, datos: unido });
        // Lo que no se pudo pegar va aparte, en la misma carpeta.
        const carpeta = nombre.slice(0, nombre.lastIndexOf('/'));
        for (const a of aparte) {
          archivos.push({
            nombre: `${carpeta}/${p.aparteEn ?? 'Respaldos de experiencia'}/${a.nombre}`,
            datos: a.datos,
          });
        }
      }
    }
    if (sinBajar.length > 0) {
      archivos.push({
        nombre: 'No se pudo bajar.txt',
        datos: Buffer.from(
          `Estos archivos no se pudieron bajar; bájalos desde Eventia:\r\n${sinBajar.map((n) => `- ${n}`).join('\r\n')}\r\n`,
          'utf8',
        ),
      });
    }
    this.logger.info(
      `set de la oportunidad ${oportunidadId} (empresa ${companyId}): ${archivos.length} archivos${sinBajar.length > 0 ? `, ${sinBajar.length} sin bajar` : ''}`,
    );
    return {
      nombre: `Postulación ${codigo}.zip`,
      datos: armarZip(conNombresDelPortal(archivos)),
    };
  }

  /** Lo que la empresa va a presentar, con su ruta: la comparación de
   *  ofertas (decisión 41) lo compara con la competencia. */
  async piezas(
    companyId: number,
    oportunidadId: number,
  ): Promise<PiezaDelSet[]> {
    const { set } = await this.armar(companyId, oportunidadId);
    return set.piezas;
  }

  /** El PDF del anexo con sus respaldos detrás (19-10: "un solo PDF"). Si
   *  no se puede unir, va como estaba y sus respaldos aparte. */
  private async conSusAdjuntos(
    p: PiezaDelSet,
    datos: Buffer,
    sinBajar: string[],
  ): Promise<{ unido: Buffer; aparte: ParaUnir[] }> {
    if (!p.adjuntos?.length) return { unido: datos, aparte: [] };
    const bajados: ParaUnir[] = [];
    for (const a of p.adjuntos) {
      const suyo = await this.bajar(a.ruta);
      if (suyo) bajados.push({ nombre: a.nombre, datos: suyo });
      else sinBajar.push(a.nombre);
    }
    const unido = await unirPdf(datos, bajados);
    if (!unido) return { unido: datos, aparte: bajados };
    return {
      unido: unido.datos,
      aparte: bajados.filter((b) => unido.saltados.includes(b.nombre)),
    };
  }

  private async bajar(ruta: string): Promise<Buffer | null> {
    try {
      return await this.analisis.descargar(ruta);
    } catch (error) {
      this.logger.warn(`set: no se pudo bajar ${ruta}: ${mensajeDe(error)}`);
      return null;
    }
  }

  /** Junta los datos, decide qué va y lee los Word que van para encontrar
   *  los respaldos de la experiencia declarada. */
  private async armar(companyId: number, oportunidadId: number) {
    const ficha = await this.repo.oportunidad(companyId, oportunidadId);
    if (!ficha) throw new NotFoundException('No existe esa oportunidad.');
    const [archivos, trabajos, analisis, carpeta] = await Promise.all([
      this.repo.archivosDelSet(companyId, oportunidadId),
      this.repo.trabajosDeLaIA(companyId, oportunidadId),
      this.analisis.ultimo(companyId, oportunidadId),
      this.oferente.documentos(companyId),
    ]);
    if (analisis?.estado !== 'listo') {
      throw new BadRequestException(
        analisis?.estado === 'procesando'
          ? 'Las bases se están analizando: espera a que termine.'
          : 'Primero analiza las bases: de ahí sale qué va en cada carpeta.',
      );
    }
    const resultado = (analisis.resultado ?? {}) as {
      formularios?: FormularioDeLasBases[];
      requisitos?: Array<{ que: string }>;
      documentos?: DocumentoDeLaSeccion4[];
    };
    const oferta = trabajos.find(
      (t) => t.tipo === 'oferta' && t.estado === 'listo',
    );
    const anexos = trabajos.find(
      (t) => t.tipo === 'anexos' && t.estado === 'listo',
    );
    const datos: DatosDelSet = {
      archivos,
      formularios: Array.isArray(resultado.formularios)
        ? resultado.formularios
        : [],
      requisitos: Array.isArray(resultado.requisitos)
        ? resultado.requisitos
        : [],
      documentos: Array.isArray(resultado.documentos)
        ? resultado.documentos
        : [],
      carpeta,
      inicioDe: new Map(trabajos.map((t) => [t.id, t.creado_en])),
      // La cotización y las declaraciones nacen de la oferta, y la
      // propuesta de su trabajo (decisión 119, parte 3b).
      tipoDe: new Map(trabajos.map((t) => [t.id, t.tipo])),
      ofertaLista: oferta ? (oferta.terminado_en ?? oferta.creado_en) : null,
      ofertaId: oferta?.id ?? null,
      precio: precioDe(
        (oferta?.parametros?.postulacion as { total?: unknown } | undefined)
          ?.total,
      ),
      precioDe: new Map(
        trabajos
          .filter((t) => t.tipo === 'anexos')
          .map((t) => [t.id, precioDe(t.parametros?.monto_total)]),
      ),
      postVenta: respaldosDePostVenta(anexos?.parametros, companyId).map(
        (r) => ({
          numero: r.numero,
          nombre: r.archivo,
          ruta: r.ruta,
          bytes: r.bytes,
        }),
      ),
      corte: hoyEnChile(
        ficha.proceso.fecha_cierre
          ? new Date(ficha.proceso.fecha_cierre)
          : new Date(),
      ),
      compraAgil: ficha.proceso.tipo === 'compra_agil',
    };
    const sinRespaldos = armarElSet(datos);
    const bajados = new Map<string, Buffer>();
    const textos: Array<{
      texto: string;
      carpetas: Carpeta[];
      pieza: PiezaDelSet;
    }> = [];
    // Decisión 58: el Word firmado se borra; su texto quedó en la firma.
    const guardados = new Map<string, string>();
    for (const t of trabajos) {
      for (const [ruta, texto] of Object.entries(t.textos ?? {})) {
        if (typeof texto === 'string') guardados.set(ruta, texto);
      }
    }
    for (const p of sinRespaldos.piezas) {
      // El firmado va en PDF: el texto se lee de su Word, que dice lo mismo.
      const { ruta, nombre } = p.texto ?? p;
      if (extensionDe(nombre) !== 'docx') {
        const guardado = guardados.get(ruta);
        if (guardado) {
          textos.push({ texto: guardado, carpetas: p.carpetas, pieza: p });
        }
        continue;
      }
      const docx = await this.bajar(ruta);
      if (!docx) continue;
      bajados.set(ruta, docx);
      const texto = textoDeDocx(docx);
      if (texto) textos.push({ texto, carpetas: p.carpetas, pieza: p });
    }
    const set = conLaPropuestaQueNombran(
      conLosRespaldos(sinRespaldos, textos, datos),
      textos,
    );
    return {
      codigo: ficha.codigo,
      bajados,
      // Decisión 118: una compra ágil, en una sola carpeta.
      set: datos.compraAgil ? enUnaSolaCarpeta(set) : set,
    };
  }
}
