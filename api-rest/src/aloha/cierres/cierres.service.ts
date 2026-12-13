import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import type { User } from 'src/users/entities/user.entity';
import { AlohaClient } from '../aloha.client';
import type { CerrarCabanasDto } from './cierres.dto';
import {
  CierresDeCabanasRepository,
  type CierreDeCabana,
  type CotizacionParaCerrar,
} from './cierres.repository';
import { contar, faltanEn, tramosDe } from './mover';
import {
  nochesDelEvento,
  propuestaDeCabanas,
  sugerirCabanas,
  tieneAlojamiento,
  type Noches,
  type TipoDeCabana,
} from './propuesta';

const ddmm = (f: string) => `${f.slice(8, 10)}-${f.slice(5, 7)}`;
const entre = (n: Noches) => `del ${ddmm(n.llegada)} al ${ddmm(n.salida)}`;
const codigoDe = (c: Pick<CierreDeCabana, 'codigo' | 'aloha_reserva_id'>) =>
  c.codigo ?? c.aloha_reserva_id;

type CierreCreado = Pick<CierreDeCabana, 'codigo' | 'aloha_reserva_id'>;

/** Lo que se movió al cambiar la fecha del evento. */
export interface CabanasMovidas {
  antes: Noches;
  ahora: Noches;
  cerradas: string[];
  /** Las de la fecha vieja que Aloha no dejó cancelar. */
  sinLiberar: string[];
}

/**
 * CERRAR CABAÑAS EN ALOHA (doc 26 §5.2 y §5.4). Al aceptar una cotización
 * con alojamiento, el modal propone las noches y cuántas cabañas de cada
 * tipo; al confirmar, Eventia crea en Aloha una reserva a $0 por cabaña
 * (tarifa «Eventia · grupos», sin correo de huésped) y la anota. Deshacer
 * las cancela. Solo la empresa conectada a Aloha (`ALOHA_EMPRESA`).
 */
@Injectable()
export class CierresDeCabanasService {
  constructor(
    private readonly repo: CierresDeCabanasRepository,
    private readonly cliente: AlohaClient,
    private readonly config: ConfigService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(CierresDeCabanasService.name);
  }

  private empresaConectada(companyId: number) {
    const empresa = Number(this.config.get<string>('ALOHA_EMPRESA') ?? '');
    return Number.isFinite(empresa) && empresa === companyId;
  }

  private async tipos(llegada: string, salida: string) {
    const [unidades, libres] = await Promise.all([
      this.cliente.unidades(),
      this.cliente.libres(llegada, salida),
    ]);
    return unidades.map<TipoDeCabana>((u) => ({
      unit_id: u.id,
      nombre: u.name.replace(/\s+/g, ' ').trim(),
      capacidad: u.max_adults ?? u.max_occupancy ?? 0,
      libres: Math.max(
        0,
        libres.find((l) => l.unit_id === u.id)?.remaining_capacity ?? 0,
      ),
    }));
  }

  private async cotizacion(companyId: number, quotationId: string) {
    const cot = await this.repo.cotizacion(companyId, quotationId);
    if (!cot) throw new NotFoundException('Esa cotización no está');
    return cot;
  }

  async ver(user: User, quotationId: string) {
    const companyId = user.company_id;
    const cot = await this.cotizacion(companyId, quotationId);
    // Las noches son las del evento. Sin alojamiento se cierra a mano desde
    // la cotización o Post-Venta (al aceptar, la pantalla sigue de largo).
    const propuesta = propuestaDeCabanas(
      cot.event_date,
      cot.event_end_date,
      cot.casillas,
    );
    const cierres = await this.repo.deLaCotizacion(companyId, quotationId);
    const conectado =
      this.empresaConectada(companyId) && this.cliente.puedeCerrar;
    const tipos =
      conectado && propuesta
        ? await this.tipos(propuesta.llegada, propuesta.salida)
        : [];
    return {
      conectado,
      cotizacion: {
        id: cot.id,
        numero: cot.quotation_number,
        cliente: cot.cliente,
      },
      propuesta,
      desdeAlojamiento: tieneAlojamiento(cot.casillas),
      tipos,
      sugerencia: propuesta ? sugerirCabanas(propuesta.personas, tipos) : {},
      cierres,
    };
  }

