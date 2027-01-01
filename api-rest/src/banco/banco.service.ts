import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import type { User } from 'src/users/entities/user.entity';
import { aprender, cruzarSolos } from './automatico';
import { BancoRepository } from './banco.repository';
import type { CruzarDto } from './dto';
import { proponer } from './propuesta';

type Carga = { origen?: unknown; cuentas?: unknown; movimientos?: unknown };

@Injectable()
export class BancoService {
  constructor(
    private readonly repo: BancoRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(BancoService.name);
  }

  /** Los saldos y lo que falta cruzar, con su propuesta. */
  async porRevisar(companyId: number) {
    const [cuentas, pendientes, porPagar] = await Promise.all([
      this.repo.cuentas(companyId),
      this.repo.pendientes(companyId),
      this.repo.porPagar(companyId),
    ]);
    return {
      cuentas,
      pendientes: pendientes.map((m) => ({
        ...m,
        propuesta: proponer(m, porPagar),
      })),
    };
  }

  porPagar(companyId: number) {
    return this.repo.porPagar(companyId);
  }

  cruzados(companyId: number, mes: string) {
    return this.repo.cruzados(companyId, mes);
  }

  async cruzar(user: User, dto: CruzarDto) {
    const grupo = await this.repo.cruzar(user.company_id, {
      movimiento: dto.movimiento,
      facturas: dto.facturas ?? [],
      clase: dto.clase,
      detalle: dto.detalle?.trim() ?? '',
      usuario: user.full_name || user.email,
    });
    return { grupo };
  }

  async deshacer(user: User, grupo: string) {
    const hecho = await this.repo.deshacer(
      user.company_id,
      grupo,
      user.full_name || user.email,
    );
    if (!hecho) throw new NotFoundException('Ese cruce ya estaba deshecho.');
    return { ok: true as const };
  }

  async esperar(companyId: number, movimiento: number, enEspera: boolean) {
    if (!(await this.repo.esperar(companyId, movimiento, enEspera)))
      throw new NotFoundException('Ese movimiento no existe.');
    return { ok: true as const };
  }

  async cargar(companyId: number, archivo?: { buffer: Buffer }) {
    if (!archivo) throw new BadRequestException('Falta el archivo.');
    let datos: Carga | null;
    try {
      datos = JSON.parse(archivo.buffer.toString('utf8')) as Carga | null;
    } catch {
      throw new BadRequestException('El archivo no se puede leer.');
    }
    if (!Array.isArray(datos?.cuentas) || !Array.isArray(datos?.movimientos))
      throw new BadRequestException(
        'El archivo no trae los bancos y sus movimientos.',
      );
    const origen = datos.origen === 'cartola' ? 'cartola' : 'clay';
    const cargado = await this.repo.cargar(companyId, origen, datos);
    return { ...cargado, solos: await this.cruzarSolos(companyId) };
  }

  /**
   * Lo que no deja duda se cruza al llegar (doc 29 §8.7). Si falla, lo cargado
   * ya quedó: todo sigue en «Por revisar».
   */
  private async cruzarSolos(companyId: number): Promise<number> {
    try {
      const [pendientes, porPagar, propio] = await Promise.all([
        this.repo.pendientes(companyId),
        this.repo.porPagar(companyId),
        this.repo.loPropio(companyId),
      ]);
      const cruces = cruzarSolos(pendientes, porPagar, {
        rut: propio.rut,
        nombre: propio.nombre,
        vistos: aprender(propio.historia),
        deshechos: new Set(propio.deshechos),
      });
      if (!cruces.length) return 0;
      return await this.repo.cruzarSolos(companyId, cruces);
    } catch (error) {
      this.logger.error({ error, companyId }, 'Banco: no se pudo cruzar solo');
      return 0;
    }
  }
}
