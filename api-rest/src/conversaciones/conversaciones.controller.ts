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
import { DentroDe, Permiso } from 'src/auth/permiso.decorator';
import { ADMIN_ONLY, Roles } from 'src/auth/roles.decorator';
import { UserRole, type User } from 'src/users/entities/user.entity';
import {
  BandejaDto,
  CambiarEstadoDto,
  ConectarDto,
  PosponerDto,
  ResponderDto,
  RespuestaGuardadaDto,
} from './conversaciones.dto';
import { ConversacionesService } from './conversaciones.service';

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
  constructor(private readonly conversaciones: ConversacionesService) {}

  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Get()
  bandeja(@CurrentUser() user: User, @Query() q: BandejaDto) {
    return this.conversaciones.bandeja(user.company_id, {
      vista: q.vista ?? 'abiertas',
      orden: q.orden ?? 'nuevas',
      sinResponder: q.sin_responder === 'si',
    });
  }

  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Get('respuestas')
  respuestas(@CurrentUser() user: User) {
    return this.conversaciones.respuestas(user.company_id);
  }

  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Post('respuestas')
  crearRespuesta(@Body() dto: RespuestaGuardadaDto, @CurrentUser() user: User) {
    return this.conversaciones.guardarRespuesta(user, dto);
  }

  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Patch('respuestas/:id')
  cambiarRespuesta(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RespuestaGuardadaDto,
    @CurrentUser() user: User,
  ) {
    return this.conversaciones.guardarRespuesta(user, dto, id);
  }

  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Delete('respuestas/:id')
  borrarRespuesta(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: User,
  ) {
    return this.conversaciones.borrarRespuesta(id, user.company_id);
  }

  @Roles(...ADMIN_ONLY)
  @DentroDe('conversaciones')
  @Post('canales')
  conectar(@Body() dto: ConectarDto, @CurrentUser() user: User) {
    return this.conversaciones.conectar(user, dto.llave);
  }

  @Roles(...ADMIN_ONLY)
  @DentroDe('conversaciones')
  @Delete('canales/:id')
  desconectar(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: User,
  ) {
    return this.conversaciones.desconectar(id, user.company_id);
  }

  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Get(':id')
  chat(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: User) {
    return this.conversaciones.chat(id, user.company_id);
  }

  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Post(':id/leida')
  leida(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: User) {
    return this.conversaciones.leida(id, user.company_id);
  }

  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Post(':id/responder')
  responder(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ResponderDto,
    @CurrentUser() user: User,
  ) {
    return this.conversaciones.responder(id, user, dto.texto);
  }

  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Patch(':id/estado')
  estado(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CambiarEstadoDto,
    @CurrentUser() user: User,
  ) {
    return this.conversaciones.cambiarEstado(id, user.company_id, dto.estado);
  }

  @Roles(...ATIENDEN)
  @Permiso('conversaciones')
  @Patch(':id/posponer')
  posponer(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: PosponerDto,
    @CurrentUser() user: User,
  ) {
    return this.conversaciones.posponer(id, user.company_id, dto.hasta);
  }
}
