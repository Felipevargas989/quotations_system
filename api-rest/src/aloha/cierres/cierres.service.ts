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
import { CierresDeCabanasRepository } from './cierres.repository';
import {
  propuestaDeCabanas,
  propuestaSinAlojamiento,
  sugerirCabanas,
  type TipoDeCabana,
} from './propuesta';

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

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
    // Sin alojamiento, la noche del evento: se cierra a mano desde la
    // cotización o Post-Venta (al aceptar, la pantalla sigue de largo).
    const deAlojamiento = propuestaDeCabanas(cot.event_date, cot.casillas);
    const propuesta =
      deAlojamiento ?? propuestaSinAlojamiento(cot.event_date, cot.casillas);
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
      desdeAlojamiento: !!deAlojamiento,
      tipos,
      sugerencia: propuesta ? sugerirCabanas(propuesta.personas, tipos) : {},
      cierres,
    };
  }

  /** Para el botón «Cabañas en Aloha»: si la empresa está conectada y
   *  cuántas tiene cerradas. Solo la base, sin llamar a Aloha. */
  async resumen(user: User, quotationId: string) {
    const companyId = user.company_id;
    const conectado =
      this.empresaConectada(companyId) && this.cliente.puedeCerrar;
    if (!conectado) return { conectado, cerradas: 0 };
    const cierres = await this.repo.deLaCotizacion(companyId, quotationId);
    return {
      conectado,
      cerradas: cierres.filter((c) => c.estado === 'cerrada').length,
    };
  }

  /** Lo libre para otras fechas, cuando quien acepta las corrige. */
  async libres(user: User, llegada: string, salida: string) {
    if (!this.empresaConectada(user.company_id) || !this.cliente.puedeCerrar)
      throw new ForbiddenException('Aloha no está conectado a tu empresa');
    this.validarFechas(llegada, salida);
    return this.tipos(llegada, salida);
  }

  private validarFechas(llegada: string, salida: string) {
    if (!FECHA.test(llegada) || !FECHA.test(salida) || llegada >= salida)
      throw new BadRequestException(
        'Las fechas no calzan: la salida tiene que ser después de la llegada',
      );
  }

  async cerrar(user: User, quotationId: string, dto: CerrarCabanasDto) {
    const companyId = user.company_id;
    if (!this.empresaConectada(companyId) || !this.cliente.puedeCerrar)
      throw new ForbiddenException('Aloha no está conectado a tu empresa');
    this.validarFechas(dto.llegada, dto.salida);
    const cot = await this.cotizacion(companyId, quotationId);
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
    const tipos = await this.tipos(dto.llegada, dto.salida);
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
          const reserva = await this.cliente.cerrarCabana({
            unitId: t.unit_id,
            llegada: dto.llegada,
            salida: dto.salida,
            adultos: t.capacidad,
            nombre: cot.cliente ?? 'Grupo',
            detalle: `Eventia C-${cot.quotation_number}`,
            llaveUnica: `eventia-${quotationId}-${t.unit_id}-${dto.llegada}-${dto.salida}-${numero}`,
          });
          await this.repo.guardar(companyId, {
            quotation_id: quotationId,
            unit_id: t.unit_id,
            tipo: t.nombre,
            llegada: dto.llegada,
            salida: dto.salida,
            aloha_reserva_id: reserva.id,
            codigo: reserva.code ?? null,
            creado_por: user.id,
          });
          cerradas.push(reserva.code ?? reserva.id);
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
   * estar aceptada (se anula o vuelve atrás) o cambia su fecha. Lo llama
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
