import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { tieneDerecho } from 'src/auth/derechos';
import { DerechosService } from 'src/auth/derechos.service';
import { permisosDelCargo } from 'src/auth/permisos';
import { AlcanceDeRecepcion } from 'src/clients/alcance-de-recepcion';
import { ClientsService } from 'src/clients/clients.service';
import { esElMismoCliente } from 'src/clients/coincidencias';
import { ordenarGrupo, ordenarPersona } from 'src/clients/nombre-ordenado';
import { pctDeAbono } from 'src/companies/abono-para-reservar';
import { CompaniesRepository } from 'src/companies/companies.repository';
import { mensajeDe } from 'src/logging/mensaje-de-error';
import { marcaDesdeFila } from 'src/marketing/marca';
import { hoyEnChile } from 'src/oportunidades/analisis/comun';
import { QuotationFollowupsService } from 'src/quotation-followups/quotation-followups.service';
import {
  QuotationStatus,
  RequestType,
} from 'src/quotations/constants/constants';
import { reparosDelPortero } from 'src/quotations/correo-cotizacion';
import type { Quotation } from 'src/quotations/entities/quotation.entity';
import { EnvioCotizacionService } from 'src/quotations/envio-cotizacion.service';
import { GenerarCotizacionService } from 'src/quotations/generar/generar.service';
import { QuotationsRepository } from 'src/quotations/quotations.repository';
import { QuotationsService } from 'src/quotations/quotations.service';
import { RevisionDelEnvioService } from 'src/quotations/revision-del-envio.service';
import { trasEnviarla } from 'src/quotations/seguimiento/proximo';
import { UserRole, type User } from 'src/users/entities/user.entity';
import {
  ConversacionesRepository,
  type Canal,
  type Conversacion,
  type Mensaje,
} from '../conversaciones.repository';
import { esTelefono } from '../meta/whatsapp';
import type { Quien } from '../reservas/reservas.repository';
import { RespuestasGuardadas } from '../respuestas-guardadas.service';
import { SalidaDelChat } from '../salida.service';
import { esSimulado } from '../simulado';
import { avisoDeCotizacion, pesos } from './avisos';
import {
  CotizacionesDelChatRepository,
  type CotizacionDelChat,
  type DatosDelEvento,
} from './cotizaciones-del-chat.repository';
import {
  comentarioDelChat,
  ES_GRANDE,
  esFecha,
  eventoDe,
  MINIMO_DE_PERSONAS,
  soloEnsaya,
  type LoQueSePuede,
} from './datos-del-evento';
import { HayLugarService, lugarParaBelia } from './hay-lugar.service';
import {
  cotizacionParaBelia,
  yaSalio,
  type CotizacionParaBelia,
} from './para-belia';

/** De dónde llegó; los demás, WhatsApp. */
const ORIGEN: Partial<Record<string, string>> = {
  messenger: 'Meta',
  instagram: 'Instagram',
  correo: 'Correo',
};

const POR_DONDE: Partial<Record<string, string>> = {
  ...ORIGEN,
  messenger: 'Messenger',
  correo: 'correo',
};
const TIPO_DE_NOTA: Partial<Record<string, 'whatsapp' | 'correo'>> = {
  whatsapp: 'whatsapp',
  prueba: 'whatsapp',
  correo: 'correo',
};

/** Con menos días que estos, la cocina no alcanza sin que lo vea alguien. */
const DIAS_PARA_PREPARARSE = 3;

const enDias = (hoy: string, n: number) =>
  new Date(Date.parse(hoy) + n * 86_400_000).toISOString().slice(0, 10);

const delGrupo = (
  c: Pick<
    DatosDelEvento,
    'fecha' | 'fecha_termino' | 'adultos' | 'ninos' | 'alojan'
  >,
) => ({
  fecha: c.fecha,
  fecha_termino: c.fecha_termino,
  personas: c.adultos + c.ninos,
  alojan: c.alojan,
});

