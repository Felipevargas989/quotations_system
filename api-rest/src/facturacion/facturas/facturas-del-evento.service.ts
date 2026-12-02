import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import type { AmbienteDeFacturacion } from '../facturacion-cl/facturacion-cl';
import {
  Cadena,
  estadoCorto,
  facturadoDeLasOC,
  loQueHace,
  NOMBRE_CORTO,
} from '../notas/cadena';
import { OrdenesDeCompraRepository } from '../ordenes-de-compra/ordenes-de-compra.repository';
import { ConexionConFacturacionCl } from './conexion';
import { guardarCopiaDelPdf } from './copia-del-pdf';
import {
  DocumentosTributariosRepository,
  type DocumentoTributario,
} from './documentos-tributarios.repository';
import { nombreDelPdf } from './nombre-del-pdf';

/**
 * LO FACTURADO DE UN EVENTO, PARA LEERLO (doc 20 §21; Felipe, 01-12-2026:
 * BelIA no veía las facturas de Santo Tomás, ni su número ni el PDF). Solo
 * lee: los documentos tributarios del evento (en producción, solo los reales),
 * cada uno con su estado en la cadena de anulaciones, la misma de «Por
 * facturar» y de la lista de Facturación (`notas/cadena.ts`). No emite, no
 * anula y no le pide nada a facturacion.cl: el PDF es la copia propia del
 * balde privado (`pdf_path`, L10).
 */

/** Lo que salió o puede haber salido (L5); lo rechazado y los borradores
 *  no son documentos del evento. */
const CUENTA = new Set(['emitido', 'por_confirmar', 'enviando']);
const FACTURA = 33;
const BOLETA = 39;
const NOTAS = new Set([56, 61]);

/** Graph recibe hasta 3 MB por adjunto por la vía simple (`adjuntar`). */
export const TOPE_DEL_ADJUNTO = 3 * 1024 * 1024;

export interface DocumentoDelEvento {
  id: number;
  tipo: number;
  /** «Factura», «NC», «ND», «Boleta». */
  nombre: string;
  folio: number | null;
  /** AAAA-MM-DD. */
  fecha: string | null;
  total: number;
  /** «Vigente», «Anulada», «Rebajada». */
  estado: string;
  /** «Por NC 88», «−$1.000», «Corregida por NC 90». */
  detalle: string | null;
  /** Lo que vale hoy en lo facturado: 0 si está anulada o es una nota. */
  vale: number;
  /** Una nota: «Anula la factura N° 377». */
  que_hace: string | null;
  /** El N° de la orden de compra, si se facturó contra una. */
  oc: string | null;
  /** Puede haber salido y falta «Comprobar» (L5). */
  por_confirmar: boolean;
  pdf_path: string | null;
}

export interface LoFacturadoDelEvento {
  ambiente: AmbienteDeFacturacion;
  /** Del más viejo al más nuevo. */
  documentos: DocumentoDelEvento[];
  /** Lo que vale hoy lo facturado (facturas y boletas, con la cadena). */
  facturado: number;
}

type Fila = Pick<
  DocumentoTributario,
  | 'id'
  | 'tipo'
  | 'folio'
  | 'estado'
  | 'total'
  | 'fecha_emision'
  | 'modifica_id'
  | 'codigo_referencia'
  | 'orden_de_compra_id'
  | 'pdf_path'
>;

/** Puro, para probarlo: la lista con la cadena. */
export const resumirDocumentos = (
  filas: Fila[],
  ordenes: { id: number; numero: string }[],
): Pick<LoFacturadoDelEvento, 'documentos' | 'facturado'> => {
  const cuentan = filas
    .filter((d) => CUENTA.has(d.estado))
    .map((d) => ({ ...d, total: Number(d.total) || 0 }));
  const cadena = new Cadena(cuentan);
  const porId = new Map(cuentan.map((d) => [d.id, d]));
  const oc = new Map(ordenes.map((o) => [o.id, o.numero]));
  const documentos = [...cuentan]
    .sort((a, b) => a.id - b.id)
    .map((d): DocumentoDelEvento => {
      const corto = estadoCorto(cadena.estado(d.id), d.total);
      const modifica =
        d.modifica_id != null ? porId.get(d.modifica_id) : undefined;
      return {
        id: d.id,
        tipo: d.tipo,
        nombre: NOMBRE_CORTO[d.tipo] ?? `Documento ${d.tipo}`,
        folio: d.folio,
        fecha: d.fecha_emision ? d.fecha_emision.slice(0, 10) : null,
        total: d.total,
        estado: corto.texto,
        detalle: corto.detalle,
        vale: cadena.facturado(d.id),
        que_hace: NOTAS.has(d.tipo) && modifica ? loQueHace(d, modifica) : null,
        oc:
          d.orden_de_compra_id != null
            ? (oc.get(d.orden_de_compra_id) ?? null)
            : null,
        por_confirmar: d.estado !== 'emitido',
        pdf_path: d.pdf_path,
      };
    });
  return { documentos, facturado: facturadoDeLasOC(cuentan, cadena).total };
};

