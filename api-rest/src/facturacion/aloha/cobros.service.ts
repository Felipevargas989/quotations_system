import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { AlohaClient } from 'src/aloha/aloha.client';
import { CANALES, nombreDelCanal, type QuienCobra } from 'src/aloha/canales';
import { ConectorDeAlohaService } from 'src/aloha/conector/conector.service';
import {
  cambioEnAloha,
  ReservasDeAlohaRepository,
  type ReservaDeAloha,
} from 'src/aloha/reservas.repository';
import { PermisosService } from 'src/auth/permisos.service';
import type { User } from 'src/users/entities/user.entity';
import { hoyEnChile } from '../../oportunidades/analisis/comun';
import { BoletasRepository } from '../boletas/boletas.repository';
import { CajaRepository } from '../caja/caja.repository';
import { volverARevisar } from '../caja/volver-a-revisar';
import { BoleteadoDeAlohaRepository } from './boleteado.repository';
import {
  COBRO_DESDE,
  DIAS_PROXIMOS,
  esProxima,
  filaDeCobro,
  filasDeCobro,
  leTocaCobro,
  proximosCheckIn,
  type FilaDeCobro,
  type PagoRegistrado,
} from './cobro';
import type { RegistrarPagoDto } from './cobros.dto';
import { CobrosRepository } from './cobros.repository';
import { conceptosDelPago, sumaAparte } from './conceptos';
import { EntradaAutomaticaService } from './entrada-automatica.service';
import {
  cabanaCorta,
  desdeDePorBoletear,
  documentoDeLaReserva,
  enOtraMoneda,
  problemaDelMonto,
} from './por-boletear';

const nombreDe = (u: User) => (u.full_name ?? '').trim().slice(0, 60) || null;
/** Cada cuánto se le preguntan a Aloha las llegadas, y cuántos días atrás. */
const ESPERA = 60_000;
const DIAS_ATRAS = 14;
/** El tope de una lectura de Aloha (`per_page` de `AlohaClient.llegadas`). */
const TOPE_DE_LLEGADAS = 200;
/** El día que cae `dias` después de «2026-12-16». */
const masDias = (dia: string, dias: number) =>
  new Date(Date.parse(`${dia}T12:00:00Z`) + dias * 86_400_000)
    .toISOString()
    .slice(0, 10);
const clp = (n: number) => `$${n.toLocaleString('es-CL')}`;

/**
 * EL COBRO DE LAS CABAÑAS (doc 26 §7; Felipe, 16-12-2026). Recepción lo
 * registra con la caja abierta y entra a ese turno. Quitar un pago: mientras
 * su caja siga abierta, quien la usa; cerrada, solo quien revisa los cierres.
 */
@Injectable()
export class CobrosService {
  private readonly leidas = new Map<number, number>();

  constructor(
    private readonly reservas: ReservasDeAlohaRepository,
    private readonly cobros: CobrosRepository,
    private readonly caja: CajaRepository,
    private readonly conector: ConectorDeAlohaService,
    private readonly permisos: PermisosService,
    private readonly logger: PinoLogger,
    private readonly aloha: AlohaClient,
    // Doc 26 §7.2: cómo va el documento de cada cabaña.
    @Optional() private readonly boleteado?: BoleteadoDeAlohaRepository,
    // Doc 26 §7.3: los precios de los extras.
    @Optional() private readonly boletas?: BoletasRepository,
    // Doc 26 §7.5: los pagos que entran solos desde Aloha.
    @Optional() private readonly entrada?: EntradaAutomaticaService,
  ) {
    this.logger.setContext(CobrosService.name);
  }