/**
 * LA COTIZACIÓN DESDE EL CHAT (doc 28 §32). BelIA junta los datos; aquí se
 * crea la ficha, se arma con el catálogo (la misma pieza de «Crear con IA») y
 * se manda el PDF de siempre. Ningún precio lo escribe la IA que conversa.
 */
@Injectable()
export class CotizacionesDelChatService {
  constructor(
    private readonly repo: CotizacionesDelChatRepository,
    private readonly chats: ConversacionesRepository,
    private readonly salida: SalidaDelChat,
    private readonly derechos: DerechosService,
    private readonly clientes: ClientsService,
    private readonly alcance: AlcanceDeRecepcion,
    private readonly empresas: CompaniesRepository,
    private readonly cotizaciones: QuotationsService,
    private readonly guardadas: QuotationsRepository,
    private readonly armador: GenerarCotizacionService,
    private readonly revision: RevisionDelEnvioService,
    private readonly lugar: HayLugarService,
    private readonly envio: EnvioCotizacionService,
    private readonly bitacora: QuotationFollowupsService,
    private readonly respuestas: RespuestasGuardadas,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(CotizacionesDelChatService.name);
  }

  // ---- Lo que usa BelIA al conversar ----

  /** Qué puede cotizar aquí, o null si esta empresa no cotiza con IA. */
  async seCotiza(companyId: number): Promise<LoQueSePuede | null> {
    const { derechos } = await this.derechos.deEmpresa(companyId);
    if (!tieneDerecho(derechos, 'cotizar_con_ia')) return null;
    const [tiposDeEvento, tipos, { data: empresa }] = await Promise.all([
      this.repo.tiposDeEvento(companyId),
      this.clientes.findTypes(companyId),
      this.empresas.findOne(companyId),
    ]);
    const tiposDeCliente = tipos
      .filter((t) => t.es_particular || /adulto mayor/i.test(t.name))
      .map((t) => t.name);
    return tiposDeEvento.length && tiposDeCliente.length
      ? {
          tiposDeEvento,
          tiposDeCliente,
          minimo: empresa?.minimo_personas_formulario ?? MINIMO_DE_PERSONAS,
        }
      : null;
  }

  /** El teléfono de quien escribe por WhatsApp: no hay que pedírselo. */
  telefonoDe(
    canal: Pick<Canal, 'tipo'>,
    chat: Pick<Conversacion, 'contacto_id_externo'>,
  ): string | null {
    return canal.tipo === 'whatsapp' && esTelefono(chat.contacto_id_externo)
      ? `+${chat.contacto_id_externo}`
      : null;
  }

  /** ¿Hay lugar ese día para ese grupo? Se mira antes de pedir los datos. */
  async verFecha(companyId: number, pedido: Record<string, unknown>) {
    const texto = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
    const fecha = texto(pedido.fecha);
    const termino = texto(pedido.fecha_de_termino);
    const personas = Number(pedido.personas);
    if (!esFecha(fecha) || fecha <= hoyEnChile())
      return { problema: 'Falta la fecha, desde mañana en adelante.' };
    if (termino && (!esFecha(termino) || termino < fecha))
      return { problema: 'La fecha de término no calza: pregúntasela.' };
    if (!Number.isInteger(personas) || personas < 1)
      return { problema: 'Falta cuántos son: pregúntaselo.' };
    return lugarParaBelia(
      await this.lugar.ver(
        companyId,
        {
          fecha,
          fecha_termino: termino || null,
          personas,
          alojan: pedido.alojan === true,
        },
        true,
      ),
    );
  }