  /** Para el botón «Cabañas en Aloha»: si la empresa está conectada, si la
   *  cotización trae alojamiento y cuántas tiene cerradas. Solo la base,
   *  sin llamar a Aloha. */
  async resumen(user: User, quotationId: string) {
    const companyId = user.company_id;
    const conectado =
      this.empresaConectada(companyId) && this.cliente.puedeCerrar;
    if (!conectado) return { conectado, conAlojamiento: false, cerradas: 0 };
    const [cot, cierres] = await Promise.all([
      this.cotizacion(companyId, quotationId),
      this.repo.deLaCotizacion(companyId, quotationId),
    ]);
    return {
      conectado,
      conAlojamiento: tieneAlojamiento(cot.casillas),
      cerradas: cierres.filter((c) => c.estado === 'cerrada').length,
    };
  }

  async cerrar(user: User, quotationId: string, dto: CerrarCabanasDto) {
    const companyId = user.company_id;
    if (!this.empresaConectada(companyId) || !this.cliente.puedeCerrar)
      throw new ForbiddenException('Aloha no está conectado a tu empresa');
    const cot = await this.cotizacion(companyId, quotationId);
    const noches = nochesDelEvento(cot.event_date, cot.event_end_date);
    if (!noches)
      throw new BadRequestException('El evento no tiene fecha todavía');
    if (dto.llegada !== noches.llegada || dto.salida !== noches.salida)
      throw new ConflictException(
        `La fecha del evento ahora es ${entre(noches)}. Vuelve a abrir la ventana.`,
      );
    // Con cabañas ya cerradas se pueden sumar otras (Felipe, 01-12-2026:
    // «después me piden sumar cabañas»). La llave única sigue la cuenta de
    // todos los cierres de la cotización, para no repetir la de una
    // reserva ya creada o cancelada.
    let numero = (await this.repo.deLaCotizacion(companyId, quotationId))
      .length;
    const pedidas = dto.cantidades.filter((c) => c.cantidad > 0);
    if (pedidas.length === 0)
      throw new BadRequestException('Elige al menos una cabaña para cerrar');
    // Lo libre de nuevo, justo antes: otro pudo vender entretanto.
    const tipos = await this.tipos(noches.llegada, noches.salida);
    for (const p of pedidas) {
      const t = tipos.find((x) => x.unit_id === p.unit_id);
      if (!t) throw new BadRequestException('Ese tipo de cabaña no está');
      if (p.cantidad > t.libres)
        throw new ConflictException(
          `Quedan ${t.libres} ${t.nombre} libres esas noches, no ${p.cantidad}.`,
        );
    }

    const cerradas: string[] = [];
    try {
      for (const p of pedidas) {
        const t = tipos.find((x) => x.unit_id === p.unit_id)!;
        for (let k = 1; k <= p.cantidad; k++) {
          numero += 1;
          cerradas.push(
            codigoDe(
              await this.crear(companyId, cot, t, noches, numero, user.id),
            ),
          );
        }
      }
    } catch (e) {
      this.logger.warn(
        `C-${cot.quotation_number}: se cortó al cerrar cabañas (${(e as Error).message})`,
      );
      return {
        cerradas,
        aviso: `Se cerraron ${cerradas.length} y Aloha no respondió en la siguiente. Revisa y vuelve a intentar las que faltan.`,
        cierres: await this.repo.deLaCotizacion(companyId, quotationId),
      };
    }
    this.logger.info(
      `C-${cot.quotation_number}: ${cerradas.length} cabañas cerradas en Aloha`,
    );
    return {
      cerradas,
      aviso: null,
      cierres: await this.repo.deLaCotizacion(companyId, quotationId),
    };
  }

  /** Crea en Aloha la reserva que cierra una cabaña y la anota. */
  private async crear(
    companyId: number,
    cot: CotizacionParaCerrar,
    tipo: Pick<TipoDeCabana, 'unit_id' | 'nombre' | 'capacidad'>,
    noches: Noches,
    numero: number,
    creadoPor: string | null,
  ) {
    const reserva = await this.cliente.cerrarCabana({
      unitId: tipo.unit_id,
      ...noches,
      adultos: tipo.capacidad,
      nombre: cot.cliente ?? 'Grupo',
      detalle: `Eventia C-${cot.quotation_number}`,
      llaveUnica: `eventia-${cot.id}-${tipo.unit_id}-${noches.llegada}-${noches.salida}-${numero}`,
    });
    try {
      await this.repo.guardar(companyId, {
        quotation_id: cot.id,
        unit_id: tipo.unit_id,
        tipo: tipo.nombre,
        ...noches,
        aloha_reserva_id: reserva.id,
        codigo: reserva.code ?? null,
        creado_por: creadoPor,
      });
    } catch (e) {
      // Sin anotar, nadie sabría liberarla: se suelta.
      await this.cliente.cancelarReserva(reserva.id).catch(() => undefined);
      throw e;
    }
    return { aloha_reserva_id: reserva.id, codigo: reserva.code ?? null };
  }

