import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { User } from 'src/users/entities/user.entity';
import { leerArchivo } from './archivo';
import { calcularMeses } from './calculo';
import { ImpuestosRepository } from './impuestos.repository';

@Injectable()
export class ImpuestosService {
  constructor(private readonly repo: ImpuestosRepository) {}

  /** Cada mes calculado, con los documentos de donde sale. */
  async meses(companyId: number) {
    const datos = await this.repo.meses(companyId);
    return calcularMeses(datos).map((m, i) => ({
      ...m,
      pagado: datos[i].pagado,
      registroAl: datos[i].registro_al,
      sueldosConfirmados:
        datos[i].impuesto_unico !== null || datos[i].declarado !== null,
      documentos: {
        ventas: datos[i].ventas,
        compras: datos[i].compras,
        sinAceptar: datos[i].sin_aceptar,
        anticipos: datos[i].anticipos,
        honorarios: datos[i].honorarios,
      },
    }));
  }

  async cargar(companyId: number, archivo?: { buffer: Buffer }) {
    if (!archivo) throw new BadRequestException('Falta el archivo.');
    const meses = leerArchivo(archivo.buffer.toString('utf8'));
    await this.repo.guardar(companyId, meses);
    return { meses: meses.length };
  }

  async impuestoUnico(user: User, mes: string, monto: number) {
    const hecho = await this.repo.impuestoUnico(
      user.company_id,
      mes,
      monto,
      user.full_name || user.email,
    );
    if (!hecho) throw new NotFoundException('Ese mes todavía no está cargado.');
    return { ok: true as const };
  }
}
