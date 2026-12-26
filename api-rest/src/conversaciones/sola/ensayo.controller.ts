import { Body, Controller, Param, ParseIntPipe, Post } from '@nestjs/common';
import { IsIn, IsString, MaxLength, MinLength } from 'class-validator';
import { CurrentUser } from 'src/auth';
import { Derecho } from 'src/auth/derecho.decorator';
import { Permiso } from 'src/auth/permiso.decorator';
import { ADMIN_ONLY, Roles } from 'src/auth/roles.decorator';
import type { User } from 'src/users/entities/user.entity';
import { EnsayoService, type QueSimula } from './ensayo.service';

class MensajeDeEnsayoDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  texto: string;
}

class SimularDto {
  @IsIn(['pagar', 'pagar_late', 'vencer', 'silencio'])
  que: QueSimula;
}

/** Escribirle a BelIA como si fuera un cliente (doc 28 §26 y §44). Es parte
 *  de enseñarle: solo el súper administrador. */
@Derecho('conversaciones')
@Roles(...ADMIN_ONLY)
@Permiso('belia_ensenar')
@Controller('conversaciones/ensayo')
export class EnsayoController {
  constructor(private readonly ensayo: EnsayoService) {}

  @Post()
  nuevo(@CurrentUser() user: User) {
    return this.ensayo.nuevo(user);
  }

  @Post(':id/mensaje')
  escribir(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: MensajeDeEnsayoDto,
    @CurrentUser() user: User,
  ) {
    return this.ensayo.escribir(user, id, dto.texto);
  }

  @Post(':id/simular')
  simular(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SimularDto,
    @CurrentUser() user: User,
  ) {
    return this.ensayo.simular(user, id, dto.que);
  }
}
