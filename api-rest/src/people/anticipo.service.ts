import { BadRequestException, Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import type { AnticipoDto } from './dto/anticipo.dto';
import type { EventStaffConPersona } from './entities/person.entity';
import { PeopleRepository } from './people.repository';
import { consolidarPorRut } from './people.service';
import { hoyEnChile } from './utils/tipo-vigente';

/**
 * EL ANTICIPO ES UNA NÓMINA DE UNA PERSONA (doc 10 §18, 30-11-2026).
 *
 * Felipe: «Camila entra, dice pagar anticipo, selecciona los días, pone
 * pagar y hace el mismo proceso que hace cuando carga la nómina…
 * Selecciona generar nómina y a mí me parece que hay una nómina generada
 * solo de esa persona. Yo le pongo pagar».
 *
 * Mismo camino que la nómina: la misma revisión (`consolidarPorRut`), el
 * mismo sello con su foto (`sellarConFoto`) y el mismo pago persona a
 * persona. Tres diferencias: no espera a que el evento o el día estén
 * liquidados, sella SOLO la jornada (la propina sigue su reparto y llega
 * a la nómina normal) y la nómina queda marcada `tipo = 'anticipo'`
 * (migración 219), para que el candado congele solo esas jornadas y no
 * el evento entero.
 */
@Injectable()
export class AnticipoService {
  constructor(
    private readonly repo: PeopleRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AnticipoService.name);
  }

  /** Las jornadas elegidas, validadas: todas o ninguna. */
  async jornadasDelAnticipo(
    dto: AnticipoDto,
    companyId: number,
  ): Promise<EventStaffConPersona[]> {
    const ids = [...new Set(dto.staff_ids)];
    const filas = await this.repo.jornadasPorIds(companyId, ids);
    if (filas.length !== ids.length) {
      throw new BadRequestException('Alguna de esas jornadas no existe');
    }
    const hoy = hoyEnChile();
    for (const f of filas) {
      const dia = String(f.day ?? '').slice(0, 10);
      if (f.person_id !== dto.person_id) {
        throw new BadRequestException(
          'Un anticipo es de una sola persona: hay jornadas de otra',
        );
      }
      if (f.payroll_id != null) {
        throw new BadRequestException(
          `La jornada del ${dia} ya está en una nómina`,
        );
      }
      if (!(Number(f.amount ?? 0) > 0)) {
        throw new BadRequestException(
          `La jornada del ${dia} no tiene monto: pónselo antes`,
        );
      }
      // Solo lo ya trabajado, hoy incluido: la misma regla de «se le
      // debe» (doc 10 §17).
      if (!dia || dia > hoy) {
        throw new BadRequestException(
          `El ${dia || 'día sin fecha'} todavía no se trabaja: no se anticipa`,
        );
      }
    }
    return filas;
  }

  /** La revisión antes de subir al banco: lo mismo que la nómina. */
  async previa(dto: AnticipoDto, companyId: number) {
    const jornadas = await this.jornadasDelAnticipo(dto, companyId);
    const personas = consolidarPorRut(jornadas, []);
    return {
      personas,
      total: personas.reduce((t, p) => t + p.total, 0),
      sin_rut: personas.filter((p) => !p.rut).map((p) => p.nombre),
      sin_cuenta: personas
        .filter((p) => !p.account_number)
        .map((p) => p.nombre),
      fichas_repetidas: [] as string[],
    };
  }

  /** «Generar nómina»: la nómina de anticipo, sellada y lista para pagar. */
  async crear(dto: AnticipoDto, companyId: number) {
    const jornadas = await this.jornadasDelAnticipo(dto, companyId);
    const persona = jornadas[0].people;
    const nombre = persona?.name ?? 'Sin nombre';
    // Sin RUT no se sube al banco (la misma regla de la nómina, 16-08).
    if (!(persona?.rut ?? '').trim()) {
      throw new BadRequestException(
        `${nombre} no tiene RUT cargado: sin RUT no se puede subir al banco`,
      );
    }
    const payroll = await this.repo.createPayroll({
      company_id: companyId,
      label: `Anticipo · ${nombre}`,
      tipo: 'anticipo',
    });
    await this.repo.sellarConFoto(jornadas, [], payroll.id, companyId);
    await this.repo.insertPagos([
      {
        company_id: companyId,
        payroll_id: payroll.id,
        person_id: dto.person_id,
      },
    ]);
    this.logger.info(
      `anticipo ${payroll.id}: persona ${dto.person_id}, ${jornadas.length} jornadas`,
    );
    return { ...payroll, personas: 1, jornadas: jornadas.length };
  }
}
