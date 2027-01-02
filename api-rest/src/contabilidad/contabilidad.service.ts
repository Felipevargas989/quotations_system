import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { sinAperturaDeClay } from './apertura';
import { ContabilidadRepository } from './contabilidad.repository';
import type { CuentasDeHoy } from './cuentas';
import type {
  Balance8Dto,
  DetalleDto,
  LibroDiarioDto,
  LibroMayorDto,
} from './dto';
import { ForecastService } from './forecast.service';
import { limpiarBusqueda, type PedidoDeLibro } from './libros';
import { armarPanel, mesEnChile, type Panel } from './panel';
import { RepartoService } from './reparto.service';

/** El archivo que arma la lectura de Clay: el plan, los asientos, los
 *  movimientos del banco sin asiento y lo que viene. */
type ArchivoDeLibros = {
  cuentas?: unknown;
  asientos?: unknown;
  /** El plan entero; un archivo de antes no lo trae. */
  plan?: unknown;
};

/** De meses enteros a fechas: el primer día de uno y el último del otro. */
const fechasDe = (q: { desde: string; hasta: string }) => {
  const [anio, mes] = q.hasta.split('-').map(Number);
  const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  return { desde: `${q.desde}-01`, hasta: `${q.hasta}-${ultimo}` };
};

/** Lo mismo, con lo buscado ya limpio. */
const pedidoDe = (q: LibroDiarioDto): PedidoDeLibro => ({
  ...fechasDe(q),
  busca: limpiarBusqueda(q.busca),
  limite: q.limite,
  salto: q.salto,
});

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

  cuentas(companyId: number) {
    return this.repo.cuentas(companyId);
  }

  async mayor(companyId: number, q: LibroMayorDto) {
    const mayor = await this.repo.mayor(companyId, q.cuenta, pedidoDe(q));
    if (!mayor.cuenta) throw new NotFoundException('Esa cuenta no existe.');
    return mayor;
  }

  diario(companyId: number, q: LibroDiarioDto) {
    return this.repo.diario(companyId, pedidoDe(q));
  }

  balance8(companyId: number, q: Balance8Dto) {
    const { desde, hasta } = fechasDe(q);
    return this.repo.balance8(companyId, desde, hasta, q.provisiones === 'si');
  }

  async asiento(companyId: number, id: string) {
    const asiento = await this.repo.asiento(companyId, id);
    if (!asiento) throw new NotFoundException('Ese asiento ya no existe.');
    return asiento;
  }

  cierres(companyId: number) {
    return this.repo.cierres(companyId);
  }

  /** Cierra o abre un mes. El forecast se calcula de nuevo: la venta por
   *  facturar de un mes cerrado pasa al primero que siga abierto. */
  async cerrarMes(
    companyId: number,
    mes: string,
    cerrar: boolean,
    por: string,
  ) {
    if (cerrar && mes > mesEnChile(new Date().toISOString()))
      throw new BadRequestException('Ese mes todavía no empieza.');
    if (await this.repo.cerrarMes(companyId, mes, cerrar, por))
      await this.forecast.alDia(companyId, true);
    return this.repo.cierres(companyId);
  }

  plan(companyId: number) {
    return this.repo.plan(companyId);
  }

  apertura(companyId: number, anio: number) {
    return this.repo.apertura(companyId, anio);
  }

  /** Guarda los saldos de ahora. Si ya había una apertura, la reemplaza. */
  async guardarApertura(companyId: number, anio: number) {
    if (`${anio}-01` > mesEnChile(new Date().toISOString()))
      throw new BadRequestException('Ese año todavía no empieza.');
    await this.repo.quitarApertura(companyId, anio);
    await this.repo.guardarApertura(companyId, anio);
    return this.repo.apertura(companyId, anio);
  }

  async quitarApertura(companyId: number, anio: number) {
    await this.repo.quitarApertura(companyId, anio);
    return this.repo.apertura(companyId, anio);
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
    const asientos = await this.repo.cargar(companyId, 'clay', {
      ...datos,
      asientos: sinAperturaDeClay(datos.asientos),
    });
    if (Array.isArray(datos.plan) && datos.plan.length)
      await this.repo.cargarPlan(companyId, datos.plan);
    // La carga trae su propia proyección: la calculada la reemplaza.
    await this.forecast.alDia(companyId, true);
    return { asientos };
  }
}