  /**
   * MOVER LAS CABAÑAS CON LA FECHA (doc 26 §5.5; Felipe, 13-12-2026: «le
   * cambio la fecha y tiene que liberarse las cabañas ese día y bloquearse
   * en el nuevo día; o si no, avisarme que no se puede porque hay cabaña
   * ocupada»). Lo llama `QuotationsService.update` ANTES de guardar la
   * fecha: si no hay espacio o Aloha no responde, lanza y la fecha no
   * cambia. Sin cabañas cerradas no hace nada.
   */
  async mover(
    companyId: number,
    quotationId: string,
    ahora: Noches,
    creadoPor: string | null,
  ): Promise<CabanasMovidas | null> {
    if (!this.empresaConectada(companyId) || !this.cliente.puedeCerrar)
      return null;
    const todas = await this.repo.deLaCotizacion(companyId, quotationId);
    const activas = todas.filter((c) => c.estado === 'cerrada');
    const viejas = activas.filter(
      (c) => c.llegada !== ahora.llegada || c.salida !== ahora.salida,
    );
    if (viejas.length === 0) return null;
    const cot = await this.cotizacion(companyId, quotationId);

    // Lo libre por tramos: en las noches que se repiten, las cabañas del
    // propio evento cuentan como libres.
    const pedidas = contar(viejas);
    let tipos: TipoDeCabana[] = [];
    const faltan: Record<string, number> = {};
    let cabenSinSoltar = true;
    try {
      for (const tramo of tramosDe(ahora, viejas)) {
        tipos = await this.tipos(tramo.llegada, tramo.salida);
        const f = faltanEn(tramo, pedidas, viejas, tipos);
        for (const [unidad, n] of Object.entries(f.conLasPropias))
          faltan[unidad] = Math.max(faltan[unidad] ?? 0, n);
        if (f.sinLasPropias) cabenSinSoltar = false;
      }
    } catch (e) {
      this.logger.warn(
        `C-${cot.quotation_number}: no se pudo leer Aloha (${(e as Error).message})`,
      );
      throw new ConflictException(
        'No se cambió la fecha: Aloha no responde y no se pudo ver si hay cabañas libres. Intenta de nuevo en un momento.',
      );
    }
    const ocupadas = Object.entries(faltan).filter(([, n]) => n > 0);
    if (ocupadas.length > 0) {
      const detalle = ocupadas
        .map(([unidad, n]) => {
          const nombre = viejas.find((c) => c.unit_id === unidad)?.tipo;
          return `${n} de ${pedidas[unidad]} «${nombre}»`;
        })
        .join(' y ');
      throw new ConflictException(
        `No se puede cambiar la fecha: ${entre(ahora)} hay cabañas ocupadas en Aloha (faltan ${detalle}). Elige otra fecha, o libera las cabañas del evento en «Cabañas en Aloha» y vuelve a cambiarla.`,
      );
    }

    const antes = { llegada: viejas[0].llegada, salida: viejas[0].salida };
    const nuevas: CierreCreado[] = [];
    const soltadas: CierreDeCabana[] = [];
    let numero = todas.length;
    const cerrarUna = async (c: CierreDeCabana, noches: Noches) => {
      numero += 1;
      const capacidad =
        tipos.find((t) => t.unit_id === c.unit_id)?.capacidad ?? 1;
      return this.crear(
        companyId,
        cot,
        { unit_id: c.unit_id, nombre: c.tipo, capacidad },
        noches,
        numero,
        creadoPor,
      );
    };
    try {
      // Si caben sin soltar las suyas, primero se toman las nuevas: así
      // nunca queda el evento sin cabañas.
      if (!cabenSinSoltar)
        for (const c of viejas) {
          await this.cliente.cancelarReserva(c.aloha_reserva_id);
          soltadas.push(c);
          await this.repo.cancelado(companyId, c.id);
        }
      for (const c of viejas) nuevas.push(await cerrarUna(c, ahora));
    } catch (e) {
      this.logger.warn(
        `C-${cot.quotation_number}: no se pudieron mover las cabañas (${(e as Error).message})`,
      );
      const pendientes = await this.volverAtras(
        companyId,
        quotationId,
        nuevas,
        soltadas,
        (c) => cerrarUna(c, { llegada: c.llegada, salida: c.salida }),
      );
      throw new ConflictException(
        'No se cambió la fecha: Aloha no dejó tomar las cabañas en los días nuevos. ' +
          (pendientes
            ? `OJO: ${pendientes} cabañas no quedaron como estaban; revísalas en Aloha.`
            : 'Las cabañas quedaron como estaban.'),
      );
    }
    const sinLiberar: string[] = [];
    if (cabenSinSoltar)
      for (const c of viejas) {
        try {
          await this.cliente.cancelarReserva(c.aloha_reserva_id);
          await this.repo.cancelado(companyId, c.id);
        } catch (e) {
          this.logger.warn(
            `no se pudo cancelar ${codigoDe(c)}: ${(e as Error).message}`,
          );
          sinLiberar.push(codigoDe(c));
        }
      }
    this.logger.info(
      `C-${cot.quotation_number}: ${nuevas.length} cabañas movidas a ${ahora.llegada}`,
    );
    return { antes, ahora, cerradas: nuevas.map(codigoDe), sinLiberar };
  }