  /**
   * Trae de Aloha las que llegan (desde hace dos semanas hasta las próximas
   * dos, en una sola lectura), pagadas o no: los avisos solo cuentan los
   * pagos y el check-in, así que la que llega debiendo todo no se conocía.
   * Nunca lanza: sin Aloha, la lista sale con lo que ya se sabe.
   */
  private async traerLlegadas(companyId: number, hoy: string): Promise<void> {
    if (!this.aloha.conectado || hoy < COBRO_DESDE) return;
    if ((this.leidas.get(companyId) ?? 0) > Date.now() - ESPERA) return;
    this.leidas.set(companyId, Date.now());
    const atras = hoyEnChile(new Date(Date.now() - DIAS_ATRAS * 86_400_000));
    const desde = atras > COBRO_DESDE ? atras : COBRO_DESDE;
    const hasta = masDias(hoy, DIAS_PROXIMOS);
    try {
      const [llegan, guardadas] = await Promise.all([
        this.aloha.llegadas(desde, hasta),
        this.reservas.candidatas(companyId, desde),
      ]);
      if (llegan.length >= TOPE_DE_LLEGADAS)
        this.logger.warn(
          `Aloha trajo ${llegan.length} llegadas: puede haber más sin leer`,
        );
      const antes = new Map(guardadas.map((r) => [r.reserva_id, r]));
      const estan = new Set(llegan.map((r) => r.id));
      // Estaba en esos días y Aloha ya no la trae: le cambiaron la fecha.
      const movidas = guardadas.filter(
        (r) =>
          (r.llegada ?? '') >= desde &&
          (leTocaCobro(r, hoy) || esProxima(r, hoy, hasta)) &&
          !estan.has(r.reserva_id),
      );
      const releidas = await Promise.allSettled(
        movidas.map((r) => this.aloha.reserva(r.reserva_id)),
      );
      const todas = [
        ...llegan,
        ...releidas.flatMap((x) => (x.status === 'fulfilled' ? [x.value] : [])),
      ];
      await Promise.all(
        todas
          .filter((r) => cambioEnAloha(r, antes.get(r.id)))
          .map((r) => this.reservas.guardar(companyId, r)),
      );
    } catch (e) {
      this.logger.warn(
        `no se pudieron leer las llegadas de Aloha: ${(e as Error)?.message ?? 'error'}`,
      );
    }
  }

  async lista(user: User) {
    const companyId = user.company_id;
    if (!this.conector.usaAloha(companyId))
      return {
        usa_aloha: false,
        caja_abierta: false,
        hoy: hoyEnChile(),
        automatica: false,
        sin_leer: 0,
        canales: [],
        reservas: [],
        proximas: [],
      };
    const hoy = hoyEnChile();
    const hasta = masDias(hoy, DIAS_PROXIMOS);
    await this.traerLlegadas(companyId, hoy);
    // Lo que falte por entrar de Aloha, antes de decir qué falta cobrar.
    const sinLeer = (await this.entrada?.ponerAlDia(companyId)) ?? 0;
    const leer = async () =>
      (await this.reservas.candidatas(companyId, desdeDePorBoletear())).filter(
        (r) => leTocaCobro(r, hoy) || esProxima(r, hoy, hasta),
      );
    let reservas = await leer();
    // Las que aún no dicen de dónde vienen se le preguntan a Aloha.
    const sinCanal = reservas.filter(
      (r) => !r.canal_fuente || r.canal_fuente === 'correo',
    );
    if (sinCanal.length) {
      await this.conector.completar(companyId, sinCanal, {
        enLaCaja: await this.entrada?.enLaCaja(companyId, sinCanal),
      });
      reservas = await leer();
    }
    const [pagos, reglas, turno] = await Promise.all([
      this.cobros.pagos(
        companyId,
        reservas.map((r) => r.reserva_id),
      ),
      this.cobros.reglas(companyId),
      this.caja.turnoAbierto(companyId),
    ]);
    return {
      usa_aloha: true,
      caja_abierta: !!turno,
      // §7.5: si los pagos entran solos, y cuántos avisó Aloha hoy que
      // todavía no se pudieron leer.
      automatica: this.entrada?.activa(companyId) ?? false,
      sin_leer: sinLeer,
      hoy,
      canales: this.losCanales(reglas, reservas),
      reservas: await this.conSuDocumento(
        companyId,
        filasDeCobro(reservas, pagos, reglas, hoy, turno?.id ?? null),
        reservas,
        pagos,
        hoy,
      ),
      proximas: proximosCheckIn(reservas, pagos, reglas, hoy, hasta),
    };
  }

  /** Doc 26 §7.2: cada fila con su correo y cómo va su boleta o factura. */
  private async conSuDocumento(
    companyId: number,
    filas: FilaDeCobro[],
    reservas: ReservaDeAloha[],
    pagos: PagoRegistrado[],
    hoy: string,
  ) {
    const boleteado = await this.boleteado?.deLasReservas(
      companyId,
      filas.map((f) => f.reserva_id),
    );
    const de = new Map(reservas.map((r) => [r.reserva_id, r]));
    return filas.map((f) => {
      const r = de.get(f.reserva_id);
      return {
        ...f,
        correo: r?.correo ?? null,
        documento:
          r && boleteado
            ? documentoDeLaReserva(r, pagos, boleteado.get(f.reserva_id), hoy)
            : null,
      };
    });
  }

