import {
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { CurrentUser } from 'src/auth';
import { Permiso } from 'src/auth/permiso.decorator';
import { ADMIN_ONLY, Roles } from 'src/auth/roles.decorator';
import { AlcanceDeRecepcion } from 'src/clients/alcance-de-recepcion';
import type { User } from 'src/users/entities/user.entity';
import { OperativoRepository } from './operativo.repository';

// EL DASHBOARD OPERATIVO (30-11-2026; mapa 13 §9). Su propio interruptor,
// «Dashboard operativo» (`dashboard_operativo`), de fábrica solo el
// administrador, como el resto del Dashboard: Felipe lo prende a otro cargo
// en Permisos por cargo. Lo que ve cada uno sigue los tipos de cliente de
// su cargo (doc 22 §9.8).
@Roles(...ADMIN_ONLY)
@Permiso('dashboard_operativo')
@Controller('analytics/operativo')
export class OperativoController {
  constructor(
    private readonly repo: OperativoRepository,
    private readonly alcance: AlcanceDeRecepcion,
  ) {}

  @Get()
  panel(@CurrentUser() user: User) {
    return this.repo.panel(user.company_id, (filas, deQue) =>
      this.alcance.soloLasQueVe(user, filas, deQue),
    );
  }

  @Post('coordinado/:quotationId/:supplierId')
  async marcar(
    @CurrentUser() user: User,
    @Param('quotationId', ParseUUIDPipe) quotationId: string,
    @Param('supplierId', ParseIntPipe) supplierId: number,
  ) {
    await this.alcance.exigirQueLaVea(user, quotationId);
    return this.repo.marcar(user.company_id, quotationId, supplierId, {
      id: user.id,
      nombre: user.full_name ?? null,
    });
  }

  @Delete('coordinado/:quotationId/:supplierId')
  async desmarcar(
    @CurrentUser() user: User,
    @Param('quotationId', ParseUUIDPipe) quotationId: string,
    @Param('supplierId', ParseIntPipe) supplierId: number,
  ) {
    await this.alcance.exigirQueLaVea(user, quotationId);
    return this.repo.desmarcar(user.company_id, quotationId, supplierId);
  }
}
