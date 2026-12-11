import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import type { User } from 'src/users/entities/user.entity';
import { hoyEnChile } from '../../oportunidades/analisis/comun';
import { desdeDePorBoletear } from '../aloha/por-boletear';
import { valorDeLaLinea } from '../archivo/comun';
import { recepcionSolicita } from '../caja/regla';
import { armarBorrador, type DtePedido } from '../facturas/borrador';
import { ConexionConFacturacionCl } from '../facturas/conexion';
import { DocumentosTributariosRepository } from '../facturas/documentos-tributarios.repository';
import { desdeDePorFacturar } from '../facturas/por-facturar.service';
// Import de verdad (no `import type`): Nest inyecta por la clase.
import { FacturasService } from '../facturas/facturas.service';
import { Cadena } from '../notas/cadena';
import { ImpresoraDeProFormas } from '../pro-forma/impresora-de-pro-formas';
import { ProFormaRepository } from '../pro-forma/pro-forma.repository';
import {
  fechaDeLaHoja,
  hojaDeLaNotaDeVenta,
  type LineaDeLaNotaDeVenta,
  type NotaDeVentaParaImprimir,
} from './hoja-de-la-nota-de-venta';
import {
  NotasDeVentaRepository,
  type EventoMarcado,
  type ReservaMarcada,
  type SolicitudYaFacturada,
} from './notas-de-venta.repository';

/**
 * LAS NOTAS DE VENTA (doc 19 §9.84; Felipe, 11-12-2026, maqueta 2
 * aprobada). «Por facturar», «Por boletear» y «Por aprobar» muestran solo
 * lo pendiente. Lo que se marcó «No emitir» («Ya está facturado») se ve
 * abajo, en «Emitidos», como una fila «Nota de venta»: «Ver» y «Descargar»
 * su PDF (sin folio ni timbre, sin neto ni IVA: solo el total con IVA) y
 * «✓ Emitir» la devuelve a su lista para emitirla de verdad.
 *
 * Mismo protocolo en los tres orígenes. El monto es lo que quedaba por
 * emitir: del evento, lo que queda contra lo emitido en Eventia (la misma
 * cadena de «Por facturar»); de la cabaña, lo dado por boleteado fuera; de
 * recepción, el total de la solicitud. No suman a los totales de la lista.
 * NADA de esto va a `documentos_tributarios` ni a facturacion.cl.
 */

export type OrigenDeLaNotaDeVenta = 'eventos' | 'cabanas' | 'recepcion';

export interface NotaDeVentaDeLaLista {
  /** De dónde sale la marca (y a qué lista vuelve con «✓ Emitir»). */
  origen: OrigenDeLaNotaDeVenta;
  /** La pestaña de Facturación donde se ve: la solicitud de una cabaña,
   *  en Cabañas (como su boleta, §9.70). */
  pestana: OrigenDeLaNotaDeVenta;
  /** El id de lo marcado: la cotización, la reserva o la solicitud. */
  id: string;
  /** La fecha de la fila (AAAA-MM-DD). */
  fecha: string | null;
  /** «Evento #688 · Matrimonio», «Cabaña 4 · reserva AB12», «Solicitud N° 12». */
  que: string;
  /** El nombre de la fila (maqueta 2): «Nota de venta · #688», «Nota de
   *  venta · Cabaña 4», «Nota de venta · Recepción». */
  titulo: string;
  /** La línea chica: «evento · OC 7781», «2 noches · reserva AB12». */
  detalle: string;
  cliente: string | null;
  total: number;
  marcado_por: string | null;
  marcado_en: string | null;
  /** §9.84: por qué «✓ Emitir» no la devolvería a su lista (la ventana de
   *  «Por facturar» o de «Por boletear»); nulo si vuelve. Con motivo, el
   *  botón va achurado y el motivo se lee al pasar el mouse. */
  noVuelve: string | null;
}

const FACTURA = 33;

export const NO_VUELVE_EVENTO =
  '«Por facturar» muestra los eventos de los últimos 90 días: este ya no volvería ahí.';
export const NO_VUELVE_RESERVA =
  '«Por boletear» muestra las reservas que salieron hace menos de 60 días: esta ya no volvería ahí.';

/** ¿«✓ Emitir» la devuelve a su lista? La misma ventana de esa lista. */
const noVuelveElEvento = (fecha: string | null) =>
  fecha && fecha >= desdeDePorFacturar() ? null : NO_VUELVE_EVENTO;
const noVuelveLaReserva = (salida: string | null) =>
  salida && salida >= desdeDePorBoletear() ? null : NO_VUELVE_RESERVA;

