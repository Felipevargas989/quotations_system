import { Module } from '@nestjs/common';
import { AlohaModule } from 'src/aloha/aloha.module';
import { CerebroModule } from 'src/cerebro/cerebro.module';
import { ClientsModule } from 'src/clients/clients.module';
import { CompaniesModule } from 'src/companies/companies.module';
import { PaymentsModule } from 'src/payments/payments.module';
import { QuotationFollowupsModule } from 'src/quotation-followups/quotation-followups.module';
import { QuotationsModule } from 'src/quotations/quotations.module';
import { StorageModule } from 'src/storage/storage.module';
import { ArchivosDelChat } from './archivos.service';
import { AvisosCronService } from './avisos/avisos-cron.service';
import { AvisosController } from './avisos/avisos.controller';
import { AvisosRepository } from './avisos/avisos.repository';
import { AvisosService } from './avisos/avisos.service';
import { PorResolver } from './avisos/por-resolver.service';
import { CabanasDelCliente } from './cabanas-del-cliente.service';
import { CierraSolaRepository } from './cierre/cierra-sola.repository';
import { CierraSolaService } from './cierre/cierra-sola.service';
import { SigueLibreService } from './cierre/sigue-libre.service';
import { ClienteDelChat } from './cliente-del-chat.service';
import { ConversacionesController } from './conversaciones.controller';
import { ConversacionesRepository } from './conversaciones.repository';
import { ConversacionesService } from './conversaciones.service';
import { CorreoDelChat } from './correo/correo-del-chat.service';
import { CorreoController } from './correo/correo.controller';
import { CorreoRepository } from './correo/correo.repository';
import { CorreoService } from './correo/correo.service';
import { HiloAlChat } from './correo/hilo-al-chat.service';
import { LectorDeCorreo } from './correo/lector-de-correo.service';
import {
  CorreoParaLaRutina,
  CorreoParaLaRutinaController,
} from './correo/para-la-rutina';
import { CotizacionesDelChatRepository } from './cotizaciones/cotizaciones-del-chat.repository';
import { CotizacionesDelChatService } from './cotizaciones/cotizaciones-del-chat.service';
import { HayLugarService } from './cotizaciones/hay-lugar.service';
import { EnsenarController } from './ensenar/ensenar.controller';
import { EnsenarService } from './ensenar/ensenar.service';
import { MetaClient } from './meta/meta.client';
import { MetaController } from './meta/meta.controller';
import { NuevoChatController } from './nuevo-chat/nuevo-chat.controller';
import { NuevoChatService } from './nuevo-chat/nuevo-chat.service';
import { LateCheckoutController } from './reservas/late-checkout.controller';
import { LateCheckoutRepository } from './reservas/late-checkout.repository';
import { LateCheckoutService } from './reservas/late-checkout.service';
import { PagoDeLaReservaService } from './reservas/pago-de-la-reserva.service';
import { ReservasDelChatService } from './reservas/reservas-del-chat.service';
import { ReservasDelChatRepository } from './reservas/reservas.repository';
import { RespuestasGuardadas } from './respuestas-guardadas.service';
import { SalidaDelChat } from './salida.service';
import { ChatsDeLaCotizacionController } from './seguimiento/chats-de-la-cotizacion.controller';
import { ChatsDeLaCotizacionRepository } from './seguimiento/chats-de-la-cotizacion.repository';
import { ChatsDeLaCotizacionService } from './seguimiento/chats-de-la-cotizacion.service';
import { LoQueContestoService } from './seguimiento/lo-que-contesto.service';
import { RevisarSeguimientosController } from './seguimiento/revisar-seguimientos.controller';
import { RevisarSeguimientosService } from './seguimiento/revisar-seguimientos.service';
import { SeguimientoPorWhatsappController } from './seguimiento/seguimiento-por-whatsapp.controller';
import { SeguimientoPorWhatsappService } from './seguimiento/seguimiento-por-whatsapp.service';
import { SeguimientoPorWhatsappRepository } from './seguimiento/seguimiento.repository';
import { AQuienPasa } from './sola/a-quien-pasa';
import { AtiendeSolaService } from './sola/atiende-sola.service';
import { EnsayoController } from './sola/ensayo.controller';
import { EnsayoService } from './sola/ensayo.service';
import { SigueLaPersona } from './sola/sigue-la-persona.service';
import { SugerenciasRepository } from './sugerencias/sugerencias.repository';
import { SugerenciasService } from './sugerencias/sugerencias.service';

