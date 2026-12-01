import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { CurrentUser } from 'src/auth';
import { Permiso } from 'src/auth/permiso.decorator';
import { OPERATIONS_AND_UP, Roles } from 'src/auth/roles.decorator';
import type { User } from 'src/users/entities/user.entity';
import { CerrarCabanasDto } from './cierres.dto';
import { CierresDeCabanasService } from './cierres.service';

// CERRAR CABAÑAS EN ALOHA (doc 26 §5.4). Las mismas manos que guardan el
// plan de pagos al aceptar (operaciones y el administrador, sección
// Post-Venta). La empresa sale SIEMPRE de la sesión.
@Controller('aloha/cierres')
export class CierresDeCabanasController {
  constructor(
    private readonly cierres: CierresDeCabanasService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(CierresDeCabanasController.name);
  }

  @Permiso('postventa')
  @Get('libres')
  @Roles(...OPERATIONS_AND_UP)
  libres(
    @Query('llegada') llegada: string,
    @Query('salida') salida: string,
    @CurrentUser() user: User,
  ) {
    return this.cierres.libres(user, llegada, salida);
  }

  @Permiso('postventa')
  @Get(':quotationId/resumen')
  @Roles(...OPERATIONS_AND_UP)
  resumen(
    @Param('quotationId', ParseUUIDPipe) quotationId: string,
    @CurrentUser() user: User,
  ) {
    return this.cierres.resumen(user, quotationId);
  }

  @Permiso('postventa')
  @Get(':quotationId')
  @Roles(...OPERATIONS_AND_UP)
  ver(
    @Param('quotationId', ParseUUIDPipe) quotationId: string,
    @CurrentUser() user: User,
  ) {
    return this.cierres.ver(user, quotationId);
  }

  @Permiso('postventa')
  @Post(':quotationId')
  @Roles(...OPERATIONS_AND_UP)
  cerrar(
    @Param('quotationId', ParseUUIDPipe) quotationId: string,
    @Body() dto: CerrarCabanasDto,
    @CurrentUser() user: User,
  ) {
    this.logger.info(`POST /aloha/cierres/${quotationId}`);
    return this.cierres.cerrar(user, quotationId, dto);
  }

  @Permiso('postventa')
  @Delete(':quotationId')
  @Roles(...OPERATIONS_AND_UP)
  deshacer(
    @Param('quotationId', ParseUUIDPipe) quotationId: string,
    @CurrentUser() user: User,
  ) {
    this.logger.info(`DELETE /aloha/cierres/${quotationId}`);
    return this.cierres.deshacer(user, quotationId);
  }
}