  /** Deshace un movimiento a medias: cancela las nuevas y vuelve a cerrar
   *  las que se habían soltado. Devuelve cuántas no pudo dejar igual. */
  private async volverAtras(
    companyId: number,
    quotationId: string,
    nuevas: CierreCreado[],
    soltadas: CierreDeCabana[],
    cerrarDeNuevo: (c: CierreDeCabana) => Promise<unknown>,
  ) {
    let pendientes = 0;
    const filas = nuevas.length
      ? await this.repo.deLaCotizacion(companyId, quotationId).catch(() => [])
      : [];
    for (const n of nuevas) {
      try {
        await this.cliente.cancelarReserva(n.aloha_reserva_id);
        const fila = filas.find(
          (f) => f.aloha_reserva_id === n.aloha_reserva_id,
        );
        if (fila) await this.repo.cancelado(companyId, fila.id);
      } catch {
        pendientes += 1;
      }
    }
    for (const c of soltadas) {
      try {
        await cerrarDeNuevo(c);
      } catch {
        pendientes += 1;
      }
    }
    return pendientes;
  }

  async deshacer(user: User, quotationId: string) {
    const companyId = user.company_id;
    if (!this.empresaConectada(companyId) || !this.cliente.puedeCerrar)
      throw new ForbiddenException('Aloha no está conectado a tu empresa');
    await this.cotizacion(companyId, quotationId);
    const { liberadas, activos } = await this.liberar(companyId, quotationId);
    const canceladas = liberadas.length;
    return {
      canceladas,
      aviso:
        canceladas < activos.length
          ? `Se liberaron ${canceladas} de ${activos.length}: Aloha no respondió en las demás.`
          : null,
      cierres: await this.repo.deLaCotizacion(companyId, quotationId),
    };
  }

  /** Cancela en Aloha las cabañas cerradas de la cotización. Devuelve los
   *  códigos liberados y cuántas había. */
  private async liberar(companyId: number, quotationId: string) {
    const activos = (
      await this.repo.deLaCotizacion(companyId, quotationId)
    ).filter((c) => c.estado === 'cerrada');
    const liberadas: string[] = [];
    for (const c of activos) {
      try {
        await this.cliente.cancelarReserva(c.aloha_reserva_id);
        await this.repo.cancelado(companyId, c.id);
        liberadas.push(c.codigo ?? c.aloha_reserva_id);
      } catch (e) {
        this.logger.warn(
          `no se pudo cancelar ${c.codigo ?? c.aloha_reserva_id}: ${(e as Error).message}`,
        );
      }
    }
    return { liberadas, activos };
  }

  /**
   * LIBERAR SOLAS (doc 26 §5.2; Felipe, 01-12-2026): la cotización deja de
   * estar aceptada (se anula o vuelve atrás). Lo llama
   * `QuotationsService.update` después de guardar; sin empresa conectada o
   * sin cabañas cerradas no hace nada. Nunca lanza: el cambio ya quedó.
   */
  async liberarSolas(companyId: number, quotationId: string) {
    if (!this.empresaConectada(companyId) || !this.cliente.puedeCerrar)
      return null;
    try {
      const { liberadas, activos } = await this.liberar(companyId, quotationId);
      if (activos.length === 0) return null;
      return { liberadas, fallidas: activos.length - liberadas.length };
    } catch (e) {
      this.logger.warn(
        `no se pudieron liberar las cabañas de ${quotationId}: ${(e as Error).message}`,
      );
      return null;
    }
  }
}
