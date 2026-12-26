import { Controller, Param, ParseIntPipe, Post } from '@nestjs/common';
import { CurrentUser } from 'src/auth';
import { Derecho } from 'src/auth/derecho.decorator';
import { Exige, Permiso } from 'src/auth/permiso.decorator';
import { Roles } from 'src/auth/roles.decorator';
import { UserRole, type User } from 'src/users/entities/user.entity';
import { ConversacionesService } from '../conversaciones.service';
import { LateCheckoutService } from './late-checkout.service';

/** El late check-out que pidió un cliente: lo decide una persona (§79). */
@Derecho('conversaciones')
@Roles(UserRole.RECEPCION, UserRole.VENDEDOR, UserRole.ADMINISTRADOR)
@Permiso('conversaciones')
@Exige('conversaciones_reservar')
@Controller('conversaciones/:id/late-checkout/:cual')
export class LateCheckoutController {
  constructor(
    private readonly conversaciones: ConversacionesService,
    private readonly lates: LateCheckoutService,
  ) {}

  @Post('aceptar')
  async aceptar(
    @Param('id', ParseIntPipe) id: number,
    @Param('cual', ParseIntPipe) cual: number,
    @CurrentUser() user: User,
  ) {
    const { conversacion, canal } = await this.conversaciones.exigir(id, user);
    await this.lates.aceptar(user, canal, conversacion, cual);
    return { ok: true };
  }

  @Post('rechazar')
  async rechazar(
    @Param('id', ParseIntPipe) id: number,
    @Param('cual', ParseIntPipe) cual: number,
    @CurrentUser() user: User,
  ) {
    const { conversacion, canal } = await this.conversaciones.exigir(id, user);
    await this.lates.rechazar(user, canal, conversacion, cual);
    return { ok: true };
  }

  @Post('anular')
  async anular(
    @Param('id', ParseIntPipe) id: number,
    @Param('cual', ParseIntPipe) cual: number,
    @CurrentUser() user: User,
  ) {
    await this.conversaciones.exigir(id, user);
    await this.lates.anular(user, id, cual);
    return { ok: true };
  }
}
