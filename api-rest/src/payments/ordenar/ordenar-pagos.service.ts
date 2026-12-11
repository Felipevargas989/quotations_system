import {
  BadRequestException,
  ConflictException,
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { QuotationFollowupsService } from 'src/quotation-followups/quotation-followups.service';
import { QuotationStatus } from 'src/quotations/constants/constants';
import { QuotationsService } from 'src/quotations/quotations.service';
import type { User } from 'src/users/entities/user.entity';
import {
  rutaDelComprobante,
  type ResultadoDeLectura,
} from '../comprobantes/leer-comprobante';
import { LeerComprobanteService } from '../comprobantes/leer-comprobante.service';
import { PaymentStatus } from '../constants';
import { diaDe, hoyEnChile, pesos } from '../cuotas-que-se-llenan';
import { PaymentsRepository } from '../payments.repository';
import { PaymentsService } from '../payments.service';
import {
  huellaDelPlan,
  pagosReales,
  planOrdenado,
  revisarComprobante,
  type CuotaParaOrdenar,
  type EstadoDelComprobante,
  type LeidoDelComprobante,
  type PiezaParaOrdenar,
} from '../plan-ordenado';
import {
  ajustarAlComprobante,
  esEfectivo,
  juntarPorComprobante,
  revisarPorComprobante,
  type AjusteAlComprobante,
  type FechaDelComprobante,
  type Union,
} from '../transferencias-reales';
import {
  conFechaDelComprobante,
  type PlanListo,
} from './fecha-del-comprobante';
import {
  LoQueSobraService,
  type DecisionDelSobrante,
  type SobraDeLaVarita,
} from './lo-que-sobra.service';
import { OrdenarPagosRepository } from './ordenar-pagos.repository';

export type { DecisionDelSobrante } from './lo-que-sobra.service';

/** Cuántos comprobantes lee la IA por cada apretón de la varita. Los que
 *  quedan salen «sin leer»; el siguiente apretón sigue con ellos (los ya
 *  leídos están en la caché). */
export const TOPE_DE_LECTURAS = 12;

const VIVOS = new Set<string>([
  QuotationStatus.ACEPTADA,
  QuotationStatus.REALIZADA,
]);

type Pieza = PiezaParaOrdenar & { quotation_id: string };

export interface PropuestaDeOrden {
  /** false: la varita no puede ordenar (motivo dice por qué). */
  puede: boolean;
  motivo?: string;
  yaOrdenado: boolean;
  huella: string;
  total: number;
  pagos: Array<{
    numero: number;
    medio: string | null;
    /** Lo que queda en su cuota (con tope, puede ser menos que el pago). */
    monto: number;
    fecha: string;
    comprobante: EstadoDelComprobante;
    /** El pago entero, si su cuota se queda con menos (caso 353). */
    transferencia?: number;
    /** Lo cargado, si el comprobante dice otro monto (regla 4). */
    cargado?: number;
    /** Un pago que ya no cabe: el número de la cuota donde queda. */
    enLaCuotaDe?: number;
  }>;
  /** Las cuotas que quedan por cobrar, con su saldo. */
  saldos: Array<{
    payment_number: number;
    amount: number;
    due_date: string;
    payment_type: string;
    status: string;
  }>;
  avisos: string[];
  /** Pagaron de más (caso 353): lo que dicen los comprobantes contra lo
   *  que cuesta el evento. `porDecidir` es lo que sobra y todavía no es
   *  reembolso ni adicional cobrado: «Sí, ordenar» pide decidirlo. */
  sobra?: SobraDeLaVarita;
  /** Lo que falta para poder ordenar (comprobantes que no están, no se
   *  leen o no calzan con lo cargado), una línea por cosa. */
  pendientes: string[];
}

/**
 * Lo que se guarda de una lectura de BelIA: la caché de la varita y la del
 * simulador en seco (`scripts/simulador-varita`), con la misma regla.
 */
export function lecturaParaGuardar(
  r: ResultadoDeLectura,
): LeidoDelComprobante & {
  medio: string | null;
} {
  return {
    es_comprobante: r.propuesta !== null,
    monto: r.propuesta?.monto ?? null,
    fecha: r.propuesta?.fecha ?? null,
    medio: r.propuesta?.medio ?? null,
  };
}

const clp = (n: number) => `$${n.toLocaleString('es-CL')}`;
const ddmm = (dia: string) => dia.split('-').reverse().join('-');

/**
 * LA VARITA «ORDENAR PAGOS» (doc 14 §Ordenar pagos, Felipe 10-12-2026).
 * Proponer no cambia nada; aplicar guarda la foto, ordena y vuelve a
 * llenar. La regla pura está en `plan-ordenado.ts`.
 */
@Injectable()
export class OrdenarPagosService {
  constructor(
    private readonly repo: OrdenarPagosRepository,
    private readonly paymentsRepository: PaymentsRepository,
    private readonly paymentsService: PaymentsService,
    @Inject(forwardRef(() => QuotationsService))
    private readonly quotationsService: QuotationsService,
    private readonly lector: LeerComprobanteService,
    private readonly loQueSobra: LoQueSobraService,
    private readonly logger: PinoLogger,
    @Optional() private readonly bitacora?: QuotationFollowupsService,
  ) {
    this.logger.setContext(OrdenarPagosService.name);
  }

  /** La cotización, si es de la empresa y está aceptada o realizada. */
  private async eventoVivo(quotationId: string, companyId: number) {
    const { data: q } = await this.quotationsService.findOne(quotationId);
    if (!q || q.company_id !== companyId) {
      throw new NotFoundException('Cotización no encontrada');
    }
    if (!VIVOS.has(q.quotation_status)) {
      throw new BadRequestException(
        q.quotation_status === QuotationStatus.CANCELADA
          ? 'Este evento está anulado: su plan de pagos quedó cerrado y no se ordena.'
          : 'Los pagos se ordenan en un evento aceptado o realizado.',
      );
    }
    return q;
  }

  /** Las cuotas (con su comentario y su nota) y las piezas de pago. */
  async leerPlan(quotationId: string, companyId: number) {
    const { data, error } =
      await this.paymentsRepository.findAllPaymentsFromQuotation(
        [quotationId],
        companyId,
      );
    if (error) throw error;
    const filas = data || [];
    const cuotas: Array<CuotaParaOrdenar & { paid_date: string | null }> =
      filas.map((c) => ({
        id: c.id,
        payment_number: c.payment_number,
        amount: c.amount,
        due_date: diaDe(c.due_date as unknown as string),
        status: c.status,
        payment_type: c.payment_type ?? null,
        notes: c.notes ?? null,
        paid_date: c.paid_date ? diaDe(c.paid_date as unknown as string) : null,
        // La misma definición de `PaymentsService.leerPlan`.
        pagadaPorFuera:
          c.status === (PaymentStatus.PAGADO as string) &&
          Boolean(c.paid_date) &&
          (c.payment_transactions || []).length === 0,
      }));
    const piezas: Pieza[] = filas.flatMap((c) =>
      (c.payment_transactions || []).map((t) => ({
        id: t.id,
        payment_id: c.id,
        quotation_id: quotationId,
        amount: t.amount,
        pago_grupo: t.pago_grupo ?? `solo-${t.id}`,
        transaction_date: t.transaction_date ? diaDe(t.transaction_date) : null,
        created_at: t.created_at ? String(t.created_at) : null,
        payment_method: t.payment_method ?? null,
        notes: t.notes ?? null,
        receipt_photo_url: t.receipt_photo_url ?? null,
      })),
    );
    return { cuotas, piezas };
  }

  // ───────────────────────── proponer ─────────────────────────

  async proponer(
    quotationId: string,
    companyId: number,
  ): Promise<PropuestaDeOrden> {
    const q = await this.eventoVivo(quotationId, companyId);
    const { cuotas, piezas } = await this.leerPlan(quotationId, companyId);
    const huella = huellaDelPlan(cuotas, piezas, q.total_amount);
    const r = await this.ordenPorComprobante(
      cuotas,
      piezas,
      q.total_amount,
      companyId,
      quotationId,
    );
    if (!r.ok) {
      return {
        puede: false,
        motivo: r.motivo,
        yaOrdenado: false,
        huella,
        total: pesos(q.total_amount),
        pagos: [],
        saldos: [],
        avisos: [],
        pendientes: r.pendientes,
      };
    }
    const { plan, leidos, uniones, fechas, ajustes, sobra } = r;
    const avisos: string[] = uniones.map((u) => {
      const n = piezas.filter((x) => u.grupos.includes(x.pago_grupo));
      const montos = n.map((x) => clp(pesos(x.amount))).join(' + ');
      return `Junta ${n.length} registros (${montos}) en una transferencia de ${clp(u.monto)} del ${ddmm(u.fecha)}: sus comprobantes dicen el mismo pago.`;
    });
    for (const f of fechas) {
      const p = plan.pagos.find((x) => x.grupo === f.grupo);
      if (!p) continue;
      const cargado = f.cargadas.map(ddmm).join(' y el ');
      avisos.push(
        `Pago ${p.numero} (${clp(p.monto)}): cargado el ${cargado}, el comprobante dice ${ddmm(f.comprobante)}. La cuota queda con la fecha del comprobante.`,
      );
    }
    for (const a of ajustes) {
      const p = plan.pagos.find((x) => x.grupo === a.grupo);
      if (!p) continue;
      avisos.push(
        `Pago ${p.numero}: cargado por ${clp(a.cargado)}, el comprobante dice ${clp(a.comprobante)}. El registro queda en ${clp(a.comprobante)}, lo que dice el comprobante.`,
      );
    }
    // Lo de cada pago en su cuota: con tope, el que cruza se queda con lo
    // que cabe y los que ya no caben quedan en esa misma cuota.
    const enSuCuota = (grupo: string) => {
      const c = plan.cuotas.find((x) => x.tipo === 'pago' && x.grupo === grupo);
      const destino = plan.cuotas.find(
        (x) => x.tipo === 'pago' && x.grupo === plan.cuotaDelPago[grupo],
      );
      return { monto: c?.amount ?? 0, numeroDestino: destino?.payment_number };
    };
    const extra = (p: (typeof plan.pagos)[number]) => {
      const { monto, numeroDestino } = enSuCuota(p.grupo);
      const ajuste = ajustes.find((a) => a.grupo === p.grupo);
      return {
        monto,
        ...(monto !== p.monto ? { transferencia: p.monto } : {}),
        ...(ajuste ? { cargado: ajuste.cargado } : {}),
        ...(monto === 0 && numeroDestino ? { enLaCuotaDe: numeroDestino } : {}),
      };
    };
    const pagos = plan.pagos.map((p) => {
      // Lo que no es efectivo ya pasó la revisión: su comprobante calza.
      if (!esEfectivo(p.medio)) {
        return {
          numero: p.numero,
          medio: p.medio,
          fecha: p.fecha,
          comprobante: 'calza' as EstadoDelComprobante,
          ...extra(p),
        };
      }
      // El efectivo va con lo cargado; si trae comprobante, solo se revisa.
      const ruta = rutaDelComprobante(p.comprobante, companyId, quotationId);
      const rev = revisarComprobante(
        { ...p, comprobante: p.comprobante && ruta ? p.comprobante : null },
        ruta ? leidos.get(ruta) : undefined,
      );
      if (rev.aviso && rev.estado !== 'sin_comprobante') avisos.push(rev.aviso);
      return {
        numero: p.numero,
        medio: p.medio,
        fecha: p.fecha,
        comprobante: rev.estado,
        ...extra(p),
      };
    });
    return {
      puede: true,
      yaOrdenado: plan.yaOrdenado,
      huella,
      total: plan.total,
      pagos,
      saldos: plan.cuotas
        .filter((c) => c.tipo === 'saldo')
        .map((c) => ({
          payment_number: c.payment_number,
          amount: c.amount,
          due_date: c.due_date,
          payment_type: c.payment_type,
          status: c.status,
        })),
      avisos,
      ...(sobra ? { sobra } : {}),
      pendientes: [],
    };
  }

  /**
   * El orden por comprobante leído (Felipe, 10-12-2026, caso 210): primero
   * los porteros del plan con lo cargado; después se leen los comprobantes
   * y se revisa que cada pago que no es efectivo tenga el suyo y calce
   * (`revisarPorComprobante`); los pagos cuyos comprobantes dicen la misma
   * transferencia se juntan y recién ahí se arma el orden.
   */
  private async ordenPorComprobante(
    cuotas: CuotaParaOrdenar[],
    piezas: Pieza[],
    total: number | string | null | undefined,
    companyId: number,
    quotationId: string,
  ): Promise<
    | {
        ok: true;
        plan: PlanListo;
        leidos: Map<string, LeidoDelComprobante>;
        uniones: Union[];
        fechas: FechaDelComprobante[];
        ajustes: AjusteAlComprobante[];
        sobra: SobraDeLaVarita | null;
      }
    | { ok: false; motivo: string; pendientes: string[] }
  > {
    // Con tope también aquí: después de ordenar un pago de más (caso 353),
    // lo cargado ya suma lo que entró al banco, más que el total.
    const crudo = planOrdenado(cuotas, piezas, total, hoyEnChile(), {
      tope: true,
    });
    if (!crudo.ok) return { ok: false, motivo: crudo.motivo, pendientes: [] };

    const pagos = pagosReales(piezas).map((p) => ({
      ...p,
      // Un comprobante que no es de esta empresa y cotización no cuenta.
      comprobante: rutaDelComprobante(p.comprobante, companyId, quotationId)
        ? p.comprobante
        : null,
    }));
    const leidos = await this.leerComprobantes(
      pagos.map((p) => p.comprobante),
      companyId,
      quotationId,
    );
    const revision = revisarPorComprobante(pagos, (p) => {
      const ruta = rutaDelComprobante(p.comprobante, companyId, quotationId);
      return ruta ? leidos.get(ruta) : undefined;
    });
    if (!revision.ok) {
      const soloFaltan = revision.pendientes.every((x) =>
        ['sin_comprobante', 'sin_leer'].includes(x.tipo),
      );
      return {
        ok: false,
        motivo: soloFaltan
          ? 'Para ordenar, cada pago que no es en efectivo necesita su comprobante. Carga los que faltan:'
          : 'Los comprobantes no calzan con lo cargado, así que no ordené nada. Revisa esto:',
        pendientes: revision.pendientes.map((x) => x.texto),
      };
    }
    // El comprobante manda (regla 4) y, si pagaron de más, las cuotas no
    // pasan del total (caso 353): lo que sobra se decide al ordenar.
    const plan = planOrdenado(
      cuotas,
      ajustarAlComprobante(
        juntarPorComprobante(piezas, revision.uniones),
        revision.ajustes,
      ),
      total,
      hoyEnChile(),
      { tope: true },
    );
    if (!plan.ok) return { ok: false, motivo: plan.motivo, pendientes: [] };
    const sobra =
      plan.sobrante > 0
        ? await this.loQueSobra.calcular(
            plan.sobrante,
            pesos(total),
            companyId,
            quotationId,
          )
        : null;
    const conFecha = conFechaDelComprobante(plan, revision.fechas, cuotas);
    return {
      ok: true,
      plan: {
        ...conFecha,
        // Un pago por corregir o plata por decidir: todavía no está ordenado.
        yaOrdenado:
          conFecha.yaOrdenado &&
          revision.ajustes.length === 0 &&
          (sobra?.porDecidir ?? 0) === 0,
      },
      leidos,
      uniones: revision.uniones,
      fechas: revision.fechas,
      ajustes: revision.ajustes,
      sobra,
    };
  }

  /**
   * Lo que BelIA leyó de cada comprobante: primero la caché; los que no
   * están, se leen (hasta `TOPE_DE_LECTURAS` por apretón) y se guardan. Una
   * lectura que falla queda sin leer: nunca bota la propuesta.
   */
  private async leerComprobantes(
    comprobantes: (string | null)[],
    companyId: number,
    quotationId: string,
  ): Promise<Map<string, LeidoDelComprobante>> {
    const rutas = [
      ...new Set(
        comprobantes
          .map((c) => rutaDelComprobante(c, companyId, quotationId))
          .filter((r): r is string => !!r),
      ),
    ];
    const leidos = new Map<string, LeidoDelComprobante>();
    let guardadas: Awaited<ReturnType<OrdenarPagosRepository['lecturas']>> = [];
    try {
      guardadas = await this.repo.lecturas(companyId, rutas);
    } catch (error) {
      this.logger.warn(`lecturas guardadas: ${mensajeDe(error)}`);
    }
    for (const g of guardadas) {
      // Un voucher leído antes de la 245 pudo guardar el total con la
      // propina como monto: se vuelve a leer (Felipe, 11-12-2026).
      if (g.medio === 'Tarjeta' && (g.propina ?? null) === null) continue;
      leidos.set(g.ruta, {
        es_comprobante: g.es_comprobante,
        monto: g.monto === null ? null : pesos(g.monto),
        fecha: g.fecha ? diaDe(g.fecha) : null,
      });
    }
    const faltan = rutas
      .filter((r) => !leidos.has(r))
      .slice(0, TOPE_DE_LECTURAS);
    // De a cuatro: el tope de 12 no espera a que terminen todas juntas.
    for (let i = 0; i < faltan.length; i += 4) {
      await Promise.all(
        faltan.slice(i, i + 4).map(async (ruta) => {
          let archivo: Buffer;
          try {
            archivo = await this.repo.descargarComprobante(ruta);
          } catch (error) {
            this.logger.warn(
              `el comprobante ${ruta} no se abre: ${mensajeDe(error)}`,
            );
            leidos.set(ruta, {
              es_comprobante: false,
              monto: null,
              fecha: null,
              noSeAbre: true,
            });
            return;
          }
          try {
            const r = await this.lector.leer(
              archivo,
              ruta.split('/').pop() ?? ruta,
              null,
              companyId,
              quotationId,
            );
            const { medio, ...leido } = lecturaParaGuardar(r);
            leidos.set(ruta, leido);
            await this.repo
              .guardarLectura({
                company_id: companyId,
                quotation_id: quotationId,
                ruta,
                ...leido,
                medio,
                // En un voucher la propina nunca queda vacía (0 si no se
                // leyó): vacía marca una lectura de antes de la 245.
                propina: r.propuesta?.voucher
                  ? (r.propuesta.voucher.propina ?? 0)
                  : null,
                total: r.propuesta?.voucher?.total ?? null,
                tarjeta: r.propuesta?.voucher?.tarjeta ?? null,
              })
              .catch((e: unknown) =>
                this.logger.warn(`guardar lectura: ${mensajeDe(e)}`),
              );
          } catch (error) {
            this.logger.warn(
              `leer el comprobante ${ruta}: ${mensajeDe(error)}`,
            );
          }
        }),
      );
    }
    return leidos;
  }

  // ───────────────────────── aplicar ─────────────────────────

  /**
   * «Sí, ordenar». El orden de los pasos (doc 14 §Ordenar pagos):
   *  1. la foto (cuotas y piezas tal como estaban); si falla, no se ordena;
   *  2. las cuotas nuevas (si hay más pagos que filas), ya con su número;
   *  3. cada pago a su cuota, en UNA pieza: su primera pieza crece al total
   *     del pago y se mueve; después se borran las demás (si ese borrado
   *     falla, la primera vuelve a como estaba). Desde aquí ninguna pieza
   *     cuelga de una fila que se vaya a borrar (la llave no tiene cascada);
   *  4. cada fila que se reutiliza, en su misma fila: monto, fecha,
   *     comentario, nota, estado y número;
   *  5. se borran las filas que sobran (ya sin piezas) y se renumera 1..n;
   *  6. `rellenarCuotas`, que con el plan ordenado no mueve nada.
   * Cada paso revisa su resultado y corta con error. Si se corta, la foto
   * del paso 1 tiene todo para reponerlo, y la varita no vuelve a ordenar un
   * plan que no cuadra (el portero de `planOrdenado`).
   */
  /** «Sí, ordenar», con el candado del evento (migración 243): un envío a
   *  la vez; el segundo recibe 409 y su huella ya no calza. */
  aplicar(
    quotationId: string,
    huella: string,
    user: User,
    decision?: DecisionDelSobrante | null,
  ) {
    return this.paymentsService.conCandado(
      quotationId,
      user.company_id,
      'ordenar',
      () => this.aplicarSinCandado(quotationId, huella, user, decision),
    );
  }

  private async aplicarSinCandado(
    quotationId: string,
    huella: string,
    user: User,
    decision?: DecisionDelSobrante | null,
  ) {
    const companyId = user.company_id;
    const q = await this.eventoVivo(quotationId, companyId);
    const { cuotas, piezas } = await this.leerPlan(quotationId, companyId);
    if (huellaDelPlan(cuotas, piezas, q.total_amount) !== huella) {
      throw new ConflictException(
        'El plan de pagos cambió mientras lo revisabas: vuelve a apretar la varita.',
      );
    }
    const r = await this.ordenPorComprobante(
      cuotas,
      piezas,
      q.total_amount,
      companyId,
      quotationId,
    );
    if (!r.ok) {
      throw new BadRequestException([r.motivo, ...r.pendientes].join(' '));
    }
    const { plan, sobra } = r;
    const porDecidir = sobra?.porDecidir ?? 0;
    if (porDecidir > 0) {
      if (!decision) {
        throw new BadRequestException(
          `Sobran ${clp(porDecidir)}: elige si se devuelven al cliente o si se cobró un adicional.`,
        );
      }
      if (pesos(decision.monto) !== porDecidir) {
        throw new ConflictException(
          'Lo que sobra cambió mientras lo revisabas: vuelve a apretar la varita.',
        );
      }
    }
    if (plan.yaOrdenado) {
      return { ordenado: false, yaOrdenado: true, cuotas: cuotas.length };
    }

    // 1. La foto.
    let fotoId: number;
    try {
      fotoId = await this.repo.guardarFoto({
        company_id: companyId,
        quotation_id: quotationId,
        cuotas,
        pagos: piezas,
        ordenado_por: user.id ?? null,
        ordenado_por_nombre: user.full_name || user.email || null,
      });
    } catch (error) {
      this.logger.error(
        { err: error, quotationId },
        'No se pudo guardar la foto del plan: no se ordena',
      );
      throw new BadRequestException(
        'No pude guardar la foto del plan de pagos, así que no ordené nada. Intenta de nuevo en un rato.',
      );
    }

    // 2. Las cuotas nuevas.
    const ids = plan.cuotas.map((c) => c.id);
    for (const [i, c] of plan.cuotas.entries()) {
      if (c.id) continue;
      ids[i] = await this.repo.crearCuota({
        quotation_id: quotationId,
        payment_number: c.payment_number,
        amount: c.amount,
        due_date: c.due_date,
        status: c.status,
        payment_type: c.payment_type,
        notes: c.notes,
      });
    }

    // 3. Cada pago a su cuota, en una pieza (un pago que ya no cabe va a
    //    la cuota del último que cupo: caso 353).
    for (const p of plan.pagos) {
      const destino =
        ids[
          plan.cuotas.findIndex(
            (c) => c.tipo === 'pago' && c.grupo === plan.cuotaDelPago[p.grupo],
          )
        ]!;
      const primera = piezas.find((x) => x.id === p.pieza)!;
      const yaEsta =
        primera.payment_id === destino &&
        pesos(primera.amount) === p.monto &&
        p.sobran.length === 0;
      if (yaEsta) continue;
      const { error } = await this.paymentsRepository.moverPieza(p.pieza, {
        payment_id: destino,
        amount: p.monto,
      });
      if (error) throw error;
      if (p.sobran.length === 0) continue;
      const { error: e2 } =
        await this.paymentsRepository.removeTransactionsByIds(p.sobran);
      if (e2) {
        // La primera vuelve a como estaba: lo pagado no se cuenta dos veces.
        await this.paymentsRepository.moverPieza(p.pieza, {
          payment_id: primera.payment_id!,
          amount: pesos(primera.amount),
        });
        throw e2;
      }
    }

    // 4. Las filas que se reutilizan, en su misma fila.
    for (const [i, c] of plan.cuotas.entries()) {
      const antes = cuotas.find((x) => x.id === c.id);
      if (!antes) continue;
      const cambio =
        c.tipo === 'por_fuera'
          ? { payment_number: c.payment_number }
          : {
              payment_number: c.payment_number,
              amount: c.amount,
              due_date: c.due_date as unknown as Date,
              payment_type: c.payment_type,
              notes: c.notes ?? (null as unknown as string),
              status: c.status,
              ...(c.tipo === 'saldo'
                ? { paid_date: null as unknown as Date }
                : {}),
            };
      const igual =
        antes.payment_number === c.payment_number &&
        (c.tipo === 'por_fuera' ||
          (pesos(antes.amount) === c.amount &&
            diaDe(antes.due_date) === c.due_date &&
            (antes.payment_type ?? '') === c.payment_type &&
            (antes.notes ?? null) === c.notes &&
            antes.status === c.status &&
            (c.tipo !== 'saldo' || antes.paid_date === null)));
      if (igual) continue;
      const { error } = await this.paymentsRepository.updatePayment(
        ids[i]!,
        cambio,
      );
      if (error) throw error;
    }

    // 5. Las filas que sobran (ya sin piezas) y el número 1..n.
    for (const id of plan.borrar) {
      const { error } = await this.paymentsRepository.removePayment(id);
      if (error) throw error;
    }

    // 6. Volver a llenar: con el plan ordenado no tiene nada que partir.
    const llenado = await this.paymentsService.rellenarCuotas(
      quotationId,
      companyId,
    );
    const partio =
      llenado.insertar.length > 0 ||
      llenado.borrar.length > 0 ||
      llenado.actualizar.length > 0;
    if (partio) {
      this.logger.error(
        { quotationId, llenado },
        'La varita dejó un plan que el llenado volvió a partir',
      );
    }

    // 7. Lo que sobra (caso 353): el reembolso, pendiente o ya devuelto,
    //    o el adicional cobrado, anotado en la foto de este orden. Si falla,
    //    lo ordenado queda y la varita lo vuelve a proponer.
    let sobrante: string | null = null;
    if (porDecidir > 0 && decision) {
      sobrante = await this.loQueSobra.decidir(
        decision,
        porDecidir,
        { fotoId: fotoId },
        companyId,
        quotationId,
      );
    }

    await this.anotar(
      user,
      quotationId,
      plan.pagos.length,
      plan.cuotas.length,
      // El rastro de cada registro corregido (mejora 3 de la revisión del
      // 11-12-2026): el monto de antes y el de después.
      r.ajustes.map((a) => ({
        numero: plan.pagos.find((p) => p.grupo === a.grupo)?.numero,
        cargado: a.cargado,
        comprobante: a.comprobante,
      })),
      sobrante,
    );
    return {
      ordenado: true,
      yaOrdenado: false,
      cuotas: plan.cuotas.length,
    };
  }

  /** La nota en el Seguimiento, firmada por quien apretó «Sí, ordenar».
   *  Si falla, lo ordenado queda igual. */
  private async anotar(
    user: User,
    quotationId: string,
    pagos: number,
    cuotas: number,
    ajustes: {
      numero?: number;
      cargado: number;
      comprobante: number;
    }[] = [],
    sobrante: string | null = null,
  ) {
    if (!this.bitacora) return;
    const corregidos =
      ajustes.length === 0
        ? ''
        : ` Corregido al comprobante: ${ajustes
            .map(
              (a) =>
                `${a.numero ? `pago ${a.numero}` : 'un pago'} de ${clp(a.cargado)} a ${clp(a.comprobante)}`,
            )
            .join('; ')}.`;
    const sobra = sobrante ? ` Sobraba plata: ${sobrante}.` : '';
    try {
      await this.bitacora.create(user, {
        quotation_id: quotationId,
        note: `Se ordenaron los pagos con la varita: ${pagos === 1 ? 'un pago' : `${pagos} pagos`}, ${cuotas === 1 ? 'una cuota' : `${cuotas} cuotas`}. El total no cambió y el plan anterior quedó guardado.${corregidos}${sobra}`,
      });
    } catch (error) {
      this.logger.warn(`anotar la varita: ${mensajeDe(error)}`);
    }
  }

  // ───────────────────────── plan acordado ─────────────────────────

  /** El plan acordado: la foto más antigua (null si nunca se ordenó). */
  async planAcordado(quotationId: string, companyId: number) {
    if (!(await this.repo.cotizacionDeLaEmpresa(quotationId, companyId))) {
      throw new NotFoundException('Cotización no encontrada');
    }
    const foto = await this.repo.planAcordado(companyId, quotationId);
    if (!foto) return { plan: null };
    return {
      plan: {
        guardado_en: foto.creado_en,
        guardado_por: foto.ordenado_por_nombre,
        cuotas: [...(foto.cuotas || [])]
          .sort((a, b) => a.payment_number - b.payment_number)
          .map((c) => ({
            payment_number: c.payment_number,
            payment_type: c.payment_type ?? '',
            due_date: diaDe(c.due_date),
            amount: pesos(c.amount),
            notes: c.notes ?? null,
          })),
      },
    };
  }
}