  /** Revisa lo que juntó BelIA, y que ese día haya lugar. No guarda nada. */
  async preparar(
    companyId: number,
    pedido: Record<string, unknown>,
    mensajes: Mensaje[],
    puede: LoQueSePuede,
    telefono: string | null,
  ): Promise<{ datos: DatosDelEvento } | object> {
    const datos = eventoDe(pedido, mensajes, puede, hoyEnChile(), telefono);
    if ('problema' in datos) return datos;
    const lugar = await this.lugar.ver(companyId, delGrupo(datos), true);
    return lugar.hay === 'no' ? lugarParaBelia(lugar) : { datos };
  }

  guardar(
    companyId: number,
    chatId: number,
    mensajeId: number,
    datos: DatosDelEvento,
  ) {
    return this.repo.guardar(companyId, chatId, mensajeId, datos);
  }

  guardada(companyId: number, chatId: number) {
    return this.repo.delChat(companyId, chatId);
  }

  async paraBelia(
    companyId: number,
    chatId: number,
  ): Promise<CotizacionParaBelia | null> {
    const c = await this.repo.delChat(companyId, chatId);
    return c && cotizacionParaBelia(c);
  }

  // ---- Lo que ve el equipo ----

  /** Si esa persona ve y mueve las cotizaciones de ese tipo de cliente. */
  private async laVe(user: User, c: CotizacionDelChat): Promise<boolean> {
    return (
      (user.permisos ?? permisosDelCargo(user.role)).includes('cotizaciones') &&
      (await this.alcance.trabaja(
        user,
        c.tipo_cliente,
        c.cotizacion ?? undefined,
      ))
    );
  }

  async delChat(user: User, chatId: number) {
    const c = await this.repo.delChat(user.company_id, chatId);
    if (!c) return null;
    const ve = await this.laVe(user, c);
    const q = c.cotizacion;
    return {
      ...c,
      cotizacion_id: ve ? c.cotizacion_id : null,
      por_revisar: ve ? c.por_revisar : [],
      cotizacion: q && {
        numero: q.quotation_number,
        estado: q.quotation_status,
        total: ve ? Number(q.total_amount) || 0 : null,
      },
      se_puede: ve,
    };
  }

  /** Una persona aprieta un botón de la tarjeta. */
  async exigirQueLaVea(user: User, chatId: number, id: number) {
    const c = await this.repo.delChat(user.company_id, chatId);
    if (c?.id !== id)
      throw new ConflictException('Esa cotización ya no está en este chat.');
    if (!(await this.laVe(user, c)))
      throw new BadRequestException(
        'Tu cargo no trabaja las cotizaciones de este cliente.',
      );
  }

  /** La saca del chat: los datos sin cotizar, o la X de la que está por
   *  enviar (§93). La cotización sigue igual en Eventia; si ya le llegó por
   *  otro lado, Bela lo sigue sabiendo. */
  async descartar(user: User, chatId: number, id: number): Promise<boolean> {
    const c = await this.repo.delChat(user.company_id, chatId);
    if (c?.id !== id || (c.estado !== 'preparada' && c.estado !== 'lista'))
      return false;
    return this.repo.pasar(user.company_id, chatId, id, c.estado, {
      estado: yaSalio(c) ? 'enviada' : 'descartada',
      resuelta_por: user.id,
      resuelta_por_nombre: user.full_name,
    });
  }

  // ---- Crearla ----

