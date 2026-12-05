import Anthropic from '@anthropic-ai/sdk';
import { jsonSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/json-schema';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import {
  costoDelUso,
  loQueSabeLaCasa,
  MODELO_SONNET,
  usoDeLaRespuesta,
} from '../analisis/comun';
import { OportunidadesRepository } from '../oportunidades.repository';
import {
  casosDe,
  ESQUEMA_DE_LAS_LECCIONES,
  guardarAprobadasDelSemaforo,
  INSTRUCCIONES_DE_LAS_LECCIONES,
  type LeccionDelSemaforo,
  leccionesValidas,
  lunesDe,
  medirPorSemana,
  pedidoDeLaSemana,
  type SemanaMedida,
} from './semaforo';
import { type Corrida, SemaforoRepository } from './semaforo.repository';

// EL SEMÁFORO QUE APRENDE (decisión 161; pasos 3 y 4 de la 113).
//  - Una pasada por semana y por empresa (el lunes, `OportunidadesCronService`;
//    en el laboratorio, donde no corren los relojes, con el botón): Sonnet
//    lee las decisiones de las últimas semanas con el cerebro común y
//    propone lecciones. No toca ningún color.
//  - La empresa aprueba o rechaza. Al aprobar o retirar, la memoria del
//    motor se pone al día y el radar relee en su pasada siguiente lo
//    abierto que nadie ha tocado (`lecturaActualDe`, decisión 19).
//  - La medición sale de las decisiones, sin IA.

/** Sonnet: lee bien patrones en cientos de líneas por pocos centavos a la
 *  semana. Cambiar de modelo es cambiar esta constante. */
export const MODELO_DE_LAS_LECCIONES = MODELO_SONNET;
/** Cuántas semanas mira la IA y cuántas muestra la medición. */
export const SEMANAS_QUE_MIRA = 8;
/** Tope de casos por pasada (los más recientes): acota el gasto. */
export const MAX_CASOS = 400;
export const MINUTOS_PARA_REFRESCAR = 5;

export type ElSemaforo = {
  lecciones: LeccionDelSemaforo[];
  semanas: SemanaMedida[];
  corrida: Corrida | null;
  /** ¿Se puede pedir la pasada de esta semana con el botón? */
  puede_proponer: boolean;
};

