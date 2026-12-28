import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { esCanal } from 'src/aloha/canales';
import { ConectorDeAlohaService } from 'src/aloha/conector/conector.service';
import { CurrentUser } from 'src/auth';
import { Derecho } from 'src/auth/derecho.decorator';
import { Permiso } from 'src/auth/permiso.decorator';
import { ADMIN_ONLY, Roles } from 'src/auth/roles.decorator';
import type { User } from 'src/users/entities/user.entity';
import { DEL_TARIFARIO } from '../cargos-del-tarifario';
import {
  MarcarTarjetaDto,
  QuienCobraDto,
  RegistrarPagoDto,
  SinCobroDto,
} from './cobros.dto';
import { CobrosService } from './cobros.service';

// EL COBRO DE LAS CABAÑAS (doc 26 §7). Registrar es de quien vende con el
// tarifario (`boletas`, como «Cabañas»); decir quién cobra cada canal y
// conectar Aloha, de quien revisa los cierres (`caja_revision`).
@Derecho('facturacion')
@Controller('facturacion/aloha/cobros')
export class CobrosController {
  constructor(
    private readonly cobros: CobrosService,
    private readonly conector: ConectorDeAlohaService,
  ) {}

  @Permiso('boletas')
  @Get()
  @Roles(...DEL_TARIFARIO)
  lista(@CurrentUser() user: User) {
    return this.cobros.lista(user);
  }

  @Permiso('boletas')
  @Post('reservas/:reservaId/pagos')
  @Roles(...DEL_TARIFARIO)
  registrar(
    @Param('reservaId') reservaId: string,
    @Body() dto: RegistrarPagoDto,
    @CurrentUser() user: User,
  ) {
    return this.cobros.registrar(user, reservaId, dto);
  }

  @Permiso('boletas')
  @Post('reservas/:reservaId/sin-cobro')
  @Roles(...DEL_TARIFARIO)
  sinCobro(
    @Param('reservaId') reservaId: string,
    @Body() dto: SinCobroDto,
    @CurrentUser() user: User,
  ) {
    return this.cobros.sinCobro(user, reservaId, dto.canal);
  }

  @Permiso('boletas')
  @Delete('reservas/:reservaId/sin-cobro')
  @Roles(...DEL_TARIFARIO)
  volverAPendiente(
    @Param('reservaId') reservaId: string,
    @CurrentUser() user: User,
  ) {
    return this.cobros.volverAPendiente(user, reservaId);
  }

  @Permiso('boletas')
  @Delete('pagos/:pagoId')
  @Roles(...DEL_TARIFARIO)
  quitar(
    @Param('pagoId', ParseIntPipe) pagoId: number,
    @CurrentUser() user: User,
  ) {
    return this.cobros.quitar(user, pagoId);
  }

  /** §7.5: débito o crédito de un pago que entró solo desde Aloha. */
  @Permiso('boletas')
  @Patch('pagos/:pagoId/tarjeta')
  @Roles(...DEL_TARIFARIO)
  marcarTarjeta(
    @Param('pagoId', ParseIntPipe) pagoId: number,
    @Body() dto: MarcarTarjetaDto,
    @CurrentUser() user: User,
  ) {
    return this.cobros.marcarTarjeta(user, pagoId, dto.medio);
  }

  @Permiso('caja_revision')
  @Put('canales/:canal')
  @Roles(...ADMIN_ONLY)
  quienCobra(
    @Param('canal') canal: string,
    @Body() dto: QuienCobraDto,
    @CurrentUser() user: User,
  ) {
    if (!esCanal(canal)) throw new BadRequestException('Ese canal no existe');
    return this.cobros.quienCobra(user, canal, dto.quien ?? null);
  }

  @Permiso('caja_revision')
  @Get('conexion')
  @Roles(...ADMIN_ONLY)
  conexion(@CurrentUser() user: User) {
    return this.conector.estado(user.company_id);
  }

  @Permiso('caja_revision')
  @Post('conexion')
  @Roles(...ADMIN_ONLY)
  conectar(@CurrentUser() user: User) {
    return this.conector.iniciar(user);
  }
}