  /** Crea la ficha y la arma. Lo que impide mandarla sola queda en
   *  `por_revisar`. Si no se pudo armar, igual queda el requerimiento. */
  async crear(
    quien: Quien,
    canal: Pick<Canal, 'tipo'>,
    chat: Conversacion,
    id: number,
  ): Promise<CotizacionDelChat> {
    if (soloEnsaya(canal))
      throw new BadRequestException(
        'Es un ensayo: aquí no se crea la cotización.',
      );
    const empresa = quien.company_id;
    const c = await this.repo.delChat(empresa, chat.id);
    const firma = {
      resuelta_por: quien.id,
      resuelta_por_nombre: quien.full_name,
    };
    if (
      c?.id !== id ||
      !(await this.repo.pasar(empresa, chat.id, id, 'preparada', {
        estado: 'armando',
        ...firma,
      }))
    )
      throw new ConflictException('Esa cotización ya la vio otra persona.');

    let creada: string | undefined;
    const porRevisar: string[] = [];
    try {
      const plan = await this.derechos.deEmpresa(empresa);
      const cliente = await this.clienteDe(empresa, chat, c, porRevisar);
      const dichos = await this.respuestas.valoresDichos(empresa, chat.id);
      const nueva = (await this.cotizaciones.create(
        {
          client_id: cliente,
          contact_name: ordenarPersona(c.nombre),
          event_type: c.tipo_evento,
          event_date: c.fecha,
          event_end_date: c.fecha_termino ?? undefined,
          people_count: c.adultos + c.ninos,
          children_count: c.ninos,
          observations: '',
          comentario_interno: [
            comentarioDelChat(c),
            ...(dichos.length
              ? [
                  `Ya se le informó por persona: ${dichos.map(pesos).join(' o ')}. Tiene que calzar con ese valor.`,
                ]
              : []),
          ].join('\n'),
          quotation_status: QuotationStatus.SOLICITADA,
          request_type: RequestType.REQUERIMIENTO,
          origen: ORIGEN[canal.tipo] ?? 'WhatsApp',
        },
        empresa,
        quien.id ?? undefined,
        plan,
      )) as { id: string };
      creada = nueva.id;
      // Desde aquí, si el motor se cae, la tarjeta ya lleva a la ficha.
      await this.repo.pasar(empresa, chat.id, id, 'armando', {
        estado: 'armando',
        cotizacion_id: creada,
      });
      porRevisar.push(
        ...(await this.armar(
          this.usuario(quien, plan.derechos),
          c,
          creada,
          dichos,
        )),
      );
    } catch (error) {
      this.logger.warn(`cotización del chat ${chat.id}: ${mensajeDe(error)}`);
      if (!creada) {
        await this.repo.pasar(empresa, chat.id, id, 'armando', {
          estado: 'preparada',
          ...firma,
        });
        throw error;
      }
      porRevisar.push(`No se pudo armar sola: ${mensajeDe(error)}`);
    }
    await this.repo.pasar(empresa, chat.id, id, 'armando', {
      estado: 'lista',
      por_revisar: [...new Set(porRevisar)],
      ...firma,
    });
    const lista = await this.repo.delChat(empresa, chat.id);
    if (!lista) throw new ConflictException('La cotización ya no existe.');
    return lista;
  }

  /** Quien arma y manda, como lo piden las piezas de Cotizaciones. */
  private usuario(quien: Quien, derechos: User['derechos']): User {
    return {
      email: '',
      role: UserRole.ADMINISTRADOR,
      ...quien,
      derechos,
    } as unknown as User;
  }

