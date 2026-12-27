import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { IsBoolean, IsOptional } from 'class-validator';
import { CurrentUser } from 'src/auth';
import { Derecho } from 'src/auth/derecho.decorator';
import { Permiso } from 'src/auth/permiso.decorator';
import { Roles } from 'src/auth/roles.decorator';
import { UserRole, type User } from 'src/users/entities/user.entity';
import { SeguimientoPorWhatsappService } from './seguimiento-por-whatsapp.service';

class EnviarSeguimientoDto {
  @IsOptional()
  @IsBoolean()
  tanda?: boolean;

  @IsOptional()
  @IsBoolean()
  otra_vez?: boolean;
}

/** El seguimiento de una cotización por WhatsApp (doc 28 §90). */
@Derecho('conversaciones')
@Roles(UserRole.RECEPCION, UserRole.VENDEDOR, UserRole.ADMINISTRADOR)
@Permiso('conversaciones')
@Controller('conversaciones/seguimiento')
export class SeguimientoPorWhatsappController {
  constructor(private readonly seguimiento: SeguimientoPorWhatsappService) {}

  @Get('pendientes')
  pendientes(@CurrentUser() user: User) {
    return this.seguimiento.pendientes(user);
  }

  @Post('revisar')
  revisar(@CurrentUser() user: User) {
    return this.seguimiento.revisar(user);
  }

  @Get(':id')
  ver(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: User) {
    return this.seguimiento.ver(user, id);
  }

  @Post(':id')
  enviar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EnviarSeguimientoDto,
    @CurrentUser() user: User,
  ) {
    return this.seguimiento.enviar(user, id, dto);
  }
}
