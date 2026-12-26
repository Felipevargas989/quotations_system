import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from 'src/auth';
import { Derecho } from 'src/auth/derecho.decorator';
import { Exige, Permiso } from 'src/auth/permiso.decorator';
import { ADMIN_ONLY, Roles } from 'src/auth/roles.decorator';
import { UserRole, type User } from 'src/users/entities/user.entity';
import {
  AsignarDto,
  BandejaDto,
  CambiarEstadoDto,
  ClienteDelChatDto,
  ConectarDto,
  ConectarWhatsappDto,
  ConfigurarCanalDto,
  NotaDto,
  PosponerDto,
  ResponderDto,
  RespuestaGuardadaDto,
} from './conversaciones.dto';
import { ConversacionesService } from './conversaciones.service';
import { RespuestasGuardadas } from './respuestas-guardadas.service';

// LA BANDEJA (doc 28 §5.4). De fábrica: recepción, vendedores y el
// administrador. Conectar un canal, solo el administrador.
const ATIENDEN = [
  UserRole.RECEPCION,
  UserRole.VENDEDOR,
  UserRole.ADMINISTRADOR,
];

@Derecho('conversaciones')
@Controller('conversaciones')
export class ConversacionesController {
  constructor(
    private readonly conversaciones: ConversacionesService,
    private readonly guardadas: RespuestasGuardadas,
  ) {}

  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Get()
  bandeja(@CurrentUser() user: User, @Query() q: BandejaDto) {
    return this.conversaciones.bandeja(user, {
      vista: q.vista ?? 'abiertas',
      orden: q.orden ?? 'nuevas',
      sinResponder: q.sin_responder === 'si',
      espera: q.espera,
      de: q.de ?? 'todos',
      etiqueta: q.etiqueta,
    });
  }

  // El número del menú.
  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Get('sin-responder')
  sinResponder(@CurrentUser() user: User) {
    return this.conversaciones.sinResponder(user);
  }

  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Get('equipo')
  equipoDeLaBandeja(@CurrentUser() user: User) {
    return this.conversaciones.equipoDeLaBandeja(user);
  }

  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Get('respuestas')
  respuestas(@CurrentUser() user: User) {
    return this.guardadas.todas(user.company_id);
  }

  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Post('respuestas')
  crearRespuesta(@Body() dto: RespuestaGuardadaDto, @CurrentUser() user: User) {
    return this.guardadas.guardar(user, dto);
  }

  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Patch('respuestas/:id')
  cambiarRespuesta(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RespuestaGuardadaDto,
    @CurrentUser() user: User,
  ) {
    return this.guardadas.guardar(user, dto, id);
  }

  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Delete('respuestas/:id')
  borrarRespuesta(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: User,
  ) {
    return this.guardadas.borrar(user, id);
  }

  @Roles(...ADMIN_ONLY)
  @Permiso('conversaciones_canales')
  @Post('canales')
  conectar(@Body() dto: ConectarDto, @CurrentUser() user: User) {
    return this.conversaciones.conectar(user, dto.llave);
  }

  @Roles(...ADMIN_ONLY)
  @Permiso('conversaciones_canales')
  @Post('canales/whatsapp')
  conectarWhatsapp(
    @Body() dto: ConectarWhatsappDto,
    @CurrentUser() user: User,
  ) {
    return this.conversaciones.conectarWhatsapp(user, dto);
  }

  @Roles(...ADMIN_ONLY)
  @Permiso('conversaciones_canales')
  @Patch('canales/:id')
  configurar(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ConfigurarCanalDto,
    @CurrentUser() user: User,
  ) {
    return this.conversaciones.configurar(id, user, dto);
  }

  @Roles(...ADMIN_ONLY)
  @Permiso('conversaciones_canales')
  @Delete('canales/:id')
  desconectar(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: User,
  ) {
    return this.conversaciones.desconectar(id, user);
  }

  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Get(':id')
  chat(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: User) {
    return this.conversaciones.chat(id, user);
  }

  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Get(':id/equipo')
  equipo(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: User) {
    return this.conversaciones.equipo(id, user);
  }

  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Patch(':id/asignar')
  asignar(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AsignarDto,
    @CurrentUser() user: User,
  ) {
    return this.conversaciones.asignar(id, user, dto.persona);
  }

  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Post(':id/notas')
  anotar(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: NotaDto,
    @CurrentUser() user: User,
  ) {
    return this.conversaciones.anotar(id, user, dto.texto);
  }

  // El cliente reconocido, sus cotizaciones y sus otros chats (§16).
  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Get(':id/cliente')
  cliente(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: User) {
    return this.conversaciones.cliente(id, user);
  }

