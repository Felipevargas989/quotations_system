import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { ensenaABelia } from 'src/auth/permisos';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { StorageService } from 'src/storage/storage.service';
import type { User } from 'src/users/entities/user.entity';
import type { RespuestaGuardadaDto } from './conversaciones.dto';
import {
  ConversacionesRepository,
  type Mensaje,
  type RespuestaGuardada,
} from './conversaciones.repository';
import type { Documento } from './salida.service';
import { montosDe } from './sugerencias/lo-que-sugiere';

export type RespuestaParaBelia = RespuestaGuardada & { ya_salio: boolean };

/** Donde `POST /storage/upload` deja el PDF de una respuesta. */
export const carpetaDePdf = (companyId: number) =>
  `c${companyId}/respuestas-guardadas/`;

/** El nombre con que lo recibe el cliente: sin nada que un canal rechace. */
const nombreDelPdf = (nombre: string): string =>
  `${
    nombre
      .replace(/\.pdf$/i, '')
      .replace(/[^\p{L}\p{N} ._-]+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80) || 'Documento'
  }.pdf`;

/**
 * LAS RESPUESTAS GUARDADAS (doc 28 §13 y §41): los textos que se repiten, con
 * su PDF. Son de todo el equipo; las que además usa BelIA las maneja solo
 * quien le enseña (§43), porque ella las manda sin que nadie las lea.
 */
@Injectable()
export class RespuestasGuardadas {
  constructor(
    private readonly repo: ConversacionesRepository,
    private readonly storage: StorageService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(RespuestasGuardadas.name);
  }

  todas(companyId: number): Promise<RespuestaGuardada[]> {
    return this.repo.respuestas(companyId);
  }

  private async una(id: number, companyId: number) {
    return (await this.todas(companyId)).find((r) => r.id === id);
  }

  private exigirQueEnsene(user: User) {
    if (!ensenaABelia(user))
      throw new BadRequestException(
        'Lo que usa BelIA lo cambia solo el súper administrador.',
      );
  }

  async guardar(user: User, escrita: RespuestaGuardadaDto, id?: number) {
    const empresa = user.company_id;
    // El atajo se busca escribiendo «/»: sin barra delante ni espacios
    // dobles.
    const atajo = escrita.atajo.trim().replace(/^\/+/, '').replace(/\s+/g, ' ');
    const texto = escrita.texto.trim();
    if (!atajo || !texto)
      throw new BadRequestException('Escribe el nombre y el texto.');
    const antes = id === undefined ? undefined : await this.una(id, empresa);
    if (id !== undefined && !antes)
      throw new NotFoundException('Esa respuesta ya no existe.');
    // Lo que no viene, queda como estaba.
    const belia = escrita.belia ?? antes?.belia ?? false;
    const cuando =
      (escrita.cuando === undefined ? antes?.cuando : escrita.cuando.trim()) ||
      null;
    const pdf = escrita.pdf === undefined ? (antes?.pdf ?? null) : escrita.pdf;
    if (belia || antes?.belia) this.exigirQueEnsene(user);
    if (belia && !cuando)
      throw new BadRequestException('Escribe cuándo la usa BelIA.');
    if (
      pdf &&
      (!pdf.ruta.startsWith(carpetaDePdf(empresa)) || pdf.ruta.includes('..'))
    )
      throw new BadRequestException('Ese PDF no es de esta empresa.');

    const guardada = await this.repo.guardarRespuesta(empresa, {
      id,
      atajo,
      texto,
      belia,
      cuando,
      pdf: pdf && { ruta: pdf.ruta, nombre: nombreDelPdf(pdf.nombre) },
      quien: user.full_name,
    });
    if (guardada === null)
      throw new NotFoundException('Esa respuesta ya no existe.');
    if (!guardada)
      throw new ConflictException('Ya hay una respuesta con ese nombre.');
    if (antes?.pdf && antes.pdf.ruta !== pdf?.ruta)
      await this.botar(antes.pdf.ruta, empresa);
    return this.todas(empresa);
  }

  async borrar(user: User, id: number) {
    const antes = await this.una(id, user.company_id);
    if (antes?.belia) this.exigirQueEnsene(user);
    await this.repo.borrarRespuesta(id, user.company_id);
    if (antes?.pdf) await this.botar(antes.pdf.ruta, user.company_id);
    return this.todas(user.company_id);
  }

  /** Lo ya mandado tiene su propia copia en cada chat. */
  private async botar(ruta: string, companyId: number) {
    await this.storage
      .remove(ruta, companyId)
      .catch((e: unknown) =>
        this.logger.warn(`quedó un PDF sin borrar: ${mensajeDe(e)}`),
      );
  }

  /** El PDF de una respuesta, como sale hoy. Null si no lleva. */
  async documento(companyId: number, id: number): Promise<Documento | null> {
    const r = await this.una(id, companyId);
    if (!r) throw new NotFoundException('Esa respuesta ya no existe.');
    return (
      r.pdf && {
        nombre: r.pdf.nombre,
        contenido: await this.repo.bajarPdf(r.pdf.ruta),
      }
    );
  }

  /** Los valores de respuestas aprobadas que ya se le dieron en el chat: la
   *  cotización tiene que calzar con ellos. */
  async valoresDichos(companyId: number, chatId: number): Promise<number[]> {
    const [todas, mensajes] = await Promise.all([
      this.todas(companyId),
      this.repo.mensajes(chatId, companyId),
    ]);
    const aprobados = new Set(
      todas.filter((r) => r.belia).flatMap((r) => montosDe(r.texto)),
    );
    const dichos = mensajes
      .filter((m) => m.sentido === 'sale' && m.estado !== 'fallo')
      .flatMap((m) => montosDe(m.texto ?? ''));
    return [...new Set(dichos)].filter((n) => aprobados.has(n));
  }

  /** Las que BelIA puede usar en este chat. Una con PDF no sirve donde no se
   *  mandan archivos. Con el PDF ya mandado la sigue viendo, para contestar
   *  dudas, pero el archivo no se repite. */
  async paraBelia(
    companyId: number,
    mandaPdf: boolean,
    mensajes: Pick<Mensaje, 'sentido' | 'estado' | 'adjuntos'>[],
  ): Promise<RespuestaParaBelia[]> {
    const mandados = new Set(
      mensajes
        .filter((m) => m.sentido === 'sale' && m.estado !== 'fallo')
        .flatMap((m) => m.adjuntos.map((a) => a.titulo)),
    );
    return (await this.todas(companyId))
      .filter((r) => r.belia && (!r.pdf || mandaPdf))
      .map((r) => ({
        ...r,
        ya_salio: Boolean(r.pdf && mandados.has(r.pdf.nombre)),
      }));
  }
}
