import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
} from '@nestjs/common';
import { CurrentUser } from 'src/auth';
import { Derecho } from 'src/auth/derecho.decorator';
import { Permiso } from 'src/auth/permiso.decorator';
import { ADMIN_ONLY, Roles } from 'src/auth/roles.decorator';
import type { User } from 'src/users/entities/user.entity';
import { AvisosDto, TelefonoDeAvisosDto } from './avisos.dto';
import { AvisosService } from './avisos.service';

/** Los avisos al equipo por WhatsApp (doc 28 §46): los configura el
 *  administrador, como los canales. */
@Derecho('conversaciones')
@Roles(...ADMIN_ONLY)
@Permiso('conversaciones_canales')
@Controller('conversaciones/avisos')
export class AvisosController {
  constructor(private readonly avisos: AvisosService) {}

  @Get()
  ver(@CurrentUser() user: User) {
    return this.avisos.ver(user);
  }

  @Put()
  guardar(@Body() dto: AvisosDto, @CurrentUser() user: User) {
    return this.avisos.guardar(user, dto);
  }

  @Post('telefonos')
  agregar(@Body() dto: TelefonoDeAvisosDto, @CurrentUser() user: User) {
    return this.avisos.agregar(user, dto);
  }

  @Delete('telefonos/:id')
  quitar(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: User) {
    return this.avisos.quitar(user, id);
  }

  @Get('muestra')
  muestra(@CurrentUser() user: User) {
    return this.avisos.muestra(user);
  }

  @Post('ahora')
  ahora(@CurrentUser() user: User) {
    return this.avisos.mandarAhora(user);
  }
}
