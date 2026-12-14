import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { CurrentUser } from 'src/auth';
import { Derecho } from 'src/auth/derecho.decorator';
import { Permiso } from 'src/auth/permiso.decorator';
import { Roles } from 'src/auth/roles.decorator';
import type { User } from 'src/users/entities/user.entity';
import { DEL_TARIFARIO } from '../cargos-del-tarifario';
import { BoletaDeAlohaDto, YaBoleteadaDto } from './boletas-de-aloha.dto';
import { BoletasDeAlohaService } from './boletas-de-aloha.service';

// «POR BOLETEAR» DESDE ALOHA (doc 26 §4). Las dos puertas son de «Boletas y
// facturas del tarifario» (`boletas`), como las demás boletas de recepción,
// y solo con el módulo propio `facturacion`. La empresa sale SIEMPRE de la
// sesión.
@Derecho('facturacion')
@Controller('facturacion/aloha')
export class BoletasDeAlohaController {
  constructor(
    private readonly aloha: BoletasDeAlohaService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(BoletasDeAlohaController.name);
  }

  @Permiso('boletas')
  @Get('por-boletear')
  @Roles(...DEL_TARIFARIO)
  porBoletear(@CurrentUser() user: User) {
    return this.aloha.porBoletear(user.company_id);
  }

  // §9.81: el teléfono del huésped para la fila sin correo.
  @Permiso('boletas')
  @Get('reservas/:reservaId/contacto')
  @Roles(...DEL_TARIFARIO)
  contacto(@Param('reservaId') reservaId: string, @CurrentUser() user: User) {
    return this.aloha.contacto(user.company_id, reservaId);
  }

  @Permiso('boletas')
  @Post('reservas/:reservaId/boleta')
  @Roles(...DEL_TARIFARIO)
  boletear(
    @Param('reservaId') reservaId: string,
    @Body() dto: BoletaDeAlohaDto,
    @CurrentUser() user: User,
  ) {
    this.logger.info(`POST /facturacion/aloha/reservas/${reservaId}/boleta`);
    return this.aloha.boletear(user, reservaId, dto);
  }

  // Doc 26 §4.2: «Ya está boleteada». El servicio no deja a recepción.
  @Permiso('boletas')
  @Post('reservas/:reservaId/ya-boleteada')
  @Roles(...DEL_TARIFARIO)
  yaBoleteada(
    @Param('reservaId') reservaId: string,
    @Body() dto: YaBoleteadaDto,
    @CurrentUser() user: User,
  ) {
    this.logger.info(
      `POST /facturacion/aloha/reservas/${reservaId}/ya-boleteada`,
    );
    return this.aloha.yaBoleteada(user, reservaId, dto?.monto);
  }
}
