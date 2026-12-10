import {
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { FacturasDelEventoService } from 'src/facturacion/facturas/facturas-del-evento.service';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { QuotationFollowupsService } from 'src/quotation-followups/quotation-followups.service';
import { avisoDeBuzonPersonal } from 'src/quotations/envio-belia/buzones';
import {
  EnvioConBeliaService,
  type EnvioPreparado,
  type EnvioSaltado,
} from 'src/quotations/envio-belia/envio-con-belia.service';
import {
  RespuestaConBeliaService,
  type FacturasDelCorreo,
} from 'src/quotations/envio-belia/respuesta-con-belia.service';
import { SeguimientoConBeliaService } from 'src/quotations/envio-belia/seguimiento-con-belia.service';
import { fechaEnChile } from 'src/quotations/seguimiento/elegibles';
import type { User } from 'src/users/entities/user.entity';
import { enlaceDe, ErrorDeHerramienta, pesos } from '../herramientas/comun';
import { puedeVerFacturas } from '../herramientas/facturas';
import {
  semaforo,
  type InfoDeBitacora,
} from '../herramientas/seguimientos-pendientes';
import type { ResultadoDeAplicar, TarjetaDePropuesta } from './comun';
import { PropuestasRepository, type Propuesta } from './propuestas.repository';
import { huellaDe, type CotizacionParaCambiar } from './reglas';

// «ENVÍA LAS SOLICITADAS» (doc 20 §19; Felipe, 27-11-2026: «que los envíe
// BelIA, pero que antes me muestre un detalle de qué le dirá a cada uno»).
//
// La herramienta prepara cada correo (`EnvioConBeliaService.preparar`: el
// borrador en el hilo de contacto@, con la tabla verde y la firma) y arma
// una tarjeta por cotización con el texto completo. Nada sale hasta el
// «Sí, enviar» de la persona (una por una o «Enviar todas» en la
// ventanilla); con su «No», el borrador se bota.
//
// Desde el 28-11-2026 también los SEGUIMIENTOS (doc 20 §20; Felipe: «Sí,
// prepáralo», «siempre desde contacto@»): la misma tarjeta, con
// `clase: 'seguimiento'` dentro de la propuesta (tipo `envio`, sin
// migración), preparada por `SeguimientoConBeliaService`.
//
// Desde el 01-12-2026, el CORREO A PEDIDO (doc 20 §22; Felipe: «que BelIA
// sea capaz de enviar ese correo, una vez que yo le confirme»): lo que la
// persona quiere decirle al cliente, con las facturas vigentes del evento
// adjuntas si las pide y su cargo ve la facturación (§21). La misma
// tarjeta, con `clase: 'respuesta'`, preparada por `RespuestaConBeliaService`.

/** Qué se envía: la cotización en Solicitada o el seguimiento. */
export type ClaseDeEnvio = 'cotizacion' | 'seguimiento';

const SIN_PERMISO =
  'Su cargo no tiene permiso para ver la facturación: no puede adjuntar facturas.';

const dia = (ymd: string | null): string =>
  ymd ? `, del ${ymd.split('-').reverse().join('-')}` : '';

/** Tope por pedido: el tiempo de la IA y las tarjetas de un turno. */
export const TOPE_DE_ENVIOS = 20;
/** Cuántas se preparan a la vez (la IA tarda ~30 s cada una). */
const A_LA_VEZ = 5;

export type ResultadoDeLaTanda = {
  tarjetas: TarjetaDePropuesta[];
  saltadas: EnvioSaltado[];
  fallas: Array<{ numero: number; cliente: string; error: string }>;
  quedan: number;
};

/** Corre `tarea` sobre la lista, `n` a la vez, en orden. */
async function deANPorVez<T, R>(
  lista: T[],
  n: number,
  tarea: (x: T) => Promise<R>,
): Promise<R[]> {
  const salida: R[] = new Array<R>(lista.length);
  let siguiente = 0;
  const obrero = async () => {
    while (siguiente < lista.length) {
      const i = siguiente++;
      salida[i] = await tarea(lista[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(n, lista.length) }, obrero));
  return salida;
}

const esPreparado = (x: unknown): x is EnvioPreparado =>
  Boolean(x && typeof (x as EnvioPreparado).borrador_id === 'string');

/** Lo que guarda la propuesta de una cotización frenada por la revisión
 *  antes del envío (doc 13): no hay correo, solo lo que encontró. */
type EnvioFrenado = EnvioSaltado & {
  frenada: { graves: string[]; avisos: string[] };
};
export const esFrenada = (x: unknown): x is EnvioFrenado =>
  Boolean(x && typeof x === 'object' && (x as EnvioFrenado).frenada);

@Injectable()
export class EnvioDesdeElChat {
  constructor(
    private readonly guardadas: PropuestasRepository,
    private readonly envio: EnvioConBeliaService,
    private readonly seguimientos: SeguimientoConBeliaService,
    private readonly bitacora: QuotationFollowupsService,
    private readonly logger: PinoLogger,
    // El correo a pedido y sus facturas (doc 20 §21 y §22).
    @Optional() private readonly respuestas?: RespuestaConBeliaService,
    @Optional() private readonly facturas?: FacturasDelEventoService,
  ) {
    this.logger.setContext(EnvioDesdeElChat.name);
  }

  /** Las facturas vigentes del evento con su PDF, para quien las puede
   *  ver. Todas tienen que tener su PDF: el correo dice que van adjuntas. */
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
    if (r.sin_pdf.length > 0) {
      throw new ErrorDeHerramienta(
        `La factura N° ${r.sin_pdf.map((f) => f ?? 's/n').join(', ')} de la N° ${q.quotation_number} no tiene PDF: se lo pedí a facturacion.cl y todavía no lo entrega. Pídemelo de nuevo en unos minutos, o pídeme solo el borrador y la adjuntas a mano.`,
      );
    }
    return r;
  }

  /** «Mándale las facturas a…», «escríbele que… y envíalo» (doc 20 §22):
   *  el correo a pedido, listo para salir, con su tarjeta. */
  async proponerRespuesta(
    usuario: User,
    por: { numero: number } | { id: string },
    instruccion: string,
    adjuntarFacturas: boolean,
    // La persona pidió expresamente «en el hilo» (doc 20 §27).
    enElHilo = false,
  ): Promise<TarjetaDePropuesta | EnvioSaltado> {
    if (!this.respuestas) {
      throw new ErrorDeHerramienta(
        'El envío con BelIA no está disponible en este motor.',
      );
    }
    const q = await this.guardadas.cotizacionParaCambiar(
      usuario.company_id,
      por,
    );
    if (!q) {
      throw new ErrorDeHerramienta(
        'numero' in por
          ? `No hay ninguna cotización N° ${por.numero} en esta empresa.`
          : 'No encontré la cotización abierta.',
      );
    }
    let facturas: FacturasDelCorreo | null = null;
    if (adjuntarFacturas) {
      const { vigentes } = await this.facturasDe(usuario, q);
      facturas = {
        lineas: vigentes.map(
          (d) =>
            `Factura N° ${d.folio ?? 's/n'}${dia(d.fecha)}, por ${pesos(d.total)}${d.estado === 'Rebajada' ? ` (rebajada con nota de crédito: vale ${pesos(d.vale)})` : ''}${d.oc ? `, orden de compra ${d.oc}` : ''}`,
        ),
        rotulos: vigentes.map(
          (d) => `Factura N° ${d.folio ?? 's/n'} (${pesos(d.total)})`,
        ),
        folios: vigentes.map((d) => d.folio),
      };
    }
    return this.prepararUna(usuario, q.id, null, {
      instruccion,
      facturas,
      enElHilo,
    });
  }

  /** Prepara las solicitadas (o los seguimientos) que la persona ve
   *  (`laVe`), o solo las de `numeros`, y arma sus tarjetas. */
  async proponer(
    usuario: User,
    laVe: (q: { clients: { client_type: string | null } | null }) => boolean,
    numeros?: number[],
    clase: ClaseDeEnvio = 'cotizacion',
  ): Promise<ResultadoDeLaTanda> {
    const empresa = usuario.company_id;
    const seguimiento = clase === 'seguimiento';
    let lista: Array<{
      id: string;
      quotation_number: number;
      clients: { name: string | null; client_type: string | null } | null;
    }> = seguimiento
      ? (await this.guardadas.enSeguimiento(empresa)).filter(laVe)
      : (await this.guardadas.solicitadas(empresa)).filter(laVe);
    if (numeros?.length) {
      const pedidas = new Set(numeros);
      lista = lista.filter((q) => pedidas.has(q.quotation_number));
      const faltan = numeros.filter(
        (n) => !lista.some((q) => q.quotation_number === n),
      );
      if (lista.length === 0) {
        throw new ErrorDeHerramienta(
          seguimiento
            ? `No encontré cotizaciones enviadas o en negociación con esos N° (${faltan.join(', ')}): o no existen, o no están en esos estados, o su cargo no las ve.`
            : `No encontré solicitadas con esos N° (${faltan.join(', ')}): o no existen, o no están en Solicitada, o son requerimientos.`,
        );
      }
    } else if (seguimiento) {
      // La tanda: las que «Requieren seguimiento», con la regla del
      // tablero, de la más urgente a la menos.
      const info = (await this.bitacora.mapByCompany(empresa)) as Record<
        string,
        InfoDeBitacora
      >;
      const hoy = fechaEnChile();
      lista = (
        lista as Awaited<ReturnType<PropuestasRepository['enSeguimiento']>>
      )
        .map((q) => ({ q, s: semaforo(q, info[q.id], hoy) }))
        .filter((x) => x.s.requiere)
        .sort(
          (a, b) =>
            (b.s.requiere ? b.s.urgencia : 0) -
            (a.s.requiere ? a.s.urgencia : 0),
        )
        .map((x) => x.q);
    }
    if (lista.length === 0) {
      throw new ErrorDeHerramienta(
        seguimiento
          ? 'No hay cotizaciones que requieran seguimiento y que puedas enviar.'
          : 'No hay cotizaciones en Solicitada que puedas enviar.',
      );
    }
    const tanda = lista.slice(0, TOPE_DE_ENVIOS);
    const r: ResultadoDeLaTanda = {
      tarjetas: [],
      saltadas: [],
      fallas: [],
      quedan: lista.length - tanda.length,
    };
    const hechos = await deANPorVez(tanda, A_LA_VEZ, async (q) => {
      try {
        return await this.prepararUna(
          usuario,
          q.id,
          seguimiento ? { aPedido: Boolean(numeros?.length) } : null,
        );
      } catch (e) {
        this.logger.warn(
          `N° ${q.quotation_number}: no pude preparar el envío: ${mensajeDe(e)}`,
        );
        return {
          falla: {
            numero: q.quotation_number,
            cliente: q.clients?.name ?? '',
            error: mensajeDe(e).slice(0, 200),
          },
        };
      }
    });
    for (const h of hechos) {
      if ('falla' in h) r.fallas.push(h.falla);
      else if ('motivo' in h) r.saltadas.push(h);
      else r.tarjetas.push(h);
    }
    return r;
  }

  private async prepararUna(
    usuario: User,
    quotationId: string,
    // Con esto, un seguimiento (doc 20 §20); sin esto, la cotización.
    deSeguimiento: { aPedido: boolean } | null,
    // Con esto, el correo a pedido (doc 20 §22).
    aPedido?: {
      instruccion: string;
      facturas: FacturasDelCorreo | null;
      enElHilo?: boolean;
    },
    // «Revisado, sale igual» (doc 13): por qué sale con lo que marcó la
    // revisión antes del envío.
    saleIgual?: string,
  ): Promise<TarjetaDePropuesta | EnvioSaltado> {
    const empresa = usuario.company_id;
    // Lo que esperaba de antes se reemplaza: su borrador se bota primero,
    // o el hilo ya tendría uno y no se escribiría otro.
    for (const viejo of await this.guardadas.enviosPendientes(
      empresa,
      quotationId,
      usuario.id,
    )) {
      if (esPreparado(viejo)) await this.envio.botar(viejo);
    }
    await this.guardadas.descartarPendientes(empresa, quotationId, usuario.id);

    const listo = aPedido
      ? await this.respuestas!.preparar(
          quotationId,
          usuario,
          aPedido.instruccion,
          aPedido.facturas,
          aPedido.enElHilo === true,
        )
      : deSeguimiento
        ? await this.seguimientos.preparar(
            quotationId,
            usuario,
            deSeguimiento.aPedido,
          )
        : await this.envio.preparar(quotationId, usuario, saleIgual);
    if (!esPreparado(listo) && !esFrenada(listo)) return listo;
    const q = await this.guardadas.cotizacionParaCambiar(empresa, {
      id: quotationId,
    });
    if (!q) throw new Error('la cotización desapareció');
    if (esFrenada(listo)) return this.frenada(usuario, listo, q);
    const fila = await this.guardadas.crearPropuesta({
      company_id: empresa,
      quotation_id: q.id,
      usuario_id: usuario.id,
      usuario_nombre: usuario.full_name?.trim() || null,
      tipo: 'envio',
      resumen:
        listo.resumen ||
        (aPedido
          ? `Enviarle el correo a ${listo.para}`
          : deSeguimiento
            ? `Enviarle el seguimiento a ${listo.para}`
            : `Enviarle la cotización a ${listo.para}`),
      antes: {},
      despues: listo as unknown as Record<string, unknown>,
      huella_antes: huellaDe(q),
    });
    return this.tarjeta(fila, listo, q, usuario);
  }

  /** La cotización que frenó la revisión antes del envío (doc 13): queda
   *  como propuesta, sin correo, para que la tarjeta muestre qué falta y
   *  ofrezca «Revisado, sale igual». No se puede aplicar. */
  private async frenada(
    usuario: User,
    f: EnvioFrenado,
    q: CotizacionParaCambiar,
  ): Promise<TarjetaDePropuesta> {
    const fila = await this.guardadas.crearPropuesta({
      company_id: usuario.company_id,
      quotation_id: q.id,
      usuario_id: usuario.id,
      usuario_nombre: usuario.full_name?.trim() || null,
      tipo: 'envio',
      resumen: 'La revisión antes del envío la frenó',
      antes: {},
      despues: f as unknown as Record<string, unknown>,
      huella_antes: huellaDe(q),
    });
    return {
      id: fila.id,
      tipo: 'envio',
      numero: f.numero,
      cliente: f.cliente,
      cotizacion_id: f.quotation_id,
      enlace: enlaceDe(q, usuario.role, true),
      resumen: fila.resumen,
      lineas: [],
      frenada: f.frenada,
      avisos: [],
      se_puede_deshacer: false,
      vence_at: fila.vence_at,
    };
  }

  /** «Revisado, sale igual» en una tarjeta frenada (doc 13; doc 20 §26):
   *  solo quien la pidió y mientras espera. La nota va a la bitácora con el
   *  motivo y el correo se escribe. Devuelve la tarjeta nueva, con el
   *  correo listo para el «Sí, enviar». */
  async saleIgual(
    usuario: User,
    id: string,
    motivo: string,
  ): Promise<TarjetaDePropuesta> {
    const p = await this.guardadas.propuesta(usuario.company_id, id);
    if (!p || p.usuario_id !== usuario.id) {
      throw new NotFoundException('Esa propuesta no existe o no es tuya.');
    }
    if (p.estado !== 'pendiente' || !esFrenada(p.despues) || !p.quotation_id) {
      throw new ConflictException(
        'Esa tarjeta ya no está esperando: pídeme el envío de nuevo.',
      );
    }
    const r = await this.prepararUna(
      usuario,
      p.quotation_id,
      null,
      undefined,
      motivo.trim(),
    );
    if ('motivo' in r) {
      throw new ConflictException(
        `La N° ${r.numero} no se preparó: ${r.motivo}`,
      );
    }
    return r;
  }

  private tarjeta(
    fila: Propuesta,
    e: EnvioPreparado,
    q: CotizacionParaCambiar,
    usuario: User,
  ): TarjetaDePropuesta {
    return {
      id: fila.id,
      tipo: 'envio',
      numero: e.numero,
      cliente: e.cliente,
      cotizacion_id: e.quotation_id,
      enlace: enlaceDe(q, usuario.role, true),
      resumen: fila.resumen,
      lineas: [],
      envio: {
        clase: e.clase ?? 'cotizacion',
        ...(e.clase === 'respuesta' ? { adjuntos: e.adjuntos ?? [] } : {}),
        ...(e.solo_borrador ? { solo_borrador: true } : {}),
        para: e.para,
        cc: e.cc,
        desde: e.buzon,
        en_hilo: e.en_hilo,
        asunto: e.asunto,
        texto: e.texto,
        total: e.total,
        para_real: e.para_real,
      },
      avisos: [
        ...(e.para_real
          ? [
              `Laboratorio: va a ${e.para} en vez de ${e.para_real}. Ningún cliente recibe nada.`,
            ]
          : []),
        // Pidió «en el hilo» (doc 20 §27): dónde va a quedar, antes del «Sí».
        ...(e.hilo_del_cliente
          ? [
              `No hay hilo de esta cotización: va en el último hilo con el cliente, «${e.asunto}», en ${e.buzon}.`,
            ]
          : []),
        ...(e.sin_hilo_con_el_cliente
          ? ['No encontré un hilo con este cliente: va como correo nuevo.']
          : []),
        ...(e.solo_borrador ? [avisoDeBuzonPersonal(e.buzon)] : []),
        // La revisión antes del envío (doc 13): lo que no frena, a la vista.
        ...(e.avisos_de_la_revision ?? []).map((a) => `Revisión: ${a}`),
      ],
      se_puede_deshacer: false,
      vence_at: fila.vence_at,
    };
  }

  /** El «Sí, enviar»: revisa que nadie la haya cambiado y la envía. */
  async enviar(
    usuario: User,
    p: Propuesta,
    q: CotizacionParaCambiar,
  ): Promise<ResultadoDeAplicar> {
    if (huellaDe(q) !== p.huella_antes) {
      throw new ErrorDeHerramienta(
        `La N° ${q.quotation_number} cambió desde que preparé el correo (alguien la guardó entre medio): la tabla ya no calza. Pídemelo de nuevo.`,
      );
    }
    if (esFrenada(p.despues)) {
      throw new ErrorDeHerramienta(
        `La N° ${q.quotation_number} está frenada por la revisión: corrígela en el cotizador o marca «Revisado, sale igual».`,
      );
    }
    if (!esPreparado(p.despues)) {
      throw new ErrorDeHerramienta('A esa propuesta le falta el correo.');
    }
    const r =
      p.despues.clase === 'respuesta'
        ? await this.enviarRespuesta(usuario, p.despues, q)
        : p.despues.clase === 'seguimiento'
          ? await this.seguimientos.enviar(p.despues, usuario)
          : await this.envio.enviar(p.despues, usuario);
    return {
      estado: 'aplicada',
      numero: q.quotation_number,
      enlace: enlaceDe(q, usuario.role, true),
      aviso: r.aviso,
    };
  }

  /** El «Sí» del correo a pedido: las facturas se leen de nuevo, con el
   *  permiso de ahora, y tienen que ser las mismas que mostró la tarjeta. */
  private async enviarRespuesta(
    usuario: User,
    e: EnvioPreparado,
    q: CotizacionParaCambiar,
  ) {
    if (!this.respuestas) {
      throw new ErrorDeHerramienta(
        'El envío con BelIA no está disponible en este motor.',
      );
    }
    if (!e.folios?.length) return this.respuestas.enviar(e, usuario, []);
    const { pdfs } = await this.facturasDe(usuario, q);
    const ahora = pdfs.map((x) => x.folio);
    if (ahora.join() !== e.folios.join()) {
      throw new ErrorDeHerramienta(
        `Las facturas vigentes de la N° ${q.quotation_number} cambiaron desde que preparé el correo: no lo envié. Pídemelo de nuevo.`,
      );
    }
    return this.respuestas.enviar(
      e,
      usuario,
      pdfs.map((x) => ({
        name: x.nombre,
        contentType: 'application/pdf',
        contentBytes: x.pdf.toString('base64'),
      })),
    );
  }

  /** El «No»: el borrador que dejó BelIA se bota. */
  async alDescartar(p: Propuesta): Promise<void> {
    if (esPreparado(p.despues)) await this.envio.botar(p.despues);
  }
}
