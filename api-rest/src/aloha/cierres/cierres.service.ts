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
    const propuesta = propuestaDeCabanas(cot.event_date, cot.casillas);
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
      tipos,
      sugerencia: propuesta ? sugerirCabanas(propuesta.personas, tipos) : {},
      cierres,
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
    const activos = (
      await this.repo.deLaCotizacion(companyId, quotationId)
    ).filter((c) => c.estado === 'cerrada');
    if (activos.length > 0)
      throw new ConflictException(
        `Esta cotización ya tiene ${activos.length} cabañas cerradas en Aloha: deshazlas antes de cerrar otras.`,
      );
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
          const reserva = await this.cliente.cerrarCabana({
            unitId: t.unit_id,
            llegada: dto.llegada,
            salida: dto.salida,
            adultos: t.capacidad,
            nombre: cot.cliente ?? 'Grupo',
            detalle: `Eventia C-${cot.quotation_number}`,
            llaveUnica: `eventia-${quotationId}-${t.unit_id}-${dto.llegada}-${dto.salida}-${k}`,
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
    const activos = (
      await this.repo.deLaCotizacion(companyId, quotationId)
    ).filter((c) => c.estado === 'cerrada');
    let canceladas = 0;
    for (const c of activos) {
      try {
        await this.cliente.cancelarReserva(c.aloha_reserva_id);
        await this.repo.cancelado(companyId, c.id);
        canceladas++;
      } catch (e) {
        this.logger.warn(
          `no se pudo cancelar ${c.codigo ?? c.aloha_reserva_id}: ${(e as Error).message}`,
        );
      }
    }
    return {
      canceladas,
      aviso:
        canceladas < activos.length
          ? `Se liberaron ${canceladas} de ${activos.length}: Aloha no respondió en las demás.`
          : null,
      cierres: await this.repo.deLaCotizacion(companyId, quotationId),
    };
  }
}
