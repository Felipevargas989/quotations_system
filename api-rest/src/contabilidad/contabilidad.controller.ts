import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from 'src/auth';
import { Derecho } from 'src/auth/derecho.decorator';
import { Permiso } from 'src/auth/permiso.decorator';
import { ADMIN_ONLY, Roles } from 'src/auth/roles.decorator';
import type { User } from 'src/users/entities/user.entity';
import { ContabilidadService } from './contabilidad.service';
import {
  AperturaDto,
  Balance8Dto,
  CerrarMesDto,
  DetalleDto,
  LibroDiarioDto,
  LibroMayorDto,
  MesDePagoDto,
} from './dto';

const MAX_BYTES_LIBROS = 20 * 1024 * 1024;

// CONTABILIDAD Y CAJA (doc 29): el resultado, la caja y el balance, mes a
// mes, con lo que viene. Reservado al súper administrador de la
// empresa (doc 22 §10): trae los sueldos por nombre.
@Roles(...ADMIN_ONLY)
@Derecho('contabilidad')
@Permiso('contabilidad')
@Controller('contabilidad')
export class ContabilidadController {
  constructor(private readonly service: ContabilidadService) {}

  @Get('panel')
  panel(@CurrentUser() user: User) {
    return this.service.panel(user.company_id);
  }

  @Get('detalle')
  detalle(@CurrentUser() user: User, @Query() q: DetalleDto) {
    return this.service.detalle(user.company_id, q);
  }

  /** El plan de cuentas, para elegir una en el Mayor. */
  @Get('cuentas')
  cuentas(@CurrentUser() user: User) {
    return this.service.cuentas(user.company_id);
  }

  /** Los movimientos de una cuenta (doc 29 §3.6). */
  @Get('mayor')
  mayor(@CurrentUser() user: User, @Query() q: LibroMayorDto) {
    return this.service.mayor(user.company_id, q);
  }

  /** Los asientos en orden de fecha (doc 29 §3.6). */
  @Get('diario')
  diario(@CurrentUser() user: User, @Query() q: LibroDiarioDto) {
    return this.service.diario(user.company_id, q);
  }

  /** Lo que se movió en cada cuenta (doc 29 §3.7). */
  @Get('balance8')
  balance8(@CurrentUser() user: User, @Query() q: Balance8Dto) {
    return this.service.balance8(user.company_id, q);
  }

  /** El plan de cuentas entero, con sus cuatro niveles (doc 29 §3.10). */
  @Get('plan')
  plan(@CurrentUser() user: User) {
    return this.service.plan(user.company_id);
  }

  /** La propuesta del asiento de apertura y el guardado (doc 29 §3.9). */
  @Get('apertura')
  apertura(@CurrentUser() user: User, @Query() q: AperturaDto) {
    return this.service.apertura(user.company_id, q.anio);
  }

  @Post('apertura')
  guardarApertura(@CurrentUser() user: User, @Body() dto: AperturaDto) {
    return this.service.guardarApertura(user.company_id, dto.anio);
  }

  @Delete('apertura')
  quitarApertura(@CurrentUser() user: User, @Query() q: AperturaDto) {
    return this.service.quitarApertura(user.company_id, q.anio);
  }

  @Get('asientos/:id')
  asiento(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.asiento(user.company_id, id);
  }

  /** Qué meses están cerrados y quién los cerró o abrió (doc 29 §3.8). */
  @Get('cierres')
  cierres(@CurrentUser() user: User) {
    return this.service.cierres(user.company_id);
  }

  @Post('cierres')
  cerrarMes(@CurrentUser() user: User, @Body() dto: CerrarMesDto) {
    return this.service.cerrarMes(
      user.company_id,
      dto.mes,
      dto.cerrar,
      user.email,
    );
  }

  /** Cuándo se le paga a un proveedor (doc 29 §3.2). */
  @Patch('pagos')
  mesDePago(@CurrentUser() user: User, @Body() dto: MesDePagoDto) {
    return this.service.mesDePago(user.company_id, dto.clave, dto.mes);
  }

  @Post('libros')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MAX_BYTES_LIBROS } }),
  )
  cargar(
    @CurrentUser() user: User,
    @UploadedFile() archivo: Express.Multer.File | undefined,
  ) {
    return this.service.cargarDeClay(user.company_id, archivo);
  }
}
