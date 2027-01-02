import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { CurrentUser } from 'src/auth';
import { Permiso } from 'src/auth/permiso.decorator';
import { Roles, SALES_AND_UP } from 'src/auth/roles.decorator';
import type { User } from 'src/users/entities/user.entity';
import { CuentaDelClienteService } from './cuenta-del-cliente.service';

// La tarjeta «Cuenta del cliente» de su ficha (doc 19 §9.97): la misma
// puerta que `GET /clients/:id/summary`, que ya muestra su saldo.
@Controller('clients/:clientId/cuenta')
export class CuentaDelClienteController {
  constructor(private readonly servicio: CuentaDelClienteService) {}

  @Roles(...SALES_AND_UP)
  @Permiso('clientes')
  @Get()
  de(
    @Param('clientId', ParseUUIDPipe) clientId: string,
    @CurrentUser() user: User,
  ) {
    return this.servicio.de(clientId, user);
  }
}