/** El día de Chile de un instante. */
const diaDeChile = (ts: string) => hoyEnChile(new Date(ts));
const BOLETA = 39;

const pesos = (n: number) => `$${Math.round(n).toLocaleString('es-CL')}`;

const queDelEvento = (e: { numero: number; tipoDeEvento: string | null }) =>
  `Evento #${e.numero}${e.tipoDeEvento ? ` · ${e.tipoDeEvento}` : ''}`;

const queDeLaReserva = (r: ReservaMarcada) =>
  [
    r.cabana || (r.numero ? `Cabaña ${r.numero}` : 'Cabaña'),
    r.codigo ? `reserva ${r.codigo}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

const queDeLaSolicitud = (s: SolicitudYaFacturada) =>
  `Solicitud N° ${s.id} · ${s.tipo === FACTURA ? 'factura' : 'boleta'}`;

/** El nombre de lo que pidió recepción: la razón social de la factura o
 *  el «para» de la boleta. */
const receptorDe = (s: SolicitudYaFacturada) =>
  (s.pedido as Partial<DtePedido>).receptor ?? null;

/** El archivo: «Nota de venta evento 688.pdf». */
const archivoDe = (origen: OrigenDeLaNotaDeVenta, id: string) =>
  `Nota de venta ${origen === 'eventos' ? 'evento' : origen === 'cabanas' ? 'cabaña' : 'solicitud'} ${id}.pdf`;

@Injectable()
export class NotasDeVentaService {
  constructor(
    private readonly repo: NotasDeVentaRepository,
    private readonly documentos: DocumentosTributariosRepository,
    private readonly conexion: ConexionConFacturacionCl,
    private readonly facturas: FacturasService,
    private readonly emisor: ProFormaRepository,
    private readonly impresora: ImpresoraDeProFormas,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(NotasDeVentaService.name);
  }

  /** Lo que queda por emitir de cada evento marcado (la cadena de «Por
   *  facturar»: una factura anulada ya no cuenta). */
  private async quedaDe(companyId: number, eventos: EventoMarcado[]) {
    const ids = eventos.map((e) => e.quotation_id);
    const docs = await this.documentos.emitidoDeLosEventos(
      companyId,
      this.conexion.de(companyId).ambiente,
      ids,
    );
    const cadena = new Cadena(docs);
    const emitido = new Map<string, number>();
    for (const d of docs)
      if (d.tipo === FACTURA || d.tipo === BOLETA)
        emitido.set(
          d.quotation_id,
          (emitido.get(d.quotation_id) ?? 0) + cadena.facturado(d.id),
        );
    return new Map(
      eventos.map((e) => [
        e.quotation_id,
        Math.max(0, e.total - (emitido.get(e.quotation_id) ?? 0)),
      ]),
    );
  }

  async lista(
    companyId: number,
    desde: string,
    hasta: string,
  ): Promise<NotaDeVentaDeLaLista[]> {
    const [eventos, reservas, solicitudes] = await Promise.all([
      this.repo.eventos(companyId, desde, hasta),
      this.repo.reservas(companyId, desde, hasta),
      this.repo.solicitudes(companyId, desde, hasta),
    ]);
    const [queda, ordenes] = await Promise.all([
      this.quedaDe(companyId, eventos),
      this.documentos.ordenesDeLosEventos(
        companyId,
        eventos.map((e) => e.quotation_id),
      ),
    ]);
    return [
      // Lo que se terminó de facturar en Eventia después de marcarlo ya no
      // es nota de venta (como antes en «Facturados fuera de Eventia»).
      ...eventos.flatMap((e) => {
        const total = queda.get(e.quotation_id) ?? 0;
        return total > 1
          ? [
              {
                origen: 'eventos' as const,
                pestana: 'eventos' as const,
                id: e.quotation_id,
                fecha: e.fecha,
                que: queDelEvento(e),
                titulo: `Nota de venta · #${e.numero}`,
                detalle: [
                  e.tipoDeEvento || 'evento',
                  ...(ordenes.get(e.quotation_id) ?? []).map(
                    (o) => `OC ${o.numero}`,
                  ),
                ].join(' · '),
                cliente: e.cliente,
                total,
                marcado_por: e.marcado_por,
                marcado_en: e.marcado_en,
                noVuelve: noVuelveElEvento(e.fecha),
              },
            ]
          : [];
      }),
      ...reservas.map((r) => ({
        origen: 'cabanas' as const,
        pestana: 'cabanas' as const,
        id: r.reserva_id,
        fecha: r.llegada,
        que: queDeLaReserva(r),
        titulo: `Nota de venta · ${r.cabana || (r.numero ? `Cabaña ${r.numero}` : 'Cabaña')}`,
        detalle: [
          r.noches
            ? `${r.noches} ${r.noches === 1 ? 'noche' : 'noches'}`
            : null,
          r.codigo ? `reserva ${r.codigo}` : null,
        ]
          .filter(Boolean)
          .join(' · '),
        cliente: r.huesped,
        total: r.monto,
        marcado_por: r.marcado_por,
        marcado_en: r.marcado_en,
        noVuelve: noVuelveLaReserva(r.salida),
      })),
      ...solicitudes.map((s) => ({
        origen: 'recepcion' as const,
        pestana: s.aloha_reserva_id
          ? ('cabanas' as const)
          : ('recepcion' as const),
        id: String(s.id),
        fecha: diaDeChile(s.created_at),
        que: queDeLaSolicitud(s),
        titulo: 'Nota de venta · Recepción',
        detalle: [
          s.tipo === FACTURA ? 'factura' : 'boleta',
          s.detalle[0]?.descripcion
            ? `${s.detalle[0].descripcion}${s.detalle.length > 1 ? ` y ${s.detalle.length - 1} más` : ''}`
            : null,
        ]
          .filter(Boolean)
          .join(' · '),
        cliente: receptorDe(s)?.razon_social || s.para || null,
        total: s.total,
        marcado_por: s.marcado_por,
        marcado_en: s.marcado_en,
        // «Por aprobar» muestra todas las pendientes, de cualquier fecha.
        noVuelve: null,
      })),
    ].sort((a, b) => (b.fecha ?? '').localeCompare(a.fecha ?? ''));
  }

  /** El PDF de una nota de venta. Se arma cada vez; no se guarda. */
  async pdf(
    companyId: number,
    origen: OrigenDeLaNotaDeVenta,
    id: string,
  ): Promise<{ pdf: Buffer; archivo: string }> {
    const datos =
      origen === 'eventos'
        ? await this.delEvento(companyId, id)
        : origen === 'cabanas'
          ? await this.deLaReserva(companyId, id)
          : await this.deLaSolicitud(companyId, id);
    const { logo_url, ...emisor } = await this.emisor.emisor(companyId);
    const logo = logo_url ? await this.emisor.logoComoDato(logo_url) : null;
    const html = hojaDeLaNotaDeVenta({
      ...datos,
      emisor: { ...emisor, logo },
      hoy: hoyEnChile(),
    });
    this.logger.info(`nota de venta ${origen} ${id} por ${pesos(datos.total)}`);
    return {
      pdf: await this.impresora.imprimir(html),
      archivo: archivoDe(
        origen,
        origen === 'eventos'
          ? datos.que.replace(/^Evento #(\d+).*$/, '$1')
          : id,
      ),
    };
  }

  /** Como la factura que se emitiría: el borrador de BelIA de todo lo que
   *  queda (la cotización, con el receptor de la ficha) y las OC del evento
   *  como referencia. */
  private async delEvento(
    companyId: number,
    quotationId: string,
  ): Promise<Omit<NotaDeVentaParaImprimir, 'emisor' | 'hoy'>> {
    const [marcado] = await this.repo.eventos(companyId, '', '', quotationId);
    if (!marcado)
      throw new NotFoundException('Ese evento no tiene nota de venta');
    const [ctx, ocs] = await Promise.all([
      this.facturas.contexto(quotationId, companyId, null),
      this.documentos.ordenesDelEvento(quotationId, companyId),
    ]);
    const borrador = armarBorrador(
      { ...ctx, porcentaje: null, lineaDeLaOC: null },
      FACTURA,
    );
    const lineas: LineaDeLaNotaDeVenta[] = borrador.pedida.lineas.map((l) => ({
      descripcion: l.descripcion_larga
        ? `${l.descripcion} · ${l.descripcion_larga}`
        : l.descripcion,
      cantidad: l.cantidad,
      precio: l.precio,
      total: valorDeLaLinea(l),
    }));
    const total = lineas.reduce((s, l) => s + l.total, 0);
    if (total <= 1)
      throw new BadRequestException(
        'A ese evento no le queda nada por facturar',
      );
    const r = borrador.pedida.receptor;
    return {
      que: queDelEvento(marcado),
      fecha: marcado.fecha ?? hoyEnChile(),
      condicion: null,
      destinatario: {
        nombre: r.razon_social || marcado.cliente,
        rut: r.rut || null,
        giro: r.giro,
        direccion: r.direccion,
        comuna: r.comuna,
        ciudad: r.ciudad,
      },
      lineas,
      referencias: ocs.map(
        (o) =>
          `Orden de compra N° ${o.numero}${o.fecha ? ` · ${fechaDeLaHoja(o.fecha)}` : ''}`,
      ),
      observaciones: [`Cotización N° ${marcado.numero}`],
      total,
    };
  }

  private async deLaReserva(
    companyId: number,
    reservaId: string,
  ): Promise<Omit<NotaDeVentaParaImprimir, 'emisor' | 'hoy'>> {
    const [r] = await this.repo.reservas(companyId, '', '', reservaId);
    if (!r) throw new NotFoundException('Esa reserva no tiene nota de venta');
    const estadia = [
      r.noches ? `${r.noches} ${r.noches === 1 ? 'noche' : 'noches'}` : null,
      r.llegada && r.salida
        ? `${fechaDeLaHoja(r.llegada)} al ${fechaDeLaHoja(r.salida)}`
        : null,
    ]
      .filter(Boolean)
      .join(' · ');
    return {
      que: queDeLaReserva(r),
      fecha: r.llegada ?? hoyEnChile(),
      condicion: null,
      destinatario: { nombre: r.huesped, rut: null },
      lineas: [
        {
          descripcion: `Alojamiento ${r.cabana || 'cabaña'}${estadia ? ` · ${estadia}` : ''}`,
          cantidad: 1,
          precio: r.monto,
          total: r.monto,
        },
      ],
      referencias: r.codigo ? [`Reserva de Aloha ${r.codigo}`] : [],
      observaciones: r.adultos ? [`${r.adultos} adultos`] : [],
      total: r.monto,
    };
  }

  private async deLaSolicitud(
    companyId: number,
    id: string,
  ): Promise<Omit<NotaDeVentaParaImprimir, 'emisor' | 'hoy'>> {
    const n = Number(id);
    const [s] = Number.isInteger(n)
      ? await this.repo.solicitudes(companyId, '', '', n)
      : [];
    if (!s) throw new NotFoundException('Esa solicitud no tiene nota de venta');
    const r = receptorDe(s);
    const lineas = s.detalle.map((l) => {
      const linea = {
        descripcion: l.descripcion ?? '',
        cantidad: Number(l.cantidad ?? 1),
        precio: Number(l.precio ?? 0),
        descuento: l.descuento ?? null,
      };
      return { ...linea, total: valorDeLaLinea(linea) };
    });
    return {
      que: queDeLaSolicitud(s),
      fecha: diaDeChile(s.created_at),
      condicion: s.medio_de_pago ? `Contado · ${s.medio_de_pago}` : null,
      destinatario: {
        nombre: r?.razon_social || s.para || 'Consumidor final',
        rut: r?.rut || null,
        giro: r?.giro,
        direccion: r?.direccion,
        comuna: r?.comuna,
        ciudad: r?.ciudad,
      },
      lineas,
      referencias: [],
      observaciones: s.solicitada_por_nombre
        ? [`Pedida por ${s.solicitada_por_nombre} en recepción`]
        : [],
      total: s.total,
    };
  }

  /** «✓ Emitir» en Cabañas: la reserva vuelve a «Por boletear». Recepción
   *  no la devuelve: tampoco la marca (doc 26). */
  async emitirReserva(user: User, reservaId: string) {
    recepcionSolicita(user);
    const [r] = await this.repo.reservas(user.company_id, '', '', reservaId);
    if (!r)
      throw new ConflictException('Esa reserva ya no tiene nota de venta');
    // §9.84: si «Por boletear» no la mostraría, se queda como nota de venta.
    const motivo = noVuelveLaReserva(r.salida);
    if (motivo) throw new ConflictException(motivo);
    if (!(await this.repo.devolverReserva(user.company_id, reservaId)))
      throw new ConflictException('Esa reserva ya no tiene nota de venta');
    this.logger.info(`reserva de Aloha ${reservaId}: vuelve a «Por boletear»`);
    return { ok: true };
  }

  /** «✓ Emitir» en Recepción: la solicitud vuelve a «Por aprobar». */
  async emitirSolicitud(user: User, id: number) {
    if (!(await this.repo.devolverSolicitud(user.company_id, id)))
      throw new ConflictException('Esa solicitud ya no tiene nota de venta');
    this.logger.info(`solicitud ${id}: vuelve a «Por aprobar»`);
    return { ok: true };
  }
}