/** La bandeja de los canales de afuera (doc 28). */
@Module({
  imports: [
    AlohaModule,
    CerebroModule,
    ClientsModule,
    CompaniesModule,
    PaymentsModule,
    QuotationFollowupsModule,
    QuotationsModule,
    StorageModule,
  ],
  // Van primero: `conversaciones/meta`, `/ensayo`, `/ensenar`, `/avisos`, `/nuevo`, `/seguimiento`,
  // `/seguimientos`, `/de-la-cotizacion` y `/correo`
  // no deben caer en `:id`.
  controllers: [
    MetaController,
    EnsayoController,
    EnsenarController,
    AvisosController,
    NuevoChatController,
    SeguimientoPorWhatsappController,
    RevisarSeguimientosController,
    ChatsDeLaCotizacionController,
    CorreoController,
    CorreoParaLaRutinaController,
    LateCheckoutController,
    ConversacionesController,
  ],
  providers: [
    ConversacionesService,
    ConversacionesRepository,
    MetaClient,
    ArchivosDelChat,
    ClienteDelChat,
    CabanasDelCliente,
    // Los textos que se repiten, con su PDF (doc 28 §41).
    RespuestasGuardadas,
    // Lo que sale por cada canal, con o sin un PDF.
    SalidaDelChat,
    // El correo como canal (doc 28 §78).
    CorreoRepository,
    CorreoDelChat,
    CorreoService,
    LectorDeCorreo,
    CorreoParaLaRutina,
    // Escribir primero, con una plantilla (doc 28 §63).
    NuevoChatService,
    // El seguimiento de una cotización por WhatsApp (doc 28 §90).
    SeguimientoPorWhatsappService,
    SeguimientoPorWhatsappRepository,
    // «Generar seguimientos»: revisar y enviar (doc 28 §91).
    RevisarSeguimientosService,
    // Sus chats, dentro de la cotización (doc 28 §98).
    ChatsDeLaCotizacionService,
    ChatsDeLaCotizacionRepository,
    HiloAlChat,
    // La respuesta que sugiere BelIA (doc 28 §18).
    SugerenciasService,
    SugerenciasRepository,
    // La reserva que ella deja lista (doc 28 §22).
    ReservasDelChatService,
    ReservasDelChatRepository,
    // Su link de pago y el plazo para pagarlo (doc 28 §23 y §35).
    PagoDeLaReservaService,
    // Quedarse más tarde en la cabaña, pagado por link (doc 28 §79).
    LateCheckoutService,
    LateCheckoutRepository,
    // La cotización de un evento, desde el chat (doc 28 §32).
    CotizacionesDelChatService,
    CotizacionesDelChatRepository,
    HayLugarService,
    // Contesta, reserva y cotiza sola (doc 28 §26 y §31).
    AtiendeSolaService,
    SigueLaPersona,
    AQuienPasa,
    EnsayoService,
    // Recuerda una vez y cierra lo que quedó quieto (doc 28 §51).
    CierraSolaService,
    SigueLibreService,
    CierraSolaRepository,
    // Su respuesta mueve el próximo seguimiento (doc 28 §92).
    LoQueContestoService,
    // Lo que Felipe le enseña para los clientes (doc 28 §43).
    EnsenarService,
    // Los avisos al WhatsApp del equipo (doc 28 §46).
    AvisosService,
    AvisosRepository,
    AvisosCronService,
    PorResolver,
  ],
})
export class ConversacionesModule {}
