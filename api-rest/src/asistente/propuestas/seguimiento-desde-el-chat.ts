import { Injectable, Optional } from '@nestjs/common';
import { FacturasDelEventoService } from 'src/facturacion/facturas/facturas-del-evento.service';
import { QuotationFollowupsService } from 'src/quotation-followups/quotation-followups.service';
import { porQueNoEntraAPedido } from 'src/quotations/seguimiento/elegibles';
import { SeguimientoConIAService } from 'src/quotations/seguimiento/seguimiento.service';
import type { User } from 'src/users/entities/user.entity';
import { enlaceDe, ErrorDeHerramienta, pesos } from '../herramientas/comun';
import { puedeVerFacturas } from '../herramientas/facturas';
import type { ResultadoDeAplicar, TarjetaDePropuesta } from './comun';
import { PropuestasRepository } from './propuestas.repository';
import { huellaDe, type CotizacionParaCambiar } from './reglas';

// «PREPÁRAME EL SEGUIMIENTO DE LA 600» (doc 20 §17, mejora 4; Felipe,
// 04-11-2026: «vamos con todas»).
//
// BelIA no escribe el correo: arma la tarjeta y, con el «Sí, dejar el
// borrador» de la persona, corre lo mismo que el botón «✉ Generar
// seguimiento» (`SeguimientoConIAService.generar`, doc 18): las mismas
// reglas de cuándo entra, el borrador dentro del hilo del cliente con el
// aviso ámbar, nunca se envía, y la nota «BelIA · A pedido de …» la escribe
// ese mismo servicio. Por eso la tarjeta no se deshace: el borrador queda en
// Outlook y lo revisa la persona.
//
// Desde el 10-11-2026 (doc 20 §18, sprint 2; Felipe: «si la chica esta
// quiere hacer un seguimiento a un correo de un cliente, pueda verlo
// dependiendo si el cliente lo puede ver»): pedido desde el chat, entra
// cualquier enviada o en negociación que el cargo ve (Permisos por cargo),
// aunque su próximo contacto no haya vencido (`porQueNoEntraAPedido`).
//
// Desde el 01-12-2026 (doc 20 §21): la respuesta al cliente puede llevar
// ADJUNTAS las facturas vigentes del evento (`adjuntar_facturas`), solo para
// quien ve la facturación; el permiso se revisa al proponer y en el «Sí». El
// correo sigue siendo un borrador: lo envía la persona desde Outlook.

const SIN_PERMISO =
  'Su cargo no tiene permiso para ver la facturación: no puede adjuntar facturas.';

const folios = (lista: (number | null)[]): string =>
  lista.map((f) => `N° ${f ?? 's/n'}`).join(', ');

@Injectable()
export class SeguimientoDesdeElChat {
  constructor(
    private readonly guardadas: PropuestasRepository,
    private readonly bitacora: QuotationFollowupsService,
    private readonly seguimiento: SeguimientoConIAService,
    // Las facturas del evento (doc 20 §21). Sin la pieza, no se adjuntan.
    @Optional() private readonly facturas?: FacturasDelEventoService,
  ) {}

  /** Las facturas vigentes del evento con su PDF, para quien las puede ver. */
  private async facturasDe(usuario: User, q: CotizacionParaCambiar) {
    if (!this.facturas) {
      throw new ErrorDeHerramienta(
        'La facturación no está disponible en este motor.',
      );
    }
    if (!puedeVerFacturas(usuario)) throw new ErrorDeHerramienta(SIN_PERMISO);
    const r = await this.facturas.pdfsDeLasVigentes(usuario.company_id, q.id, {
      cliente: q.clients?.name ?? null,
      cotizacion: q.quotation_number,
    });
    if (r.vigentes.length === 0) {
      throw new ErrorDeHerramienta(
        `La N° ${q.quotation_number} no tiene facturas vigentes emitidas en Eventia: no hay nada que adjuntar.`,
      );
    }
    return r;
  }

