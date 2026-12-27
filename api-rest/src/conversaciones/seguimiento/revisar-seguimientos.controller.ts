import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { CurrentUser } from 'src/auth';
import { Derecho } from 'src/auth/derecho.decorator';
import { Permiso } from 'src/auth/permiso.decorator';
import { Roles } from 'src/auth/roles.decorator';
import { UserRole, type User } from 'src/users/entities/user.entity';
import { RevisarSeguimientosService } from './revisar-seguimientos.service';

class CorreoRevisadoDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(8000)
  texto: string;

  @IsString()
  @MaxLength(300)
  asunto: string;

  /** El correo sobre el que se contesta; sin él, va uno nuevo. */
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  sobre: string | null = null;

  @IsString()
  @MaxLength(2000)
  nota: string;

  @IsString()
  @MaxLength(2000)
  resumen: string;
}

/** La ventana de «Generar seguimientos» (doc 28 §91). */
@Derecho('seguimiento_con_ia')
@Roles(UserRole.RECEPCION, UserRole.VENDEDOR, UserRole.ADMINISTRADOR)
@Permiso('conversaciones')
@Controller('conversaciones/seguimientos')
export class RevisarSeguimientosController {
  constructor(private readonly seguimientos: RevisarSeguimientosService) {}

  @Get()
  lista(@CurrentUser() user: User) {
    return this.seguimientos.lista(user);
  }

  @Post(':id/escribir')
  escribir(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: User) {
    return this.seguimientos.escribir(user, id);
  }

  @Post(':id/correo')
  porCorreo(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CorreoRevisadoDto,
    @CurrentUser() user: User,
  ) {
    return this.seguimientos.porCorreo(user, id, dto);
  }

  @Post(':id/whatsapp')
  porWhatsapp(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ) {
    return this.seguimientos.porWhatsapp(user, id);
  }
}