  /** Sus reservas de cabaña en Aloha (§36). Null: la empresa no usa Aloha. */
  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Get(':id/cabanas')
  async cabanas(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: User,
  ) {
    return { reservas: await this.conversaciones.cabanasDelCliente(id, user) };
  }

  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Patch(':id/cliente')
  enlazarCliente(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ClienteDelChatDto,
    @CurrentUser() user: User,
  ) {
    return this.conversaciones.enlazarCliente(id, user, dto.cliente);
  }

  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Get(':id/archivos/:mensaje/:cual')
  archivo(
    @Param('id', ParseIntPipe) id: number,
    @Param('mensaje', ParseIntPipe) mensaje: number,
    @Param('cual', ParseIntPipe) cual: number,
    @CurrentUser() user: User,
  ) {
    return this.conversaciones.archivo(id, user, mensaje, cual);
  }

  // Avisa a los demás que se está respondiendo.
  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Post(':id/escribiendo')
  escribiendo(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: User,
  ) {
    return this.conversaciones.escribiendo(id, user);
  }

  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Post(':id/leida')
  leida(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: User) {
    return this.conversaciones.leida(id, user);
  }

  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Post(':id/responder')
  responder(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ResponderDto,
    @CurrentUser() user: User,
  ) {
    return this.conversaciones.responder(
      id,
      user,
      dto.texto,
      dto.sugerencia,
      dto.respuesta,
      dto.archivo,
    );
  }

  // Lo que BelIA respondería (§18). Es POST: si no existe, la escribe.
  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Post(':id/sugerencia')
  sugerencia(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: User) {
    return this.conversaciones.sugerencia(id, user);
  }

  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Patch(':id/sugerencia/:cual/descartar')
  descartarSugerencia(
    @Param('id', ParseIntPipe) id: number,
    @Param('cual', ParseIntPipe) cual: number,
    @CurrentUser() user: User,
  ) {
    return this.conversaciones.descartarSugerencia(id, user, cual);
  }

  // Aprueba la reserva que dejó lista BelIA: la crea en Aloha (§22).
  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Exige('conversaciones_reservar')
  @Post(':id/reserva/:cual')
  reservar(
    @Param('id', ParseIntPipe) id: number,
    @Param('cual', ParseIntPipe) cual: number,
    @CurrentUser() user: User,
  ) {
    return this.conversaciones.reservar(id, user, cual);
  }

  // Le manda al cliente el link de esa reserva, si no le llegó (§23).
  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Exige('conversaciones_reservar')
  @Post(':id/reserva/:cual/link')
  mandarLink(
    @Param('id', ParseIntPipe) id: number,
    @Param('cual', ParseIntPipe) cual: number,
    @CurrentUser() user: User,
  ) {
    return this.conversaciones.mandarLink(id, user, cual);
  }

  // Cancela en Aloha la que no se pagó (§23).
  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Exige('conversaciones_reservar')
  @Post(':id/reserva/:cual/liberar')
  liberarReserva(
    @Param('id', ParseIntPipe) id: number,
    @Param('cual', ParseIntPipe) cual: number,
    @CurrentUser() user: User,
  ) {
    return this.conversaciones.liberarReserva(id, user, cual);
  }

  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Patch(':id/reserva/:cual/descartar')
  descartarReserva(
    @Param('id', ParseIntPipe) id: number,
    @Param('cual', ParseIntPipe) cual: number,
    @CurrentUser() user: User,
  ) {
    return this.conversaciones.descartarReserva(id, user, cual);
  }

  // Crea y arma la cotización con lo que juntó BelIA (§32).
  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Post(':id/cotizacion/:cual')
  crearCotizacion(
    @Param('id', ParseIntPipe) id: number,
    @Param('cual', ParseIntPipe) cual: number,
    @CurrentUser() user: User,
  ) {
    return this.conversaciones.crearCotizacion(id, user, cual);
  }

  // Manda su PDF por el chat (§32).
  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Post(':id/cotizacion/:cual/enviar')
  enviarCotizacion(
    @Param('id', ParseIntPipe) id: number,
    @Param('cual', ParseIntPipe) cual: number,
    @CurrentUser() user: User,
  ) {
    return this.conversaciones.enviarCotizacion(id, user, cual);
  }

  // Descarta los datos sin crear nada (§32).
  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Patch(':id/cotizacion/:cual/descartar')
  descartarCotizacion(
    @Param('id', ParseIntPipe) id: number,
    @Param('cual', ParseIntPipe) cual: number,
    @CurrentUser() user: User,
  ) {
    return this.conversaciones.descartarCotizacion(id, user, cual);
  }

  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Patch(':id/estado')
  estado(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CambiarEstadoDto,
    @CurrentUser() user: User,
  ) {
    return this.conversaciones.cambiarEstado(id, user, dto.estado, dto.motivo);
  }

  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Patch(':id/posponer')
  posponer(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: PosponerDto,
    @CurrentUser() user: User,
  ) {
    return this.conversaciones.posponer(id, user, dto.hasta);
  }
}
