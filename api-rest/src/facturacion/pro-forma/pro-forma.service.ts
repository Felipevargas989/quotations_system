import { BadRequestException, Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { hoyEnChile } from '../../oportunidades/analisis/comun';
import type { DtePedido } from '../facturas/borrador';
// Import de verdad (no `import type`): Nest inyecta por la clase.
import { FacturasService } from '../facturas/facturas.service';
import { hojaDeLaProForma } from './hoja-de-la-pro-forma';
import { ImpresoraDeProFormas } from './impresora-de-pro-formas';
import { ProFormaRepository } from './pro-forma.repository';

/**
 * LA FACTURA PRO FORMA (doc 19 §9.63; Felipe, 02-12-2026: mandarle al
 * cliente cómo va a quedar la factura antes de emitirla y firmarla; muchos
 * clientes la piden para aprobarla o para sacar la orden de compra).
 *
 * Recibe lo mismo que «revisar» (lo corregido en pantalla incluido) y pasa
 * por la MISMA revisión de la vista previa (`FacturasService.revisadaSinFolio`
 * → `revisarDte`): los montos de la pro forma son los de la pantalla. Lo
 * único distinto es que no lleva folio, así que no le pregunta nada a
 * facturacion.cl, y que no guarda nada en `documentos_tributarios`. Solo si
 * se pide, el PDF queda en Documentos → «Otros» del evento, para
 * adjuntarlo a un correo.
 */

const pesos = (n: number) => `$${Math.round(n).toLocaleString('es-CL')}`;
const fechaCorta = (f: string) => {
  const [a, m, d] = f.slice(0, 10).split('-');
  return `${d}-${m}-${a}`;
};

export interface ProFormaArmada {
  pdf: Buffer;
  /** Para bajarla: «Pro forma 423.pdf». */
  archivo: string;
  /** En Documentos: «Pro forma · Factura · $2.480.000 · 02-12-2026». */
  nombre: string;
  numero: number;
}

@Injectable()
export class ProFormaService {
  constructor(
    private readonly facturas: FacturasService,
    private readonly repo: ProFormaRepository,
    private readonly impresora: ImpresoraDeProFormas,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ProFormaService.name);
  }

  async armar(
    quotationId: string,
    companyId: number,
    dto: DtePedido,
  ): Promise<ProFormaArmada> {
    const r = await this.facturas.revisadaSinFolio(quotationId, companyId, dto);
    if (!r.vista.montos)
      throw new BadRequestException(
        `Para la pro forma faltan los montos: ${r.vista.problemas.join('. ') || 'revisa los ítems'}`,
      );
    const { logo_url, ...emisor } = await this.repo.emisor(companyId);
    const logo = logo_url ? await this.repo.logoComoDato(logo_url) : null;
    const hoy = hoyEnChile();
    const html = hojaDeLaProForma({
      emisor: { ...emisor, logo },
      pedida: r.pedida,
      vista: r.vista,
      fecha: r.fecha,
      hoy,
      evento: r.evento,
    });
    this.logger.info(
      `pro forma de la cotización ${r.evento.numero} por ${pesos(r.vista.montos.total)}`,
    );
    const pdf = await this.impresora.imprimir(html);
    const tipo = r.pedida.tipo === 33 ? 'Factura' : 'Boleta';
    return {
      pdf,
      archivo: `Pro forma ${r.evento.numero}${r.oc ? ` OC ${r.oc.numero}` : ''}.pdf`,
      nombre: `Pro forma · ${tipo} · ${pesos(r.vista.montos.total)} · ${fechaCorta(hoy)}`,
      numero: r.evento.numero,
    };
  }

  /** La deja en Documentos → «Otros» del evento (nunca como factura). */
  async guardar(quotationId: string, companyId: number, dto: DtePedido) {
    const armada = await this.armar(quotationId, companyId, dto);
    const ruta = `c${companyId}/event-documents/${quotationId}/otros/pro-forma_${armada.numero}_${Date.now()}.pdf`;
    return this.repo.guardarEnElEvento(
      quotationId,
      ruta,
      armada.nombre,
      armada.pdf,
    );
  }
}
