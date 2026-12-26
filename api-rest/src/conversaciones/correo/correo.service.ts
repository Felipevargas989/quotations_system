import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { User } from 'src/users/entities/user.entity';
import { ConversacionesRepository } from '../conversaciones.repository';
import { ConversacionesService } from '../conversaciones.service';
import {
  BUZONES,
  CorreoDelChat,
  EMPRESA_DE_LOS_BUZONES,
} from './correo-del-chat.service';
import { CorreoRepository } from './correo.repository';

/** Cuánto hacia atrás se muestra lo que no entró. */
const AFUERA_MS = 7 * 86_400_000;

/** Lo que una persona hace con el correo desde la pantalla (doc 28 §78). */
@Injectable()
export class CorreoService {
  constructor(
    private readonly repo: CorreoRepository,
    private readonly chats: ConversacionesRepository,
    private readonly correo: CorreoDelChat,
    private readonly conversaciones: ConversacionesService,
  ) {}

  async buzones(user: User) {
    if (user.company_id !== EMPRESA_DE_LOS_BUZONES) return [];
    const canales = await this.chats.canales(user.company_id);
    return BUZONES.map((direccion) => ({
      direccion,
      conectado: canales.some(
        (c) => c.tipo === 'correo' && c.id_externo === direccion && c.activo,
      ),
      tiene_llave: this.correo.conLlave(direccion),
    }));
  }

  /** Parte privado y con Bela sugiriendo, como todo canal nuevo. */
  async conectar(user: User, direccion: string) {
    if (user.company_id !== EMPRESA_DE_LOS_BUZONES)
      throw new ForbiddenException('Ese buzón es de otra empresa.');
    if (!this.correo.conLlave(direccion))
      throw new BadRequestException(
        `Falta la llave de ${direccion} en el servidor.`,
      );
    const ya = await this.chats.canalDe('correo', direccion);
    if (ya && ya.company_id !== user.company_id)
      throw new ConflictException('Ese buzón ya está en otra empresa.');
    await this.chats.guardarCanal({
      company_id: user.company_id,
      tipo: 'correo',
      nombre: ya?.nombre ?? direccion,
      id_externo: direccion,
      pagina_id: null,
      llave_cifrada: null,
      conectado_por_nombre: user.full_name,
      ...(ya ? {} : { solo_para: [user.id] }),
    });
    return this.conversaciones.canales(user);
  }

  async afuera(id: number, user: User) {
    const visibles = await this.conversaciones.canales(user);
    const canal = visibles.some((c) => c.id === id && c.tipo === 'correo')
      ? (await this.chats.canales(user.company_id)).find((c) => c.id === id)
      : undefined;
    if (!canal) throw new NotFoundException('Ese canal no existe.');
    return this.repo.loQueNoEntro(canal, new Date(Date.now() - AFUERA_MS));
  }

  async completo(id: number, mensaje: number, user: User) {
    const { conversacion, canal } = await this.conversaciones.exigir(id, user);
    return this.correo.completo(canal, conversacion, mensaje);
  }
}
