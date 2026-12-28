import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { ReservasDeAlohaRepository } from 'src/aloha/reservas.repository';
import { PorFacturarService } from 'src/facturacion/facturas/por-facturar.service';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { hoyEnChile } from 'src/oportunidades/analisis/comun';
import { SaldosDeEventosService } from 'src/payments/saldos-de-eventos.service';
import { ContabilidadRepository } from './contabilidad.repository';
import { calcularForecast, sumarDias } from './forecast';
import { ForecastRepository } from './forecast.repository';
import { diaEnChile } from './panel';

const UNA_HORA = 60 * 60 * 1000;
/** Una cuenta por cobrar más vieja que esto ya no se espera. */
const DIAS_DE_EVENTOS = 365;
/** Las reservas que son plata segura: ni canceladas ni por confirmar. */
const RESERVA_FIRME = ['confirmed', 'checked_in'];

/** El forecast que se calcula solo (doc 29 §3.1). */
@Injectable()
export class ForecastService {
  constructor(
    private readonly repo: ForecastRepository,
    private readonly contabilidad: ContabilidadRepository,
    private readonly porFacturar: PorFacturarService,
    private readonly saldos: SaldosDeEventosService,
    private readonly reservas: ReservasDeAlohaRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ForecastService.name);
  }

  empresas() {
    return this.repo.empresas();
  }

  /**
   * Deja el forecast al día y dice de cuándo es. Si el cálculo falla, queda
   * el anterior con su fecha: la pantalla siempre abre.
   */
  async alDia(companyId: number, yaMismo = false): Promise<string | null> {
    const guardado = await this.repo.reglas(companyId);
    if (!guardado) return null;
    const { automatico, calculado_en: antes, parametros } = guardado;
    const fresco = !!antes && Date.now() - new Date(antes).getTime() < UNA_HORA;
    if (!automatico || (fresco && !yaMismo)) return antes;
    try {
      const panel = await this.contabilidad.panel(companyId);
      // Sin libros no hay desde dónde proyectar.
      if (!panel.carga) return antes;
      const hoy = hoyEnChile();
      // Desde ahí los libros no traen nada: eso lo pone el forecast.
      const dia = diaEnChile(panel.carga.hechaEn);
      const [libros, aceptados, turnos, reservas, lista] = await Promise.all([
        this.repo.deLosLibros(companyId),
        this.repo.eventos(companyId, sumarDias(hoy, -DIAS_DE_EVENTOS)),
        this.repo.turnos(companyId, dia),
        this.reservas.candidatas(companyId, dia),
        this.porFacturar.porFacturar(companyId),
      ]);
      const saldos = await this.saldos.de(companyId, aceptados);
      const queda = new Map(lista.eventos.map((e) => [e.id, e.queda]));
      const filas = calcularForecast({
        hoy,
        reglas: parametros,
        libros: { ...panel, ...libros, dia },
        eventos: aceptados.map((e) => ({
          ...e,
          porFacturar: queda.get(e.id) ?? 0,
          porCobrar: Math.max(0, saldos.get(e.id)?.saldo ?? 0),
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
      });
      return await this.repo.guardar(companyId, filas);
    } catch (error) {
      this.logger.error(
        `el forecast de la empresa ${companyId} no se calculó: ${mensajeDe(error)}`,
      );
      return antes;
    }
  }
}
