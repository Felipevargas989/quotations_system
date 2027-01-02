import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { olvidarAltoValor } from 'src/cache/memoria';
import { CompaniesRepository } from './companies.repository';
import { condicionesLimpias } from './condiciones-de-la-reserva';
import { UpdateCompanyDto } from './dto/update-company.dto';
import { Company } from './entities/company.entity';

@Injectable()
export class CompaniesService {
  constructor(
    private readonly companiesRepository: CompaniesRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(CompaniesService.name);
  }
  // create(createCompanyDto: CreateCompanyDto) {
  //   return 'This action adds a new company';
  // }
  // findAll() {
  //   return `This action returns all companies`;
  // }
  async findOne(id: Company['id']) {
    this.logger.info(`findOne company with id ${id}`);
    try {
      return await this.companiesRepository.findOne(id);
    } catch (error) {
      this.logger.error(error);
      throw error;
    }
  }

  /** El monto de la estrella rige al instante (doc 22 §16). */
  private async guardar(id: Company['id'], cambio: UpdateCompanyDto) {
    const guardada = await this.companiesRepository.update(id, cambio);
    olvidarAltoValor(Number(id));
    return guardada;
  }

  async update(id: Company['id'], updateCompanyDto: UpdateCompanyDto) {
    this.logger.info(
      `update company with id ${id} and updateCompanyDto ${JSON.stringify(updateCompanyDto)}`,
    );
    try {
      if (updateCompanyDto.condiciones_reserva === undefined) {
        return await this.guardar(id, updateCompanyDto);
      }
      // Las condiciones de la reserva (migración 252). Al escribirlas por
      // primera vez, lo ya aceptado queda marcado: ese cliente aceptó sin
      // ellas y su documento no cambia. Se marca ANTES de guardar el texto.
      const nuevas = condicionesLimpias(updateCompanyDto.condiciones_reserva);
      if (nuevas) {
        const { data: antes, error } =
          await this.companiesRepository.findOne(id);
        if (error) return { data: null, error };
        if (!condicionesLimpias(antes?.condiciones_reserva)) {
          await this.companiesRepository.marcarAceptadasSinCondiciones(id);
        }
      }
      return await this.guardar(id, {
        ...updateCompanyDto,
        condiciones_reserva: nuevas,
      });
    } catch (error) {
      this.logger.error(error);
      throw error;
    }
  }
  // remove(id: number) {
  //   return `This action removes a #${id} company`;
  // }
}
