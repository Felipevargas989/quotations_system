import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { User } from 'src/users/entities/user.entity';
import { BancoRepository } from './banco.repository';
import type { CruzarDto } from './dto';
import { proponer } from './propuesta';

type Carga = { origen?: unknown; cuentas?: unknown; movimientos?: unknown };

@Injectable()
export class BancoService {
  constructor(private readonly repo: BancoRepository) {}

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
    return this.repo.cargar(companyId, origen, datos);
  }
}
