import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { ConexionConFacturacionCl } from './conexion';
import { REINTENTOS_DEL_PDF_MS, retomarElPdf } from './copia-del-pdf';
import { CopiasEnElEventoRepository } from './copias-en-el-evento.repository';
import { DocumentosTributariosRepository } from './documentos-tributarios.repository';

/**
 * AL ENCENDER EL MOTOR, LAS FACTURAS QUE ESPERAN SU PDF SIGUEN ESPERANDO
 * (doc 19 §9.64; Felipe, 02-12-2026: *"que siga un paso lógico, que cuando
 * el sistema recibe la factura de facturación se gatille algo y que ese
 * algo la lleve al evento que corresponde"*).
 *
 * Cada factura emitida pide su PDF a facturacion.cl a los 5 segundos, a
 * los 5, 15 y 30 minutos, a la hora y a las 12, 24 y 36 horas
 * (`REINTENTOS_DEL_PDF_MS`); cuando llega, queda en los Documentos de su
 * evento. facturacion.cl no avisa cuando lo tiene: hay que preguntarle.
 * Esos intentos viven en la memoria del motor y se perdían cada vez que el
 * motor se reiniciaba (con cada mejora que se sube). Esto los retoma: una
 * sola consulta al encender, solo de lo emitido en las últimas 36 horas
 * que sigue sin PDF. No hay un reloj que revise todo cada hora.
 */
@Injectable()
export class RetomarPdfsAlEncender implements OnApplicationBootstrap {
  constructor(
    private readonly repo: CopiasEnElEventoRepository,
    private readonly documentos: DocumentosTributariosRepository,
    private readonly conexion: ConexionConFacturacionCl,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(RetomarPdfsAlEncender.name);
  }

  onApplicationBootstrap() {
    // Por detrás: encender el motor no espera esto.
    void this.retomar().catch((e: unknown) =>
      this.logger.warn(`retomar los PDF pendientes: ${mensajeDe(e)}`),
    );
  }

  async retomar(ahora = Date.now()): Promise<number> {
    const ventana = REINTENTOS_DEL_PDF_MS.reduce((a, b) => a + b, 0);
    const pendientes = await this.repo.esperandoPdf(
      new Date(ahora - ventana).toISOString(),
    );
    let retomados = 0;
    for (const doc of pendientes) {
      const conexion = this.conexion.de(doc.company_id, doc.ambiente);
      if (!conexion) continue;
      if (
        retomarElPdf(
          this.documentos,
          conexion,
          doc,
          doc.company_id,
          this.logger,
          ahora,
        )
      )
        retomados += 1;
    }
    if (retomados)
      this.logger.info(`PDF pendientes retomados al encender: ${retomados}`);
    return retomados;
  }
}
