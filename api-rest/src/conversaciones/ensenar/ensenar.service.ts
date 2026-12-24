import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Leccion } from 'src/cerebro/lecciones';
import { LeccionesService } from 'src/cerebro/lecciones.service';
import type { User } from 'src/users/entities/user.entity';
import { ConversacionesService } from '../conversaciones.service';
import { SugerenciasRepository } from '../sugerencias/sugerencias.repository';
import { SugerenciasService } from '../sugerencias/sugerencias.service';

/** Las que BelIA lee cuando le contesta a un cliente. */
const leeElCliente = (l: Leccion) =>
  l.estado === 'aprobada' && (l.tarea === 'atender' || l.tarea === 'todas');

/**
 * ENSEÑAR A BELIA (doc 28 §43). Las reglas viven en `cerebro_lecciones` con
 * la tarea `atender`: valen desde la respuesta siguiente, sin publicar nada.
 * Cambiar una deja la anterior olvidada: nada se borra.
 */
@Injectable()
export class EnsenarService {
  constructor(
    private readonly lecciones: LeccionesService,
    private readonly sugerencias: SugerenciasService,
    private readonly guardadas: SugerenciasRepository,
    private readonly conversaciones: ConversacionesService,
  ) {}

  async ver(user: User) {
    const canales = await this.conversaciones.canales(user);
    const [vivas, preguntas] = await Promise.all([
      this.lecciones.vivas(user.company_id),
      this.guardadas.noSupo(
        user.company_id,
        canales.map((c) => c.id),
      ),
    ]);
    return {
      reglas: vivas.filter(leeElCliente).map((l) => ({
        id: l.id,
        texto: l.texto,
        pregunta: l.motivo,
        quien: l.decidida_por_nombre,
        cuando: l.decidida_at ?? l.created_at,
      })),
      preguntas,
    };
  }

  private anotar(user: User, texto: string, motivo: string | null) {
    const quien = user.full_name?.trim() || null;
    return this.lecciones.crear({
      company_id: user.company_id,
      tarea: 'atender',
      texto: texto.trim(),
      motivo: motivo?.slice(0, 500) ?? null,
      propuesta_por: user.id,
      propuesta_por_nombre: quien,
      estado: 'aprobada',
      decidida_por: user.id,
      decidida_por_nombre: quien,
      decidida_at: new Date().toISOString(),
    });
  }

  async crear(user: User, texto: string, pregunta?: number) {
    const deDonde = pregunta
      ? (await this.ver(user)).preguntas.find((p) => p.id === pregunta)
      : null;
    if (deDonde === undefined)
      throw new NotFoundException('Esa pregunta ya no está.');
    await this.anotar(user, texto, deDonde?.no_supo ?? null);
    if (deDonde) await this.guardadas.noSupoVisto(user.company_id, deDonde.id);
    return this.ver(user);
  }

  async cambiar(user: User, id: string, texto: string) {
    const antes = await this.lecciones.una(user.company_id, id);
    if (!antes || !leeElCliente(antes))
      throw new NotFoundException('Esa regla ya no está.');
    // Primero sale la de antes: dos cambios a la vez no dejan dos reglas.
    await this.sacar(user, id);
    await this.anotar(user, texto, antes.motivo);
    return this.ver(user);
  }

  async olvidar(user: User, id: string) {
    await this.sacar(user, id);
    return this.ver(user);
  }

  private async sacar(user: User, id: string) {
    const sacada = await this.lecciones.mover(user.company_id, id, 'aprobada', {
      estado: 'olvidada',
      decidida_por: user.id,
      decidida_por_nombre: user.full_name?.trim() || null,
    });
    if (!sacada) throw new ConflictException('Esa regla ya no está.');
  }

  async descartarPregunta(user: User, id: number) {
    await this.guardadas.noSupoVisto(user.company_id, id);
    return this.ver(user);
  }

  /** El dato que faltaba: se guarda como regla, o vale solo esta vez. */
  async responderCon(
    user: User,
    chatId: number,
    sugerenciaId: number,
    { texto, guardar }: { texto: string; guardar: boolean },
  ) {
    const { conversacion, canal } = await this.conversaciones.exigir(
      chatId,
      user,
    );
    const s = await this.guardadas.pendiente(user.company_id, chatId);
    if (s?.id !== sugerenciaId)
      throw new ConflictException(
        'Esa sugerencia ya cambió. Mira la respuesta nueva.',
      );
    if (guardar) await this.anotar(user, texto, s.no_supo);
    return this.sugerencias.deNuevo(
      user.company_id,
      conversacion,
      canal,
      s,
      guardar ? undefined : texto.trim(),
    );
  }
}
