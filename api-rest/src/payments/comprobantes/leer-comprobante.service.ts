import Anthropic from '@anthropic-ai/sdk';
import { jsonSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/json-schema';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { UsoDeIaService } from 'src/uso-de-ia/uso-de-ia.service';
import {
  costoDelUso,
  errorDeIA,
  MODELO_HAIKU,
  usoDeLaRespuesta,
} from '../../oportunidades/analisis/comun';
import { hoyEnChile } from '../cuotas-que-se-llenan';
import { OrdenarPagosRepository } from '../ordenar/ordenar-pagos.repository';
import {
  ESQUEMA_DEL_COMPROBANTE,
  instruccionesDelComprobante,
  lecturaDelComprobante,
  MAX_BYTES_COMPROBANTE,
  medioDelArchivo,
  motivoDelRechazo,
  type ResultadoDeLectura,
} from './leer-comprobante';

// BELIA LEE EL COMPROBANTE (doc 20 §27, Felipe 10-12-2026). Haiku lo lee
// como las órdenes de compra (`leer-orden-de-compra.service.ts`): unos
// US$0,002 por comprobante, anotados en `uso_de_ia` con la función
// «leer_comprobante». No usa el cupo de BelIA: ese tope es solo de la
// ventanilla de chat (doc 20 §7). Nada se guarda en las cuotas: lo leído
// llena el formulario (o lo revisa la varita) y la persona confirma.

@Injectable()
export class LeerComprobanteService {
  private clienteAnthropic?: Anthropic;

  constructor(
    private readonly repo: OrdenarPagosRepository,
    private readonly logger: PinoLogger,
    @Optional() private readonly usoDeIa?: UsoDeIaService,
  ) {
    this.logger.setContext(LeerComprobanteService.name);
  }

  protected cliente(): Anthropic {
    if (!this.clienteAnthropic) {
      this.clienteAnthropic = new Anthropic({
        maxRetries: 2,
        timeout: 2 * 60 * 1000,
      });
    }
    return this.clienteAnthropic;
  }

  /** «Registrar pago»: el archivo que se acaba de elegir, antes de subirlo. */
  async leerArchivo(
    file: Express.Multer.File | undefined,
    companyId: number,
    quotationId: string,
  ): Promise<ResultadoDeLectura> {
    if (!file?.buffer?.length) {
      throw new BadRequestException('Falta el archivo del comprobante.');
    }
    if (!(await this.repo.cotizacionDeLaEmpresa(quotationId, companyId))) {
      throw new NotFoundException('Ese evento no existe');
    }
    return this.leer(
      file.buffer,
      file.originalname ?? '',
      file.mimetype,
      companyId,
      quotationId,
    );
  }

  /** Lee un comprobante ya en memoria. Lanza si la IA falla. */
  async leer(
    buffer: Buffer,
    nombre: string,
    tipo: string | null | undefined,
    companyId: number,
    quotationId: string,
  ): Promise<ResultadoDeLectura> {
    if (!process.env.ANTHROPIC_API_KEY?.trim()) {
      throw new BadRequestException('Falta la llave de Anthropic en el motor.');
    }
    const medio = medioDelArchivo(nombre, tipo);
    if (!medio) {
      throw new BadRequestException(
        'Bela lee el comprobante en PDF o como foto (JPG, PNG o WebP).',
      );
    }
    if (buffer.length > MAX_BYTES_COMPROBANTE) {
      throw new BadRequestException('El comprobante pesa más de 5 MB.');
    }
    const data = buffer.toString('base64');
    const bloque: Anthropic.ContentBlockParam =
      medio === 'application/pdf'
        ? {
            type: 'document',
            source: { type: 'base64', media_type: 'application/pdf', data },
          }
        : {
            type: 'image',
            source: {
              type: 'base64',
              media_type: medio as 'image/jpeg' | 'image/png' | 'image/webp',
              data,
            },
          };
    const inicio = Date.now();
    try {
      const respuesta = await this.cliente().messages.parse({
        model: MODELO_HAIKU,
        // Con 500 a veces se cortaba la respuesta y la lectura se perdía
        // (14-12-2026). Se paga solo lo que escribe.
        max_tokens: 2000,
        output_config: {
          format: jsonSchemaOutputFormat(ESQUEMA_DEL_COMPROBANTE),
        },
        system: instruccionesDelComprobante(),
        messages: [
          {
            role: 'user',
            content: [
              bloque,
              { type: 'text', text: 'Lee este comprobante de pago.' },
            ],
          },
        ],
      });
      const uso = usoDeLaRespuesta(respuesta.usage);
      const costo = costoDelUso(uso, MODELO_HAIKU);
      void this.usoDeIa?.anotar({
        companyId,
        funcion: 'leer_comprobante',
        modelo: MODELO_HAIKU,
        quotationId,
        uso: {
          entrada: uso.entrada,
          salida: uso.salida,
          escrituraCache: uso.cacheEscrita,
          lecturaCache: uso.cacheLeida,
        },
        costo,
        inicio,
      });
      this.logger.info(
        `comprobante leído (empresa ${companyId}, evento ${quotationId}): US$${costo}`,
      );
      const lectura = lecturaDelComprobante(
        respuesta.parsed_output,
        hoyEnChile(),
      );
      if (!lectura.propuesta) {
        this.logger.info(
          `comprobante rechazado (evento ${quotationId}): ${motivoDelRechazo(respuesta.parsed_output)}`,
        );
      }
      return lectura;
    } catch (error) {
      this.logger.warn(`leer un comprobante: ${mensajeDe(error)}`);
      throw new BadRequestException(
        errorDeIA(error, 'Bela no pudo leer el comprobante'),
      );
    }
  }
}