  /** Los canales conocidos y los nuevos que traiga una reserva. */
  private losCanales(
    reglas: ReadonlyMap<string, QuienCobra>,
    reservas: ReservaDeAloha[],
  ) {
    const todos = new Set([
      ...Object.keys(CANALES),
      ...reglas.keys(),
      ...reservas.map((r) => r.canal).filter((c): c is string => !!c),
    ]);
    return [...todos].map((canal) => ({
      canal,
      nombre: nombreDelCanal(canal),
      quien: reglas.get(canal) ?? null,
    }));
  }

  private async una(companyId: number, reservaId: string) {
    const r = await this.reservas.una(companyId, reservaId);
    if (!r)
      throw new NotFoundException('Esa reserva de Aloha no está en Eventia');
    return r;
  }

  private async fila(companyId: number, reservaId: string) {
    const [r, pagos, reglas] = await Promise.all([
      this.una(companyId, reservaId),
      this.cobros.pagos(companyId, [reservaId]),
      this.cobros.reglas(companyId),
    ]);
    return filaDeCobro(r, pagos, reglas);
  }

  async registrar(user: User, reservaId: string, dto: RegistrarPagoDto) {
    const companyId = user.company_id;
    const reserva = await this.una(companyId, reservaId);
    const antes = await this.fila(companyId, reservaId);
    const regla = (await this.cobros.reglas(companyId)).get(dto.canal);
    const delCanal = regla === 'canal';
    const conceptos = conceptosDelPago(
      dto.conceptos,
      dto.conceptos?.some((c) => c.tarifario_id != null)
        ? ((await this.boletas?.tarifario(companyId)) ?? [])
        : [],
      dto.monto,
      delCanal,
    );
    // §7.3: lo comprado aquí no paga la reserva ni mira su saldo.
    const deLaReserva = dto.monto - sumaAparte(conceptos);
    const pagaLaReserva = deLaReserva > 0;
    if (pagaLaReserva && delCanal && !dto.extra)
      throw new ConflictException(
        `${nombreDelCanal(dto.canal)} ya cobró el alojamiento: aquí solo se cobran los extras.`,
      );
    if (
      pagaLaReserva &&
      (antes.estado === 'pagada' || antes.estado === 'ya_pagada')
    )
      throw new ConflictException('Esta cabaña ya figura pagada.');
    const otra = enOtraMoneda(reserva);
    if (pagaLaReserva && otra) {
      // Que no pongan los dólares en la casilla de los pesos.
      const problema = problemaDelMonto(
        {
          moneda: reserva.moneda,
          pagado_en_moneda: reserva.total - (reserva.pagado_antes ?? 0),
        },
        deLaReserva,
        // Un extra es una parte chica: no se compara con el total.
        delCanal ? 1 : 0,
      );
      if (problema) throw new BadRequestException(problema);
    } else if (pagaLaReserva && deLaReserva > (antes.falta ?? 0))
      throw new BadRequestException(
        `Es más de lo que falta (${clp(antes.falta ?? 0)}).`,
      );
    // §7.5: la costumbre de anotarlo en los dos lados. Con otro monto no se
    // sabe; con el mismo, es el mismo pago.
    const yaEntro = pagaLaReserva
      ? antes.pagos.find(
          (p) =>
            p.origen === 'aloha' &&
            p.monto === deLaReserva &&
            hoyEnChile(new Date(p.registrado_en)) === hoyEnChile(),
        )
      : undefined;
    if (yaEntro)
      throw new ConflictException(
        `Ese pago de ${clp(yaEntro.monto)} ya entró solo desde Aloha. Si es otro, anótalo en Aloha y también entra solo.`,
      );
    const turno = await this.caja.turnoAbierto(companyId);
    if (!turno)
      throw new ConflictException(
        'La caja de recepción está cerrada: ábrela en «Caja» para registrar el pago.',
      );
    await this.cobros.registrar({
      company_id: companyId,
      pago_id: `eventia:${dto.llave}`,
      reserva_id: reservaId,
      codigo: reserva.codigo,
      huesped: reserva.huesped,
      cabana: cabanaCorta(reserva),
      monto: dto.monto,
      medio: dto.medio,
      turno_de_caja_id: turno.id,
      registrado_por: user.id ?? null,
      registrado_por_nombre: nombreDe(user),
      conceptos,
    });
    await this.reservas.cambiar(companyId, reservaId, {
      ...this.canalElegido(reserva, dto.canal),
      // Sin lo pagado al canal en Aloha, lo que queda es del canal.
      ...(pagaLaReserva &&
      (otra || dto.sin_saldo || (delCanal && !reserva.pagado_antes))
        ? this.cerrado(user)
        : {}),
    });
    this.logger.info(
      `pago de la cabaña ${reserva.codigo ?? reservaId}: ${dto.monto} (${dto.medio}) al turno ${turno.id}`,
    );
    return this.fila(companyId, reservaId);
  }

