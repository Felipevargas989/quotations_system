import { Body, Controller, Get, Post } from '@nestjs/common';
import { IsInt, IsString, MaxLength, MinLength } from 'class-validator';
import { CurrentUser } from 'src/auth';
import { Derecho } from 'src/auth/derecho.decorator';
import { Permiso } from 'src/auth/permiso.decorator';
import { Roles } from 'src/auth/roles.decorator';
import { UserRole, type User } from 'src/users/entities/user.entity';
import { NuevoChatService } from './nuevo-chat.service';

class EscribirPrimeroDto {
  @IsInt()
  canal: number;

  @IsString()
  @MaxLength(30)
  telefono: string;

  @IsString()
  @MinLength(1)
  @MaxLength(60)
  nombre: string;

  @IsString()
  @MaxLength(60)
  plantilla: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  tema: string;
}

/** Escribirle primero a alguien por WhatsApp (doc 28 §63). */
@Derecho('conversaciones')
@Roles(UserRole.RECEPCION, UserRole.VENDEDOR, UserRole.ADMINISTRADOR)
@Permiso('conversaciones')
@Controller('conversaciones/nuevo')
export class NuevoChatController {
  constructor(private readonly nuevo: NuevoChatService) {}

  @Get()
  opciones(@CurrentUser() user: User) {
    return this.nuevo.opciones(user);
  }

  @Post()
  escribir(@Body() dto: EscribirPrimeroDto, @CurrentUser() user: User) {
    return this.nuevo.escribir(user, dto);
  }
}
