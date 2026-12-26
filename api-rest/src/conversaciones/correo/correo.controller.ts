import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
} from '@nestjs/common';
import { IsIn } from 'class-validator';
import { CurrentUser } from 'src/auth';
import { Derecho } from 'src/auth/derecho.decorator';
import { Permiso } from 'src/auth/permiso.decorator';
import { ADMIN_ONLY, Roles } from 'src/auth/roles.decorator';
import { UserRole, type User } from 'src/users/entities/user.entity';
import { BUZONES } from './correo-del-chat.service';
import { CorreoService } from './correo.service';

class ConectarCorreoDto {
  @IsIn(BUZONES)
  buzon: string;
}

/** El correo en Conversaciones (doc 28 §78). */
@Derecho('conversaciones')
@Controller('conversaciones/correo')
export class CorreoController {
  constructor(private readonly correo: CorreoService) {}

  /** Los buzones que se pueden conectar. */
  @Roles(...ADMIN_ONLY)
  @Permiso('conversaciones_canales')
  @Get('buzones')
  buzones(@CurrentUser() user: User) {
    return this.correo.buzones(user);
  }

  @Roles(...ADMIN_ONLY)
  @Permiso('conversaciones_canales')
  @Post('conectar')
  conectar(@Body() dto: ConectarCorreoDto, @CurrentUser() user: User) {
    return this.correo.conectar(user, dto.buzon);
  }

  @Roles(...ADMIN_ONLY)
  @Permiso('conversaciones_canales')
  @Post('desconectar')
  desconectar(@Body() dto: ConectarCorreoDto, @CurrentUser() user: User) {
    return this.correo.desconectar(user, dto.buzon);
  }

  /** Lo que el filtro dejó en el buzón, y por qué. */
  @Roles(...ADMIN_ONLY)
  @Permiso('conversaciones_canales')
  @Get('canales/:id/afuera')
  afuera(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: User) {
    return this.correo.afuera(id, user);
  }

  @Roles(UserRole.RECEPCION, UserRole.VENDEDOR, UserRole.ADMINISTRADOR)
  @Permiso('conversaciones')
  @Get('chats/:id/mensajes/:mensaje')
  completo(
    @Param('id', ParseIntPipe) id: number,
    @Param('mensaje', ParseIntPipe) mensaje: number,
    @CurrentUser() user: User,
  ) {
    return this.correo.completo(id, mensaje, user);
  }
}
