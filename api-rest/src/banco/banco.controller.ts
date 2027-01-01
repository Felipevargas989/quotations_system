import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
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
import { BancoService } from './banco.service';
import { CruzarDto, EsperarDto, MesDto } from './dto';

const MAX_BYTES = 20 * 1024 * 1024;

// EL BANCO (doc 29 §8): cada movimiento con su documento. Mismo permiso y
// módulo que Contabilidad. Registra lo que ya pasó: nunca paga.
@Roles(...ADMIN_ONLY)
@Derecho('contabilidad')
@Permiso('contabilidad')
@Controller('banco')
export class BancoController {
  constructor(private readonly service: BancoService) {}

  @Get()
  porRevisar(@CurrentUser() user: User) {
    return this.service.porRevisar(user.company_id);
  }

  @Get('por-pagar')
  porPagar(@CurrentUser() user: User) {
    return this.service.porPagar(user.company_id);
  }

  @Get('cruzados')
  cruzados(@CurrentUser() user: User, @Query() q: MesDto) {
    return this.service.cruzados(user.company_id, q.mes);
  }

  @Post('cruces')
  cruzar(@CurrentUser() user: User, @Body() dto: CruzarDto) {
    return this.service.cruzar(user, dto);
  }

  @Delete('cruces/:grupo')
  deshacer(
    @CurrentUser() user: User,
    @Param('grupo', ParseUUIDPipe) grupo: string,
  ) {
    return this.service.deshacer(user, grupo);
  }

  @Patch('movimientos/:id')
  esperar(
    @CurrentUser() user: User,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: EsperarDto,
  ) {
    return this.service.esperar(user.company_id, id, dto.en_espera);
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
