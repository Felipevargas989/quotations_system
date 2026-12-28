import { BadRequestException, Injectable } from '@nestjs/common';
import {
  ContabilidadRepository,
  type TipoDeDetalle,
} from './contabilidad.repository';
import { armarPanel, type Panel } from './panel';

/** El archivo que arma la lectura de Clay: el plan, los asientos, los
 *  movimientos del banco sin asiento y lo que viene. */
type ArchivoDeLibros = { cuentas?: unknown; asientos?: unknown };

@Injectable()
export class ContabilidadService {
  constructor(private readonly repo: ContabilidadRepository) {}

  async panel(companyId: number): Promise<Panel> {
    return armarPanel(await this.repo.panel(companyId));
  }

  detalle(companyId: number, tipo: TipoDeDetalle, clave: string) {
    return this.repo.detalle(companyId, tipo, clave);
  }

  /** Reemplaza los libros que vienen de Clay. Lo escrito en Eventia no se
   *  toca: es otro origen. */
  async cargarDeClay(companyId: number, archivo?: { buffer: Buffer }) {
    if (!archivo) throw new BadRequestException('Falta el archivo.');
    let datos: ArchivoDeLibros;
    try {
      datos = JSON.parse(archivo.buffer.toString('utf8')) as ArchivoDeLibros;
    } catch {
      throw new BadRequestException('El archivo no se puede leer.');
    }
    if (!Array.isArray(datos?.cuentas) || !Array.isArray(datos?.asientos)) {
      throw new BadRequestException(
        'El archivo no trae el plan de cuentas y los asientos.',
      );
    }
    if (!datos.asientos.length) {
      throw new BadRequestException('El archivo no trae asientos.');
    }
    return { asientos: await this.repo.cargar(companyId, 'clay', datos) };
  }
}
