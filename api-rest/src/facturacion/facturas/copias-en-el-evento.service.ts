import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { ConexionConFacturacionCl } from './conexion';
import { guardarCopiaDelPdf } from './copia-del-pdf';
import {
  CopiasEnElEventoRepository,
  DIAS_DEL_REPASO,
} from './copias-en-el-evento.repository';
import {
  DocumentosTributariosRepository,
  type DocumentoTributario,
} from './documentos-tributarios.repository';
import { nombreEnElEvento } from './nombre-del-pdf';

/**
 * TODA FACTURA DE UN EVENTO QUEDA EN EL EVENTO (doc 19 §9.64; Felipe,
 * 02-12-2026: *"todas las facturas que se emiten a partir de un evento deben
 * quedar guardadas en el evento en sí como un documento"*).
 *
 * Medido ese día en producción: de 43 documentos emitidos desde eventos, 11
 * no estaban en los Documentos de su evento. Seis porque facturacion.cl no
 * entregó el PDF en los 9 minutos de reintentos (las facturas 398 a 401 de
 * la #407, de CCU); cuatro traídas de facturacion.cl, que guardaban el PDF
 * sin anotarlo; y una (y otra que sí estaba anotada) cuyo archivo se había
 * borrado del balde al quitarla de Documentos.
 *
 * El repaso, cada hora, mira lo emitido de un evento en los últimos 60 días:
 * - sin PDF → se le pide a facturacion.cl (y queda en el evento);
 * - con PDF pero fuera del evento → si el archivo sigue, se anota; si no,
 *   se pide de nuevo.
 * Es lo mismo que hace «Ver» en la lista de Facturación, pero solo. Nada se
 * borra: solo se agrega lo que falta.
 */
@Injectable()
export class CopiasEnElEventoService {
  constructor(
    private readonly repo: CopiasEnElEventoRepository,
    private readonly documentos: DocumentosTributariosRepository,
    private readonly conexion: ConexionConFacturacionCl,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(CopiasEnElEventoService.name);
  }

  async repasar(ahora = new Date()) {
    const desde = new Date(
      ahora.getTime() - DIAS_DEL_REPASO * 24 * 3600 * 1000,
    ).toISOString();
    const faltan = await this.repo.queFaltanEnSuEvento(desde);
    let listos = 0;
    for (const doc of faltan) {
      try {
        if (await this.completar(doc)) listos += 1;
      } catch (e) {
        this.logger.warn(
          `copia en el evento del documento ${doc.id}: ${mensajeDe(e)}`,
        );
      }
    }
    if (faltan.length)
      this.logger.info(
        `copias en el evento: ${listos} de ${faltan.length} completadas`,
      );
    return { revisados: faltan.length, completados: listos };
  }

  /** Deja el documento en su evento; true si quedó. */
  private async completar(doc: DocumentoTributario): Promise<boolean> {
    const quotationId = doc.quotation_id;
    if (!quotationId) return false;
    if (doc.pdf_path) {
      if (await this.repo.existeElPdf(doc.pdf_path)) {
        await this.documentos.agregarAlEvento(
          quotationId,
          nombreEnElEvento(doc),
          doc.pdf_path,
        );
        return true;
      }
      // El archivo ya no está: se olvida la ruta y se pide de nuevo.
      await this.repo.olvidarElPdf(doc.id, doc.company_id, doc.pdf_path);
    }
    const conexion = this.conexion.de(doc.company_id, doc.ambiente);
    if (!conexion) return false;
    const conPdf = await guardarCopiaDelPdf(
      this.documentos,
      conexion,
      { ...doc, pdf_path: null },
      doc.company_id,
      quotationId,
    );
    return !!conPdf.pdf_path;
  }
}