  /** «No se cobra aquí»: ya estaba pagada, o la cobró el canal. */
  async sinCobro(user: User, reservaId: string, canal: string) {
    const reserva = await this.una(user.company_id, reservaId);
    await this.reservas.cambiar(user.company_id, reservaId, {
      ...this.canalElegido(reserva, canal),
      ...this.cerrado(user),
    });
    this.logger.info(
      `cabaña ${reserva.codigo ?? reservaId}: sin cobro en recepción (${canal})`,
    );
    return this.fila(user.company_id, reservaId);
  }

  async volverAPendiente(user: User, reservaId: string) {
    await this.una(user.company_id, reservaId);
    await this.reservas.cambiar(user.company_id, reservaId, {
      cobro_cerrado_en: null,
      cobro_cerrado_por: null,
    });
    return this.fila(user.company_id, reservaId);
  }

  async quitar(user: User, pagoId: number) {
    const companyId = user.company_id;
    const pago = await this.cobros.pago(companyId, pagoId);
    if (!pago) throw new NotFoundException('Ese pago ya no está');
    const abierto = await this.caja.turnoAbierto(companyId);
    const deCerrada = pago.turno_de_caja_id !== abierto?.id;
    if (deCerrada) {
      const suyos = await this.permisos.delUsuario(
        companyId,
        user.role,
        user.id,
      );
      if (!suyos.includes('caja_revision'))
        throw new ForbiddenException(
          'Ese pago es de una caja ya cerrada: lo corrige quien revisa los cierres.',
        );
    }
    await this.cobros.quitar(companyId, pagoId, nombreDe(user));
    this.logger.info(`pago de cabaña ${pagoId} quitado`);
    // §7.5: si Aloha tenía ese mismo pago, el suyo toma el lugar.
    await this.entrada?.reacomodar(companyId, pago.reserva_id);
    // Doc 19 §9.89: si ese cierre estaba aprobado, vuelve a revisión.
    const cierre =
      deCerrada && pago.turno_de_caja_id != null
        ? await this.caja.turno(companyId, pago.turno_de_caja_id)
        : null;
    if (cierre) await volverARevisar(this.caja, user, cierre);
    // §7.3: quitar una compra no reabre la reserva que ya estaba pagada.
    if (sumaAparte(pago.conceptos) >= pago.monto)
      return this.fila(companyId, pago.reserva_id);
    return this.volverAPendiente(user, pago.reserva_id);
  }

  /** §7.5: débito o crédito, lo único que Aloha no dice. */
  async marcarTarjeta(user: User, pagoId: number, medio: 'debito' | 'credito') {
    if (!this.entrada) throw new NotFoundException('Ese pago ya no está');
    const reserva = await this.entrada.marcarTarjeta(user, pagoId, medio);
    return this.fila(user.company_id, reserva);
  }

  async quienCobra(user: User, canal: string, quien: QuienCobra | null) {
    await this.cobros.ponerRegla(user.company_id, canal, quien, nombreDe(user));
    return this.losCanales(await this.cobros.reglas(user.company_id), []);
  }

  private canalElegido(r: ReservaDeAloha, canal: string) {
    return r.canal === canal ? {} : { canal, canal_fuente: 'manual' };
  }

  private cerrado(user: User) {
    return {
      cobro_cerrado_en: new Date().toISOString(),
      cobro_cerrado_por: nombreDe(user),
    };
  }
}