@Injectable()
export class SemaforoService implements OnModuleInit, OnModuleDestroy {
  private clienteAnthropic: Anthropic | null = null;
  private reloj: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly repo: SemaforoRepository,
    private readonly oportunidades: OportunidadesRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(SemaforoService.name);
  }

  protected cliente(): Anthropic {
    if (!this.clienteAnthropic) {
      this.clienteAnthropic = new Anthropic({
        maxRetries: 3,
        timeout: 5 * 60 * 1000,
      });
    }
    return this.clienteAnthropic;
  }

  async onModuleInit(): Promise<void> {
    await this.cargarAprobadas();
    this.reloj = setInterval(
      () => void this.cargarAprobadas(),
      MINUTOS_PARA_REFRESCAR * 60_000,
    );
    this.reloj.unref?.();
  }

  onModuleDestroy(): void {
    if (this.reloj) clearInterval(this.reloj);
  }

  /** Las aprobadas de todas las empresas, a la memoria del motor. Si la base
   *  no responde (o falta la 232), el semáforo sigue como estaba. */
  async cargarAprobadas(): Promise<void> {
    try {
      const todas = await this.repo.aprobadasDeTodas();
      const porEmpresa = new Map<
        number,
        Array<{ id: number; texto: string }>
      >();
      for (const l of todas) {
        porEmpresa.set(l.company_id, [
          ...(porEmpresa.get(l.company_id) ?? []),
          { id: l.id, texto: l.texto },
        ]);
      }
      guardarAprobadasDelSemaforo(porEmpresa);
    } catch (e) {
      this.logger.warn(
        `semáforo: no pude cargar las lecciones aprobadas: ${mensajeDe(e)}`,
      );
    }
  }

  /** La pestaña Semáforo: las lecciones, la medición y la última pasada. */
  async elSemaforo(companyId: number, hoy = new Date()): Promise<ElSemaforo> {
    const desde = this.desde(hoy);
    const [lecciones, filas, corrida] = await Promise.all([
      this.repo.lecciones(companyId),
      this.repo.decisionesDesde(companyId, desde),
      this.repo.ultimaCorrida(companyId),
    ]);
    const semana = lunesDe(hoy);
    const puede_proponer =
      !corrida || corrida.semana !== semana || corrida.estado === 'error';
    return {
      lecciones,
      semanas: medirPorSemana(filas, hoy, SEMANAS_QUE_MIRA),
      corrida,
      puede_proponer,
    };
  }

  /** Aprobar, rechazar o retirar una lección. */
  async decidir(
    companyId: number,
    id: number,
    estado: 'aprobada' | 'rechazada' | 'retirada',
    userId: string,
  ): Promise<LeccionDelSemaforo> {
    const hecha = await this.repo.decidir(companyId, id, estado, userId);
    if (!hecha) throw new NotFoundException('Esa lección no existe.');
    await this.cargarAprobadas();
    this.logger.info(
      `semáforo: lección ${id} de la empresa ${companyId} quedó ${estado}`,
    );
    return hecha;
  }

  /** El botón: la pasada de esta semana, de fondo. */
  pedir(companyId: number): { iniciada: boolean } {
    if (!process.env.ANTHROPIC_API_KEY?.trim()) {
      throw new BadRequestException('Falta la llave de Anthropic en el motor.');
    }
    void this.proponer(companyId, 'manual').catch((e) =>
      this.logger.warn(`semáforo: la pasada no resultó: ${mensajeDe(e)}`),
    );
    return { iniciada: true };
  }

  /** El reloj del lunes: una pasada por cada empresa con Oportunidades. */
  async proponerEnTodas(): Promise<void> {
    if (!process.env.ANTHROPIC_API_KEY?.trim()) return;
    for (const empresa of await this.oportunidades.empresasConModulo()) {
      await this.proponer(empresa.id, 'reloj').catch((e) =>
        this.logger.warn(
          `semáforo: la pasada de la empresa ${empresa.id} no resultó: ${mensajeDe(e)}`,
        ),
      );
    }
  }

  /**
   * LA PASADA DE LA SEMANA. Toma el candado de la semana (una sola por
   * empresa), lee las decisiones de las últimas semanas y guarda lo que
   * propone la IA como «propuesta». null = ya había una esta semana.
   */
  async proponer(
    companyId: number,
    origen: 'reloj' | 'manual',
    hoy = new Date(),
  ): Promise<number | null> {
    const semana = lunesDe(hoy);
    const id = await this.repo.tomarCorrida(companyId, semana, origen);
    if (id === null) return null;
    try {
      const [filas, lecciones, config] = await Promise.all([
        this.repo.decisionesDesde(companyId, this.desde(hoy)),
        this.repo.lecciones(companyId),
        this.oportunidades.configDe(companyId),
      ]);
      const procesos = await this.repo.procesos([
        ...new Set(filas.map((f) => f.codigo)),
      ]);
      const casos = casosDe(filas, procesos).slice(-MAX_CASOS);
      if (casos.length === 0) {
        await this.repo.terminarCorrida(companyId, id, {
          estado: 'lista',
          decisiones: 0,
          propuestas: 0,
        });
        return id;
      }
      const textos = (estado: LeccionDelSemaforo['estado']) =>
        lecciones.filter((l) => l.estado === estado).map((l) => l.texto);
      const pedido = pedidoDeLaSemana({
        casos,
        semanas: medirPorSemana(filas, hoy, SEMANAS_QUE_MIRA),
        aprobadas: textos('aprobada'),
        rechazadas: [...textos('rechazada'), ...textos('retirada')],
        pendientes: textos('propuesta'),
        montoMinimo: config?.monto_minimo ?? null,
      });
      const respuesta = await this.cliente().messages.parse({
        model: MODELO_DE_LAS_LECCIONES,
        max_tokens: 8000,
        output_config: {
          effort: 'medium',
          format: jsonSchemaOutputFormat(ESQUEMA_DE_LAS_LECCIONES),
        },
        // Toda la IA de Eventia lee el cerebro común (doc 20 §15).
        system: `${INSTRUCCIONES_DE_LAS_LECCIONES}${loQueSabeLaCasa(companyId)}`,
        messages: [{ role: 'user', content: pedido }],
      });
      const uso = usoDeLaRespuesta(respuesta.usage);
      const propuestas = leccionesValidas(
        respuesta.parsed_output,
        new Set(casos.map((c) => c.codigo)),
      );
      await this.repo.guardarPropuestas(companyId, semana, id, propuestas);
      await this.repo.terminarCorrida(companyId, id, {
        estado: 'lista',
        decisiones: filas.length,
        propuestas: propuestas.length,
        modelo: MODELO_DE_LAS_LECCIONES,
        tokens_entrada: uso.entrada,
        tokens_salida: uso.salida,
        costo_usd: costoDelUso(uso, MODELO_DE_LAS_LECCIONES),
      });
      this.logger.info(
        `semáforo: empresa ${companyId}, ${casos.length} casos, ${propuestas.length} lecciones propuestas`,
      );
      return id;
    } catch (e) {
      await this.repo
        .terminarCorrida(companyId, id, {
          estado: 'error',
          error: mensajeDe(e).slice(0, 500),
        })
        .catch(() => undefined);
      throw e;
    }
  }

  /** Desde cuándo mira: el lunes de hace SEMANAS_QUE_MIRA - 1 semanas. */
  private desde(hoy: Date): string {
    const lunes = new Date(`${lunesDe(hoy)}T00:00:00-04:00`);
    lunes.setUTCDate(lunes.getUTCDate() - 7 * (SEMANAS_QUE_MIRA - 1));
    return lunes.toISOString();
  }
}
