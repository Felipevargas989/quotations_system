import {
  Body,
  Controller,
  Get,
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
import { DetalleDto, MesDePagoDto } from './dto';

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
    return this.service.detalle(user.company_id, q.tipo, q.clave);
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
