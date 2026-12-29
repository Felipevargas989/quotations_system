import { Injectable, NotFoundException } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { ReservasDeAlohaRepository } from 'src/aloha/reservas.repository';
import { PorFacturarService } from 'src/facturacion/facturas/por-facturar.service';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { LogisticsService } from 'src/logistics/logistics.service';
import { hoyEnChile } from 'src/oportunidades/analisis/comun';
import { SaldosDeEventosService } from 'src/payments/saldos-de-eventos.service';
import { comprasPorEvento } from './compras-de-eventos';
import { ContabilidadRepository } from './contabilidad.repository';
import { cuentasDeHoy, type CuentasDeHoy } from './cuentas';
import {
  calcularForecast,
  sumarDias,
  type EntradaDelForecast,
} from './forecast';
import { ForecastRepository } from './forecast.repository';
import { diaEnChile } from './panel';

const UNA_HORA = 60 * 60 * 1000;
/** Una cuenta por cobrar más vieja que esto ya no se espera. */
const DIAS_DE_EVENTOS = 365;
/** Las reservas que son plata segura: ni canceladas ni por confirmar. */
const RESERVA_FIRME = ['confirmed', 'checked_in'];

export type EstadoDelForecast = {
  en: string | null;
  cuentas: CuentasDeHoy | null;
};

/** El forecast que se calcula solo (doc 29 §3.1). */
@Injectable()
export class ForecastService {
  constructor(
    private readonly repo: ForecastRepository,
    private readonly contabilidad: ContabilidadRepository,
    private readonly porFacturar: PorFacturarService,
    private readonly saldos: SaldosDeEventosService,
    private readonly reservas: ReservasDeAlohaRepository,
    private readonly logistica: LogisticsService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ForecastService.name);
  }

  async mesDePago(companyId: number, clave: string, mes: string) {
    if (!(await this.repo.mesDePago(companyId, clave, mes)))
      throw new NotFoundException('Ese proveedor ya no tiene deuda.');
    return { ok: true };
  }

  empresas() {
    return this.repo.empresas();
  }

  /**
   * Deja el forecast al día y dice de cuándo es. Si el cálculo falla, queda
   * el anterior con su fecha: la pantalla siempre abre.
   */
  async alDia(companyId: number, yaMismo = false): Promise<EstadoDelForecast> {
    const guardado = await this.repo.reglas(companyId);
    if (!guardado) return { en: null, cuentas: null };
    const { automatico, calculado_en, parametros, pagos } = guardado;
    const antes = { en: calculado_en, cuentas: guardado.cuentas };
    const fresco =
      !!antes.en && Date.now() - new Date(antes.en).getTime() < UNA_HORA;
    if (!automatico || (fresco && !yaMismo)) return antes;
    try {
      const panel = await this.contabilidad.panel(companyId);
      // Sin libros no hay desde dónde proyectar.
      if (!panel.carga) return antes;
      const hoy = hoyEnChile();
      // Desde ahí los libros no traen nada: eso lo pone el forecast.
      const dia = diaEnChile(panel.carga.hechaEn);
      const [
        libros,
        aceptados,
        turnos,
        reservas,
        lista,
        recetas,
        insumos,
        nombres,
      ] = await Promise.all([
        this.repo.deLosLibros(companyId),
        this.repo.eventos(companyId, sumarDias(hoy, -DIAS_DE_EVENTOS)),
        this.repo.turnos(companyId, dia),
        this.reservas.candidatas(companyId, dia),
        this.porFacturar.porFacturar(companyId),
        this.logistica.findAllRecipeItems(companyId),
        this.logistica.findAllSupplies(companyId),
        this.logistica.catalogServiceNames(companyId),
      ]);
      const queda = new Map(lista.eventos.map((e) => [e.id, e.queda]));
      const [saldos, servicios] = await Promise.all([
        this.saldos.de(companyId, aceptados),
        this.repo.servicios(
          companyId,
          aceptados
            .filter((e) => (queda.get(e.id) ?? 0) > 0 || e.hasta >= dia)
            .map((e) => e.id),
        ),
      ]);
      const compras = comprasPorEvento(recetas, insumos, nombres);
      const entrada: EntradaDelForecast = {
        hoy,
        reglas: parametros,
        pagos,
        libros: { ...panel, ...libros, dia },
        eventos: aceptados.map((e) => ({
          ...e,
          porFacturar: queda.get(e.id) ?? 0,
          porCobrar: Math.max(0, saldos.get(e.id)?.saldo ?? 0),
          servicios: servicios.get(e.id),
          compras: compras(servicios.get(e.id), e.personas),
        })),
        cabanas: reservas.flatMap((r) =>
          // En otra moneda, los montos no son pesos (doc 26 §4.3).
          r.llegada &&
          r.salida &&
          r.moneda === 'CLP' &&
          RESERVA_FIRME.includes(r.estado ?? '')
            ? [
                {
                  llegada: r.llegada,
                  salida: r.salida,
                  total: Number(r.total),
                  saldo: Number(r.saldo),
                },
              ]
            : [],
        ),
        turnos,
      };
      const cuentas = cuentasDeHoy(entrada, lista.desde);
      const filas = calcularForecast(entrada);
      return {
        en: await this.repo.guardar(companyId, filas, cuentas),
        cuentas,
      };
    } catch (error) {
      this.logger.error(
        `el forecast de la empresa ${companyId} no se calculó: ${mensajeDe(error)}`,
      );
      return antes;
    }
  }
}