/** Las que se le mandan a un cliente: facturas emitidas que siguen valiendo
 *  (una anulada por su nota de crédito no se manda). */
export const facturasVigentes = (
  documentos: DocumentoDelEvento[],
): DocumentoDelEvento[] =>
  documentos.filter(
    (d) => d.tipo === FACTURA && !d.por_confirmar && d.estado !== 'Anulada',
  );

export interface PdfDeFactura {
  folio: number | null;
  nombre: string;
  pdf: Buffer;
}

@Injectable()
export class FacturasDelEventoService {
  constructor(
    private readonly repo: DocumentosTributariosRepository,
    private readonly conexion: ConexionConFacturacionCl,
    private readonly archivos: OrdenesDeCompraRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(FacturasDelEventoService.name);
  }

  /** Los documentos del evento. `companyId` es el de la sesión: las dos
   *  lecturas filtran por él (mapa 22), así que un evento de otra empresa
   *  no trae nada. */
  async delEvento(
    companyId: number,
    quotationId: string,
  ): Promise<LoFacturadoDelEvento> {
    const { ambiente } = this.conexion.de(companyId);
    const [docs, ordenes] = await Promise.all([
      this.repo.deCotizacion(quotationId, companyId),
      this.repo.ordenesDelEvento(quotationId, companyId),
    ]);
    return {
      ambiente,
      ...resumirDocumentos(
        docs.filter(
          (d) =>
            // En producción, solo lo emitido de verdad. Fuera de ella (el
            // laboratorio), lo de ensayo: simulado y de prueba, que nunca
            // se mezcla con lo real.
            (ambiente === 'produccion'
              ? d.ambiente === 'produccion'
              : d.ambiente !== 'produccion') &&
            (d.tipo === FACTURA || d.tipo === BOLETA || NOTAS.has(d.tipo)),
        ),
        ordenes,
      ),
    };
  }

  /** La copia del PDF que no alcanzó a llegar al emitir: se le pide a
   *  facturacion.cl, como «Pedir PDF» de la lista de Facturación
   *  (`NotasService.pedirPdf`), y queda guardada (doc 20 §24). Devuelve su
   *  ruta, o null si facturacion.cl todavía no lo tiene. */
  private async pedirLaCopia(
    companyId: number,
    quotationId: string,
    id: number,
  ): Promise<string | null> {
    const doc = await this.repo.documento(id, companyId);
    if (!doc || doc.estado !== 'emitido') return null;
    if (doc.pdf_path) return doc.pdf_path;
    const conexion = this.conexion.de(companyId, doc.ambiente);
    if (!conexion) return null;
    const conPdf = await guardarCopiaDelPdf(
      this.repo,
      conexion,
      doc,
      companyId,
      doc.quotation_id ?? quotationId,
    );
    return conPdf.pdf_path;
  }

  /** Los PDF de las facturas vigentes del evento, desde el balde privado.
   *  La que todavía no tiene su copia se le pide a facturacion.cl (§24); si
   *  igual no llega, o pesa más de lo que admite el correo, vuelve en
   *  `sin_pdf` con su folio: nunca se inventa. */
  async pdfsDeLasVigentes(
    companyId: number,
    quotationId: string,
    datos: { cliente: string | null; cotizacion: number | null },
  ): Promise<{
    vigentes: DocumentoDelEvento[];
    pdfs: PdfDeFactura[];
    sin_pdf: (number | null)[];
  }> {
    const { documentos } = await this.delEvento(companyId, quotationId);
    const vigentes = facturasVigentes(documentos);
    const pdfs: PdfDeFactura[] = [];
    const sin_pdf: (number | null)[] = [];
    for (const d of vigentes) {
      try {
        const ruta =
          d.pdf_path ?? (await this.pedirLaCopia(companyId, quotationId, d.id));
        // La ruta sale de la fila de ESTA empresa y vive bajo su carpeta.
        if (!ruta || !ruta.startsWith(`c${companyId}/`)) {
          sin_pdf.push(d.folio);
          continue;
        }
        const pdf = await this.archivos.descargar(ruta);
        if (pdf.length === 0 || pdf.length > TOPE_DEL_ADJUNTO) {
          sin_pdf.push(d.folio);
          continue;
        }
        pdfs.push({
          folio: d.folio,
          nombre: `${nombreDelPdf({ tipo: d.tipo, folio: d.folio, cliente: datos.cliente, cotizacion: datos.cotizacion, oc: d.oc })}.pdf`,
          pdf,
        });
      } catch (e) {
        this.logger.warn(`PDF de la factura ${d.folio}: ${mensajeDe(e)}`);
        sin_pdf.push(d.folio);
      }
    }
    return { vigentes, pdfs, sin_pdf };
  }
}