  /** El mismo cliente solo con el mismo correo y el mismo nombre: un correo
   *  ajeno no puede traer la ficha de otro a este chat. */
  private async clienteDe(
    empresa: number,
    chat: Conversacion,
    c: CotizacionDelChat,
    porRevisar: string[],
  ): Promise<string> {
    if (chat.client_id) {
      const suyo = await this.chats.cliente(chat.client_id, empresa);
      if (suyo) {
        await this.revisarTipo(empresa, suyo.client_type, porRevisar);
        return suyo.id;
      }
    }
    const nombre = c.grupo
      ? ordenarGrupo(c.grupo, c.tipo_cliente)
      : ordenarPersona(c.nombre);
    const parecidos = await this.clientes.coincidencias(
      {
        name: nombre,
        email: c.correo ?? undefined,
        phone: c.telefono ?? undefined,
      },
      empresa,
    );
    const mismo = parecidos.find(esElMismoCliente);
    // El puro dominio del correo dice algo solo si es de una institución.
    let otro: (typeof parecidos)[number] | undefined;
    if (!mismo)
      for (const p of parecidos)
        if (
          p.motivos.some((m) => m !== 'dominio') ||
          !(await this.loAtiendeBelia(empresa, p.tipo))
        ) {
          otro = p;
          break;
        }
    if (mismo) await this.revisarTipo(empresa, mismo.tipo, porRevisar);
    else if (otro)
      porRevisar.push(
        `Se parece a ${otro.nombre}${otro.cotizacion ? ` (cotización N° ${String(otro.cotizacion)})` : ''}: si es el mismo cliente, cámbialo en la ficha.`,
      );
    const suId =
      mismo?.cliente_id ??
      (
        (await this.clientes.create(
          {
            name: nombre,
            contact_person: c.nombre,
            client_type: c.tipo_cliente,
            ...(c.correo ? { email: c.correo } : {}),
            phone: c.telefono ?? '',
          },
          empresa,
        )) as { id: string }
      ).id;
    await this.chats.cambiar(chat.id, empresa, { client_id: suId });
    return suId;
  }

  /** Particulares y clubes de adulto mayor. */
  private async loAtiendeBelia(
    empresa: number,
    tipo: string | null | undefined,
  ): Promise<boolean> {
    const t = (tipo ?? '').trim().toLowerCase();
    return (
      t.includes('adulto mayor') ||
      (await this.alcance.particulares(empresa)).has(t)
    );
  }

  private async revisarTipo(
    empresa: number,
    tipo: string | null | undefined,
    porRevisar: string[],
  ) {
    if (!(await this.loAtiendeBelia(empresa, tipo)))
      porRevisar.push('Es cliente de una empresa o institución.');
  }

  /** La arma y dice por qué no debería salir sin que la mire una persona. */
  private async armar(
    user: User,
    c: CotizacionDelChat,
    id: string,
    dichos: number[],
  ): Promise<string[]> {
    const empresa = user.company_id;
    const hecha = await this.armador.generar(id, user, 'Desde el chat');
    const [{ data: q }, { data: fila }, lugar] = await Promise.all([
      this.guardadas.findOne(id),
      this.empresas.findOne(empresa),
      this.lugar.ver(empresa, { ...delGrupo(c), cotizacion_id: id }),
    ]);
    if (!q) throw new ConflictException('La cotización ya no existe.');
    const tope = Number(fila?.high_value_threshold) || 0;
    const { graves } = await this.revision.revisar(q, empresa);
    const porPersona = Math.round(
      hecha.total_amount / Math.max(1, c.adultos + c.ninos),
    );
    return [
      ...(dichos.length && !dichos.includes(porPersona)
        ? [
            `Se le dijo ${dichos.map(pesos).join(' o ')} por persona y da ${pesos(porPersona)}.`,
          ]
        : []),
      ...(tope && hecha.total_amount > tope
        ? [`Pasa de ${pesos(tope)}, ${ES_GRANDE}`]
        : []),
      ...lugar.notas,
      ...(c.fecha < enDias(hoyEnChile(), DIAS_PARA_PREPARARSE)
        ? ['El evento es en menos de 3 días.']
        : []),
      ...(Number(q.discount_percentage) || Number(q.discount_amount)
        ? ['Lleva un descuento.']
        : []),
      ...reparosDelPortero(q, 'por el chat'),
      ...graves,
      ...hecha.por_revisar,
    ];
  }

  // ---- Mandarla ----