  /** La tarjeta, si la cotización entra al seguimiento por correo. Si no,
   *  el porqué vuelve como ErrorDeHerramienta y la IA se lo explica. */
  async proponer(
    usuario: User,
    por: { numero: number } | { id: string },
    // «Respóndele a este cliente» (doc 20 §18, sprint 3): lo que la persona
    // quiere decirle. Con ella es una respuesta, de cualquier estado.
    instruccion?: string | null,
    // Con las facturas vigentes del evento adjuntas (doc 20 §21).
    adjuntarFacturas = false,
  ): Promise<TarjetaDePropuesta> {
    const pedido = instruccion?.trim().slice(0, 1500) || null;
    if (adjuntarFacturas && !pedido) {
      throw new ErrorDeHerramienta(
        'Para adjuntar las facturas falta `instruccion`: lo que la persona quiere decirle al cliente.',
      );
    }
    const empresa = usuario.company_id;
    const q = await this.guardadas.cotizacionParaCambiar(empresa, por);
    if (!q) {
      throw new ErrorDeHerramienta(
        'numero' in por
          ? `No hay ninguna cotización N° ${por.numero} en esta empresa.`
          : 'No encontré la cotización abierta.',
      );
    }
    const no = pedido ? null : porQueNoEntraAPedido(q.quotation_status);
    if (no) {
      throw new ErrorDeHerramienta(
        `La N° ${q.quotation_number} no entra al seguimiento por correo: ${no}`,
      );
    }
    const adjuntas = adjuntarFacturas
      ? await this.facturasDe(usuario, q)
      : null;
    await this.guardadas.descartarPendientes(empresa, q.id, usuario.id);
    const fila = await this.guardadas.crearPropuesta({
      company_id: empresa,
      quotation_id: q.id,
      usuario_id: usuario.id,
      usuario_nombre: usuario.full_name?.trim() || null,
      tipo: 'seguimiento',
      resumen: pedido
        ? `El borrador de la respuesta al cliente, en su hilo: ${pedido.slice(0, 120)}`
        : 'El borrador del correo de seguimiento, en el hilo del cliente',
      antes: {},
      despues: pedido
        ? {
            instruccion: pedido,
            ...(adjuntas ? { adjuntar_facturas: true } : {}),
          }
        : {},
      huella_antes: huellaDe(q),
    });
    return {
      id: fila.id,
      tipo: 'seguimiento',
      numero: q.quotation_number,
      cliente: q.clients?.name ?? null,
      cotizacion_id: q.id,
      enlace: enlaceDe(q, usuario.role, true),
      resumen: fila.resumen,
      lineas: [],
      avisos: [
        pedido
          ? 'Lo escribe la IA en cerca de un minuto: responde el último correo del cliente con lo que pediste y las reglas de la casa. Nunca se envía: lo revisas y lo envías tú desde Outlook.'
          : 'Lo escribe la IA en cerca de un minuto, con las reglas de «✉ Generar seguimiento». Nunca se envía: lo revisas y lo envías tú desde Outlook.',
        ...(adjuntas?.pdfs.length
          ? [
              `Lleva adjunto el PDF de ${adjuntas.pdfs.length === 1 ? 'la factura' : 'las facturas'} ${adjuntas.vigentes
                .filter((d) => adjuntas.pdfs.some((x) => x.folio === d.folio))
                .map((d) => `N° ${d.folio ?? 's/n'} (${pesos(d.total)})`)
                .join(', ')}.`,
            ]
          : []),
        ...(adjuntas?.sin_pdf.length
          ? [
              `Sin PDF guardado en Eventia, no va adjunta: ${folios(adjuntas.sin_pdf)}. El correo la nombra igual; adjúntala a mano en Outlook.`,
            ]
          : []),
      ],
      se_puede_deshacer: false,
      vence_at: fila.vence_at,
    };
  }

  /** El «Sí, dejar el borrador»: el seguimiento con IA, con la sesión de
   *  quien lo pidió. */
  async dejar(
    usuario: User,
    q: CotizacionParaCambiar,
    despues?: unknown,
  ): Promise<ResultadoDeAplicar> {
    const instruccion =
      typeof (despues as { instruccion?: unknown } | null)?.instruccion ===
      'string'
        ? (despues as { instruccion: string }).instruccion
        : null;
    // Las facturas se leen de nuevo en el «Sí»: van las vigentes de ahora,
    // con el permiso de ahora.
    const adjuntas =
      instruccion &&
      (despues as { adjuntar_facturas?: unknown }).adjuntar_facturas === true
        ? await this.facturasDe(usuario, q)
        : null;
    const r = await this.seguimiento.generar(q.id, usuario, {
      aPedido: true,
      ...(instruccion ? { instruccion } : {}),
      ...(adjuntas
        ? {
            facturas: {
              lineas: adjuntas.vigentes.map(
                (d) =>
                  `Factura N° ${d.folio ?? 's/n'}${d.fecha ? `, del ${d.fecha.split('-').reverse().join('-')}` : ''}, por ${pesos(d.total)}${d.estado === 'Rebajada' ? ` (rebajada con nota de crédito: vale ${pesos(d.vale)})` : ''}${d.oc ? `, orden de compra ${d.oc}` : ''}${adjuntas.pdfs.some((x) => x.folio === d.folio) ? '' : ' (SIN PDF: no va adjunta)'}`,
              ),
              adjuntos: adjuntas.pdfs.map((x) => ({
                name: x.nombre,
                contentType: 'application/pdf',
                contentBytes: x.pdf.toString('base64'),
              })),
            },
          }
        : {}),
    });
    return {
      estado: 'aplicada',
      numero: q.quotation_number,
      enlace: enlaceDe(q, usuario.role, true),
      aviso:
        r.accion === 'borrador'
          ? `El borrador quedó en el hilo del cliente${r.buzon ? ` (${r.buzon})` : ''}${adjuntas ? `, con ${r.adjuntos ?? 0} de ${adjuntas.vigentes.length} facturas adjuntas` : ''}: revísalo y envíalo desde Outlook.`
          : `No dejé borrador: ${r.motivo ?? 'no correspondía.'}`,
    };
  }
}
