import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from 'src/auth';
import { Derecho } from 'src/auth/derecho.decorator';
import { Permiso } from 'src/auth/permiso.decorator';
import { ADMIN_ONLY, Roles } from 'src/auth/roles.decorator';
import type { User } from 'src/users/entities/user.entity';
import { ImpuestoUnicoDto } from './dto';
import { ImpuestosService } from './impuestos.service';

const MAX_BYTES = 5 * 1024 * 1024;

// LOS IMPUESTOS DEL MES (doc 29 §9): calcula el F29. No lo presenta ni lo paga.
@Roles(...ADMIN_ONLY)
@Derecho('contabilidad')
@Permiso('contabilidad')
@Controller('impuestos')
export class ImpuestosController {
  constructor(private readonly service: ImpuestosService) {}

  @Get()
  meses(@CurrentUser() user: User) {
    return this.service.meses(user.company_id);
  }

  @Patch('sueldos')
  impuestoUnico(@CurrentUser() user: User, @Body() dto: ImpuestoUnicoDto) {
    return this.service.impuestoUnico(user, dto.mes, dto.monto);
  }

  @Post('cargar')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_BYTES } }))
  cargar(
    @CurrentUser() user: User,
    @UploadedFile() archivo: Express.Multer.File | undefined,
  ) {
    return this.service.cargar(user.company_id, archivo);
  }
}