  /** Manda el PDF por el chat. Devuelve por qué no salió, o null. */
  async enviar(
    quien: Quien,
    canal: Canal,
    chat: Conversacion,
    id: number,
  ): Promise<string | null> {
    const empresa = quien.company_id;
    if (!canal.activo)
      throw new BadRequestException('Este canal está desconectado.');
    const c = await this.repo.delChat(empresa, chat.id);
    if (c?.id !== id || c.estado !== 'lista' || !c.cotizacion_id)
      throw new ConflictException('Esa cotización ya no está por enviar.');
    // Como está ahora: el equipo la pudo corregir.
    const { data: q } = await this.guardadas.findOne(c.cotizacion_id);
    if (!q || q.company_id !== empresa || !c.cotizacion)
      throw new ConflictException('La cotización ya no existe.');
    const [{ graves }, lugar] = await Promise.all([
      this.revision.revisar(q, empresa),
      this.lugar.ver(empresa, {
        ...delGrupo(c),
        ...(q.event_date && {
          fecha: String(q.event_date).slice(0, 10),
          fecha_termino: q.event_end_date
            ? String(q.event_end_date).slice(0, 10)
            : null,
        }),
        personas: q.people_count ?? c.adultos + c.ninos,
        cotizacion_id: q.id,
      }),
    ]);
    if (lugar.hay === 'no')
      throw new BadRequestException(
        `No la mandé: no hay lugar para esa fecha. ${lugar.notas.join(' ')}`,
      );
    const problemas = [...reparosDelPortero(q, 'por el chat'), ...graves];
    if (q.request_type !== RequestType.COTIZACION)
      problemas.unshift('Todavía no está armada.');
    if (problemas.length)
      throw new BadRequestException(
        `Corrígela en su ficha antes de enviarla: ${problemas.join(' ')}`,
      );
    const firma = {
      resuelta_por: quien.id,
      resuelta_por_nombre: quien.full_name,
    };
    if (
      !(await this.repo.pasar(empresa, chat.id, id, 'lista', {
        estado: 'enviando',
        ...firma,
      }))
    )
      throw new ConflictException('Ya la está enviando otra persona.');

    let motivo: string | null;
    try {
      const { data: fila } = await this.empresas.findOne(empresa);
      const pdf = await this.envio.generarPdf(q.id);
      motivo = await this.salida.salir(
        canal,
        chat,
        avisoDeCotizacion(c, c.cotizacion, pctDeAbono(fila?.abono_reserva_pct)),
        quien.id ? { id: quien.id, full_name: quien.full_name } : null,
        {
          nombre: `Cotizacion_N${String(q.quotation_number)}_${marcaDesdeFila(fila ?? {}).nombre.replace(/[^\p{L}\p{N}]+/gu, '')}.pdf`,
          contenido: pdf,
        },
      );
    } catch (error) {
      await this.repo.pasar(empresa, chat.id, id, 'enviando', {
        estado: 'lista',
        ...firma,
      });
      throw error;
    }
    await this.repo.pasar(empresa, chat.id, id, 'enviando', {
      estado: motivo === null ? 'enviada' : 'lista',
      ...firma,
    });
    if (motivo === null) await this.dejarEnviada(quien, canal, q);
    return motivo;
  }

  /** Ya salió: esto nunca lanza. */
  private async dejarEnviada(quien: Quien, canal: Canal, q: Quotation) {
    // Un ensayo no la mueve: «Enviada» parte los correos de seguimiento.
    if (esSimulado(canal)) return;
    const nota = {
      quotation_id: q.id,
      note: `Cotización enviada por ${POR_DONDE[canal.tipo] ?? 'WhatsApp'}, con el PDF.`,
      tipo: TIPO_DE_NOTA[canal.tipo] ?? 'otro',
    };
    const user = this.usuario(quien, []);
    const proximo = trasEnviarla(q);
    await (
      quien.id
        ? this.bitacora.create(user, {
            ...nota,
            next_contact_date: proximo ?? undefined,
          })
        : this.bitacora.crearComoBelia(quien.company_id, {
            ...nota,
            next_contact_date: proximo,
          })
    ).catch((error: unknown) =>
      this.logger.warn(`sin la nota del envío: ${mensajeDe(error)}`),
    );
    await this.envio.marcarEnviada(q, user);
  }
}
