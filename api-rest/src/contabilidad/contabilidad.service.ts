import { BadRequestException, Injectable } from '@nestjs/common';
import { ContabilidadRepository } from './contabilidad.repository';
import type { CuentasDeHoy } from './cuentas';
import type { DetalleDto } from './dto';
import { ForecastService } from './forecast.service';
import { armarPanel, type Panel } from './panel';
import { RepartoService } from './reparto.service';

/** El archivo que arma la lectura de Clay: el plan, los asientos, los
 *  movimientos del banco sin asiento y lo que viene. */
type ArchivoDeLibros = { cuentas?: unknown; asientos?: unknown };

@Injectable()
export class ContabilidadService {
  constructor(
    private readonly repo: ContabilidadRepository,
    private readonly forecast: ForecastService,
    private readonly reparto: RepartoService,
  ) {}

  /** Con el forecast al día: si pasó más de una hora, se calcula de nuevo. */
  async panel(
    companyId: number,
  ): Promise<
    Panel & { forecastEn: string | null; cuentas: CuentasDeHoy | null }
  > {
    const { en: forecastEn, cuentas } = await this.forecast.alDia(companyId);
    return {
      ...armarPanel(await this.repo.panel(companyId)),
      forecastEn,
      cuentas,
    };
  }

  detalle(companyId: number, { tipo, clave, por }: DetalleDto) {
    return por && tipo === 'resultado'
      ? this.reparto.de(companyId, por, clave)
      : this.repo.detalle(companyId, tipo, clave);
  }

  mesDePago(companyId: number, clave: string, mes: string) {
    return this.forecast.mesDePago(companyId, clave, mes);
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
    const asientos = await this.repo.cargar(companyId, 'clay', datos);
    // La carga trae su propia proyección: la calculada la reemplaza.
    await this.forecast.alDia(companyId, true);
    return { asientos };
  }
}
