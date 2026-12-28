import {
  ConflictException,
  Injectable,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { PinoLogger } from 'nestjs-pino';
import { AlohaClient } from 'src/aloha/aloha.client';
import {
  AlohaService,
  PAGO_ANULADO,
  reservaDelAviso,
} from 'src/aloha/aloha.service';
import { ConectorDeAlohaService } from 'src/aloha/conector/conector.service';
import {
  leerReservas,
  TOPE_POR_LECTURA,
  type EnLaCaja,
  type PagoDelConector,
} from 'src/aloha/conector/mcp';
import { transaccionDelAviso } from 'src/aloha/pagos';
import { ReservasDeAlohaRepository } from 'src/aloha/reservas.repository';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import type { User } from 'src/users/entities/user.entity';
import { CajaRepository } from '../caja/caja.repository';
import {
  anular,
  reacomodar,
  transferenciaEnLaCaja,
  ubicar,
  type CambioDeFila,
  type TurnoParaUbicar,
} from './entrada-automatica';
import { EntradaAutomaticaRepository } from './entrada-automatica.repository';
import { cabanaCorta } from './por-boletear';

const MINUTO = 60_000;
const DIA = 24 * 60 * MINUTO;
/** Los avisos que se vuelven a mirar por si alguno no entró. */
const DIAS = 30;
/** Lo que espera el cierre a que Aloha conteste. */
const ESPERA_DEL_CIERRE = 8_000;

interface Aviso {
  anulado: boolean;
  transaccion: string;
  reserva: string;
  recibido_en: string;
}

/**
 * LOS PAGOS DE CABAÑAS ENTRAN SOLOS DESDE ALOHA (doc 26 §7.5; Felipe,
 * 28-12-2026: *"se trae todo automático menos si es tarjeta"*).
 *
 * El aviso dice que hubo un pago y cuál; el conector dice cuánto y con qué.
 * Cada aviso leído deja su fila en `pagos_de_aloha`. Lo que quedó sin fila
 * (Aloha no contestó) se vuelve a intentar al abrir «Cabañas» o la caja, al
 * cerrarla y cada cinco minutos: nada se pierde ni frena el cobro a mano.
 *
 * APAGADA sin `ALOHA_PAGOS_DESDE` (la fecha y hora desde la que cuenta):
 * todo queda como antes, y lo de antes de esa hora no entra nunca.
 */
@Injectable()
export class EntradaAutomaticaService implements OnModuleInit {
  private readonly desde: string | null;
  private readonly empresa: number | null;
  private readonly enCurso = new Map<number, Promise<number>>();
  private readonly mirada = new Map<number, { en: number; faltan: number }>();

  constructor(
    config: ConfigService,
    private readonly repo: EntradaAutomaticaRepository,
    private readonly caja: CajaRepository,
    private readonly reservas: ReservasDeAlohaRepository,
    private readonly conector: ConectorDeAlohaService,
    private readonly aloha: AlohaClient,
    private readonly avisos: AlohaService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(EntradaAutomaticaService.name);
    const puesta = (config.get<string>('ALOHA_PAGOS_DESDE') ?? '').trim();
    const en = Date.parse(puesta);
    this.desde = Number.isNaN(en) ? null : new Date(en).toISOString();
    if (puesta && !this.desde)
      this.logger.error(
        `ALOHA_PAGOS_DESDE no es una fecha («${puesta.slice(0, 40)}»): los pagos de Aloha no entran solos`,
      );
    this.empresa = Number(config.get<string>('ALOHA_EMPRESA') ?? '') || null;
  }

  onModuleInit() {
    if (!this.desde) return;
    this.avisos.alPagar = (empresa) => this.ponerAlDia(empresa, true);
  }

  activa(companyId: number): boolean {
    return !!this.desde && this.conector.usaAloha(companyId);
  }

  /** Solo corre en producción, como los demás relojes de la casa. */
  @Cron('*/5 * * * *')
  async cadaCincoMinutos(): Promise<void> {
    if (this.desde && this.empresa) await this.ponerAlDia(this.empresa, true);
  }

  /**
   * Entra lo que falte. Nunca lanza: devuelve cuántos pagos siguen sin poder
   * leerse, para decirlo en pantalla. Las pantallas lo piden seguido, así
   * que sin `ahora` mira a lo más una vez por minuto.
   */
  async ponerAlDia(companyId: number, ahora = false): Promise<number> {
    if (!this.activa(companyId)) return 0;
    const ultima = this.mirada.get(companyId);
    if (!ahora && ultima && ultima.en > Date.now() - MINUTO)
      return ultima.faltan;
    // Uno a la vez. El aviso que llega mientras otro corre va después: la
    // lista del que corre se leyó antes que él.
    const antes = this.enCurso.get(companyId);
    if (antes && !ahora) return antes;
    const este = (antes ?? Promise.resolve(0))
      .then(() => this.entrar(companyId, this.desde as string))
      .catch((e: unknown) => {
        this.logger.error(
          `los pagos de Aloha no se pudieron poner al día: ${mensajeDe(e)}`,
        );
        return ultima?.faltan ?? 0;
      })
      .then((faltan) => {
        this.mirada.set(companyId, { en: Date.now(), faltan });
        return faltan;
      })
      .finally(() => {
        if (this.enCurso.get(companyId) === este)
          this.enCurso.delete(companyId);
      });
    this.enCurso.set(companyId, este);
    return este;
  }

  /** Antes de cerrar la caja: lo último de Aloha, sin hacer esperar. */
  async antesDeCerrar(companyId: number): Promise<void> {
    if (!this.activa(companyId)) return;
    let reloj: NodeJS.Timeout | undefined;
    await Promise.race([
      this.ponerAlDia(companyId, true),
      new Promise((listo) => {
        reloj = setTimeout(listo, ESPERA_DEL_CIERRE);
      }),
    ]);
    clearTimeout(reloj);
  }

  private async entrar(companyId: number, desde: string): Promise<number> {
    // Lo que esperaba una caja, por si al abrirla no alcanzó a entrar.
    const abierto = await this.caja.turnoAbierto(companyId);
    if (abierto) await this.adoptar(companyId, abierto.id);
    const atras = new Date(Date.now() - DIAS * DIA).toISOString();
    const avisos = (
      await this.repo.avisos(companyId, desde > atras ? desde : atras)
    ).flatMap((a): Aviso[] => {
      const transaccion = transaccionDelAviso(a.cuerpo);
      const reserva = reservaDelAviso(a.cuerpo);
      return transaccion && reserva
        ? [
            {
              anulado: a.evento === PAGO_ANULADO,
              transaccion,
              reserva,
              recibido_en: a.recibido_en,
            },
          ]
        : [];
    });
    if (!avisos.length) return 0;
    const filas = new Map(
      (
        await this.repo.porPagoId(companyId, [
          ...new Set(avisos.map((a) => a.transaccion)),
        ])
      ).map((p) => [p.pago_id, p]),
    );
    const registrados = new Set(
      avisos.filter((a) => !a.anulado).map((a) => a.transaccion),
    );
    const porHacer = avisos.filter((a) => {
      const fila = filas.get(a.transaccion);
      if (!a.anulado) return !fila;
      // La anulación de un pago de antes de empezar no es de esta cuenta.
      return fila
        ? !fila.revertido_en && !fila.anulacion
        : registrados.has(a.transaccion);
    });
    if (!porHacer.length) return 0;

    const turnos = await this.caja.turnos(companyId);
    const leidos = await this.leer(companyId, [
      ...new Set(porHacer.filter((a) => !a.anulado).map((a) => a.reserva)),
    ]);
    const sinLeer = new Set<string>();
    const anulados = new Set(
      avisos.filter((a) => a.anulado).map((a) => a.transaccion),
    );
    for (const a of porHacer) {
      if (a.anulado) {
        // Se anuló antes de poder leerlo: no hay plata que falte.
        if (sinLeer.delete(a.transaccion)) continue;
        await this.anular(companyId, a, turnos, desde);
        continue;
      }
      const pago = leidos.get(a.reserva)?.find((p) => p.id === a.transaccion);
      // Ya anulado cuando se lee por primera vez: nunca suma en una caja.
      const vigente = !anulados.has(a.transaccion);
      if (pago)
        await this.guardar(
          companyId,
          a,
          vigente ? pago : { ...pago, entra: false },
          turnos,
          desde,
        );
      else sinLeer.add(a.transaccion);
    }
    if (sinLeer.size)
      this.logger.warn(
        `${sinLeer.size} pagos de Aloha sin leer: ${[...sinLeer].join(', ')}`,
      );
    // En pantalla, solo los de hoy: a los más viejos ya se les buscó otra
    // salida (a mano), y se siguen intentando igual.
    const reciente = Date.now() - DIA;
    return porHacer.filter(
      (a) => sinLeer.has(a.transaccion) && Date.parse(a.recibido_en) > reciente,
    ).length;
  }

  /** Los pagos de esas reservas. Lo que Aloha no conteste, no viene. */
  private async leer(
    companyId: number,
    ids: string[],
  ): Promise<Map<string, PagoDelConector[]>> {
    const leidos = new Map<string, PagoDelConector[]>();
    try {
      for (let i = 0; i < ids.length; i += TOPE_POR_LECTURA) {
        const trozo = ids.slice(i, i + TOPE_POR_LECTURA);
        const reservas = await this.conector.conAloha(companyId, (llamar) =>
          leerReservas(llamar, trozo),
        );
        for (const r of reservas ?? []) leidos.set(r.id, r.pagos);
      }
    } catch (e) {
      this.logger.warn(`el conector de Aloha no respondió: ${mensajeDe(e)}`);
    }
    return leidos;
  }

  /** La reserva guardada; si su lectura falló con el aviso, se pide. */
  private async reserva(companyId: number, id: string) {
    const guardada = await this.reservas.una(companyId, id);
    if (guardada || !this.aloha.conectado) return guardada;
    try {
      await this.reservas.guardar(companyId, await this.aloha.reserva(id));
      return await this.reservas.una(companyId, id);
    } catch (e) {
      this.logger.warn(`la reserva de Aloha ${id}: ${mensajeDe(e)}`);
      return null;
    }
  }

  private async guardar(
    companyId: number,
    a: Aviso,
    pago: PagoDelConector,
    turnos: TurnoParaUbicar[],
    desde: string,
  ) {
    const reserva = await this.reserva(companyId, a.reserva);
    const suyos = await this.repo.deLaReserva(companyId, a.reserva);
    const nuevo = {
      pago_id: a.transaccion,
      reserva_id: a.reserva,
      monto: Math.round(pago.monto),
      metodo: pago.metodo.slice(0, 40) || 'desconocido',
      registrado_en: a.recibido_en,
      pagado_el: pago.dia,
    };
    const lugar = ubicar(
      { ...nuevo, moneda: pago.moneda, entra: pago.entra },
      suyos,
      turnos,
      reserva,
      desde,
    );
    const guardado = await this.repo.guardar(companyId, {
      ...nuevo,
      ...lugar,
      codigo: reserva?.codigo ?? null,
      huesped: reserva?.huesped ?? null,
      cabana: reserva ? cabanaCorta(reserva) : null,
    });
    if (!guardado) return;
    this.logger.info(
      `pago de Aloha ${reserva?.codigo ?? a.reserva}: ${nuevo.monto} (${nuevo.metodo}) ${lugar.entrada}${lugar.motivo ? `, ${lugar.motivo}` : ''}, turno ${lugar.turno_de_caja_id ?? 'ninguno'}`,
    );
    // El que se anuló antes y esperaba decisión: era este mismo.
    if (lugar.entrada === 'reemplaza') {
      const primero = suyos.find(
        (x) =>
          !x.revertido_en &&
          x.anulacion === 'pendiente' &&
          x.monto === nuevo.monto &&
          (x.pagado_el ?? '') === (nuevo.pagado_el ?? ''),
      );
      if (primero)
        await this.repo.cambiar(companyId, primero.id, {
          anulacion: 'descartada',
        });
    }
  }

  private async anular(
    companyId: number,
    a: Aviso,
    turnos: TurnoParaUbicar[],
    desde: string,
  ) {
    const suyos = await this.repo.deLaReserva(companyId, a.reserva);
    const pago = suyos.find((p) => p.pago_id === a.transaccion);
    if (!pago) return;
    await this.aplicar(
      companyId,
      anular(
        pago,
        suyos.filter((p) => p.id !== pago.id),
        turnos,
      ),
    );
    this.logger.info(`pago de Aloha ${a.transaccion} anulado en Aloha`);
    await this.reacomodar(companyId, a.reserva, turnos, desde);
  }

  private async aplicar(companyId: number, cambios: CambioDeFila[]) {
    for (const { id, cambio } of cambios) {
      const { revertir, ...resto } = cambio;
      await this.repo.cambiar(companyId, id, {
        ...resto,
        ...(revertir ? { revertido_en: new Date().toISOString() } : {}),
      });
    }
  }

  /** Cuando se quita un pago a mano, el de Aloha que cubría toma su lugar. */
  async reacomodar(
    companyId: number,
    reservaId: string,
    turnos?: TurnoParaUbicar[],
    desde = this.desde,
  ): Promise<void> {
    if (!desde) return;
    const [suyos, reserva, losTurnos] = await Promise.all([
      this.repo.deLaReserva(companyId, reservaId),
      this.reservas.una(companyId, reservaId),
      turnos ?? this.caja.turnos(companyId),
    ]);
    await this.aplicar(companyId, reacomodar(suyos, losTurnos, reserva, desde));
  }

  /** Para leer esas reservas sin contar dos veces la transferencia que ya
   *  suma por la caja. Nada si está apagada. */
  async enLaCaja(
    companyId: number,
    reservas: { reserva_id: string; llegada: string | null }[],
  ): Promise<EnLaCaja | undefined> {
    const desde = this.desde;
    if (!desde || !this.activa(companyId)) return undefined;
    const filas = new Map(
      (
        await this.repo.transferencias(
          companyId,
          reservas.map((r) => r.reserva_id),
        )
      ).map((p) => [p.pago_id, p]),
    );
    const suyas = new Map(reservas.map((r) => [r.reserva_id, r]));
    return (reservaId, pago) => {
      const r = suyas.get(reservaId);
      return (
        !!r && transferenciaEnLaCaja(r, pago, filas.get(pago.id ?? ''), desde)
      );
    };
  }

  /** Lo que entró con la caja cerrada, para decirlo antes de abrir. */
  async esperando(companyId: number) {
    if (!this.activa(companyId)) return null;
    const suma = (ps: { monto: number }[]) =>
      ps.reduce((s, p) => s + p.monto, 0);
    const pagos = (await this.repo.sinCaja(companyId)).filter(
      (p) => p.entrada === 'sin_caja',
    );
    return pagos.length
      ? {
          cuantos: pagos.length,
          efectivo: suma(pagos.filter((p) => p.medio === 'efectivo')),
          tarjetas: suma(
            pagos.filter(
              (p) => p.medio !== 'efectivo' && p.medio !== 'transferencia',
            ),
          ),
          transferencias: suma(
            pagos.filter((p) => p.medio === 'transferencia'),
          ),
        }
      : null;
  }

  /** Al abrir la caja, lo que esperaba entra a ella. No impide abrirla: si
   *  falla, entra en la próxima pasada. */
  async alAbrir(companyId: number, turnoId: number): Promise<void> {
    if (!this.activa(companyId)) return;
    try {
      await this.adoptar(companyId, turnoId);
    } catch (e) {
      this.logger.error(
        `los pagos de Aloha que esperaban la caja ${turnoId}: ${mensajeDe(e)}`,
      );
    }
  }

  private async adoptar(companyId: number, turnoId: number): Promise<void> {
    for (const p of await this.repo.sinCaja(companyId))
      await this.repo.cambiar(companyId, p.id, {
        turno_de_caja_id: turnoId,
        ...(p.entrada === 'sin_caja' ? { entrada: 'en_caja' } : {}),
      });
  }

  /** Débito o crédito, que Aloha no dice. Mientras la caja siga abierta; en
   *  la cerrada lo corrige quien revisa. */
  async marcarTarjeta(
    user: User,
    pagoId: number,
    medio: 'debito' | 'credito',
  ): Promise<string> {
    const companyId = user.company_id;
    const suyo = await this.repo.uno(companyId, pagoId);
    if (!suyo || !['tarjeta', 'debito', 'credito'].includes(suyo.medio ?? ''))
      throw new NotFoundException('Ese pago con tarjeta ya no está');
    if (suyo.turno_de_caja_id != null) {
      const turno = await this.caja.turno(companyId, suyo.turno_de_caja_id);
      if (turno?.cerrada_en)
        throw new ConflictException(
          'Esa caja ya se cerró: lo corrige quien revisa los cierres.',
        );
    }
    await this.repo.cambiar(companyId, pagoId, { medio });
    return suyo.reserva_id;
  }

  /** Al pedir la boleta con débito o crédito, las tarjetas de esa reserva
   *  que faltaban por marcar quedan con el mismo. */
  async marcarLasDeLaReserva(
    companyId: number,
    reservaId: string,
    medio: string,
  ): Promise<void> {
    if (medio !== 'debito' && medio !== 'credito') return;
    if (!this.activa(companyId)) return;
    const [suyos, abierto] = await Promise.all([
      this.repo.deLaReserva(companyId, reservaId),
      this.caja.turnoAbierto(companyId),
    ]);
    for (const p of suyos)
      if (
        p.origen === 'aloha' &&
        !p.revertido_en &&
        p.medio === 'tarjeta' &&
        (p.turno_de_caja_id == null || p.turno_de_caja_id === abierto?.id)
      )
        await this.repo.cambiar(companyId, p.id, { medio });
  }

  /** Los que esperan decisión en esos cierres; vacío si está apagada. */
  async porDecidir(companyId: number, turnoIds: number[]) {
    return this.activa(companyId)
      ? this.repo.porDecidir(companyId, turnoIds)
      : [];
  }

  /**
   * Quien revisa decide: `suma` verdadero, ese pago cuenta en este cierre
   * (el que llegó tarde entra, el anulado se queda); falso, no cuenta.
   * Responde si con eso cambió lo que suma el cierre.
   */
  async decidir(
    user: User,
    turnoId: number,
    pagoId: number,
    suma: boolean,
  ): Promise<boolean> {
    const companyId = user.company_id;
    const pago = (await this.repo.porDecidir(companyId, [turnoId])).find(
      (p) => p.id === pagoId,
    );
    if (!pago) throw new NotFoundException('Ese pago ya se había decidido');
    const nombre = (user.full_name ?? '').trim().slice(0, 60) || null;
    if (pago.anulacion === 'pendiente')
      await this.repo.cambiar(
        companyId,
        pagoId,
        suma
          ? { anulacion: 'descartada' }
          : {
              anulacion: 'aceptada',
              revertido_en: new Date().toISOString(),
              revertido_por_nombre: nombre,
            },
      );
    else
      await this.repo.cambiar(companyId, pagoId, {
        entrada: suma ? 'en_caja' : 'descartado',
        motivo: null,
      });
    this.logger.info(
      `pago de Aloha ${pagoId} del cierre ${turnoId}: ${suma ? 'suma' : 'no suma'}`,
    );
    // El anulado ya sumaba y el que llegó tarde no: ¿cambió la cuenta?
    return pago.anulacion === 'pendiente' ? !suma : suma;
  }
}
