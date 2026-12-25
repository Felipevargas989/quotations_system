import { BadRequestException, Injectable } from '@nestjs/common';
import { PermisosService } from 'src/auth/permisos.service';
import type { User } from 'src/users/entities/user.entity';
import {
  ConversacionesRepository,
  type Canal,
  type Conversacion,
} from '../conversaciones.repository';
import { SalidaDelChat } from '../salida.service';
import {
  enUnaLinea,
  llenar,
  numeroDeWhatsapp,
  PLANTILLAS_DE_CHAT,
} from './plantillas';

const VENTANA_MS = 24 * 3_600_000;

export interface EscribirPrimero {
  canal: number;
  telefono: string;
  nombre: string;
  plantilla: string;
  tema: string;
}

/**
 * ESCRIBIR PRIMERO POR WHATSAPP (doc 28 §63). A quien nunca escribió, o si ya
 * pasaron 24 horas, WhatsApp solo deja mandar una plantilla aprobada, y la
 * cobra. El chat queda de quien la mandó.
 */
@Injectable()
export class NuevoChatService {
  constructor(
    private readonly repo: ConversacionesRepository,
    private readonly permisos: PermisosService,
    private readonly salida: SalidaDelChat,
  ) {}

  /** Los números desde donde esta persona puede escribir. */
  private async canales(user: User): Promise<Canal[]> {
    const todos = await this.repo.canales(user.company_id);
    const deVerdad = (c: Canal) =>
      c.activo &&
      c.tipo === 'whatsapp' &&
      c.escribe_primero &&
      !!c.llave_cifrada;
    const ve = await this.permisos.canalesQueVe(user, todos);
    // El de ensayo, solo si la empresa no tiene un número de verdad: juntos
    // confundían (Felipe, 25-12-2026).
    return ve.filter(
      todos.some(deVerdad) ? deVerdad : (c) => c.activo && c.tipo === 'prueba',
    );
  }

  async opciones(user: User) {
    return {
      canales: (await this.canales(user)).map(({ id, nombre, tipo }) => ({
        id,
        nombre,
        tipo,
      })),
      plantillas: PLANTILLAS_DE_CHAT,
    };
  }

  async escribir(
    user: User,
    dto: EscribirPrimero,
  ): Promise<{
    conversacion: Conversacion | null;
    enviado: boolean;
    /** Ya se le puede escribir libre: no se gastó una plantilla. */
    abierto: boolean;
    motivo: string | null;
  }> {
    const plantilla = PLANTILLAS_DE_CHAT.find((p) => p.id === dto.plantilla);
    if (!plantilla) throw new BadRequestException('Esa plantilla no existe.');
    const telefono = numeroDeWhatsapp(dto.telefono);
    if (!telefono)
      throw new BadRequestException(
        'Revisa el teléfono. Ejemplo: +56 9 1234 5678.',
      );
    const nombre = enUnaLinea(dto.nombre);
    // La plantilla ya pone el punto.
    const tema = enUnaLinea(dto.tema).replace(/[.\s]+$/, '');
    if (!nombre || !tema)
      throw new BadRequestException('Falta el nombre o el tema.');
    if (plantilla.temas.length && !plantilla.temas.includes(tema))
      throw new BadRequestException('Elige uno de los temas.');
    const canal = (await this.canales(user)).find((c) => c.id === dto.canal);
    if (!canal)
      throw new BadRequestException('Desde ese número no se puede escribir.');

    const empresa = user.company_id;
    const id = await this.repo.abrirChat(canal, telefono, nombre);
    const chat = await this.repo.una(id, empresa);
    if (!chat) throw new BadRequestException('No se pudo abrir el chat.');
    const ultimo = Date.parse(chat.ultimo_del_cliente_en ?? '') || 0;
    if (Date.now() - ultimo < VENTANA_MS)
      return {
        conversacion: chat,
        enviado: false,
        abierto: true,
        motivo: null,
      };

    const texto = llenar(plantilla, nombre, tema);
    const motivo = await this.salida.salir(
      canal,
      chat,
      texto,
      user,
      undefined,
      {
        nombre: plantilla.id,
        datos: [nombre, tema],
      },
    );
    if (motivo === null)
      await this.repo.tomarSiEstaLibre(id, empresa, {
        id: user.id,
        nombre: user.full_name,
      });
    // Uno recién abierto que falló queda en la bandeja con su error a la vista.
    else if (!chat.ultimo_mensaje_en)
      await this.repo.cambiar(id, empresa, {
        ultimo_mensaje: texto.slice(0, 140),
        ultimo_mensaje_en: new Date().toISOString(),
        ultimo_sentido: 'sale',
      });
    return {
      conversacion: await this.repo.una(id, empresa),
      enviado: motivo === null,
      abierto: false,
      motivo,
    };
  }
}
