import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import type { User } from 'src/users/entities/user.entity';
import { CambiarCanalDto, CanalPrivadoDto } from './dto/cambiar-canal.dto';
import { CambiarPermisoDto } from './dto/cambiar-permiso.dto';
import { CambiarTipoDto } from './dto/cambiar-tipo.dto';
import { Permiso } from './permiso.decorator';
import { PermisosService } from './permisos.service';
import { ADMIN_ONLY, Roles } from './roles.decorator';
import { CurrentUser } from './user.decorator';

// La pantalla «Permisos por cargo» (doc 22 §5): Mi empresa → Usuarios. Sus
// puertas son de `usuarios`, que es fijo del administrador: nadie se puede
// sacar a sí mismo de acá.
@Roles(...ADMIN_ONLY)
@Permiso('usuarios')
@Controller('permisos')
export class PermisosController {
  constructor(
    private readonly permisos: PermisosService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(PermisosController.name);
  }

  @Get()
  pantalla(@CurrentUser() user: User) {
    this.logger.info(`GET /permisos with user ${user.id}`);
    return this.permisos.pantalla(user.company_id, user.derechos, user.id);
  }

  @Put()
  cambiar(@Body() dto: CambiarPermisoDto, @CurrentUser() user: User) {
    this.logger.info(
      `PUT /permisos ${dto.cargo} ${dto.permiso} → ${dto.prendido} with user ${user.id}`,
    );
    return this.permisos.cambiar(user, dto.cargo, dto.permiso, dto.prendido);
  }

  // El bloque «Tipos de cliente» (doc 22 §9).
  @Put('tipos')
  cambiarTipo(@Body() dto: CambiarTipoDto, @CurrentUser() user: User) {
    this.logger.info(
      `PUT /permisos/tipos ${dto.cargo} ${dto.tipo} → ${dto.prendido} with user ${user.id}`,
    );
    return this.permisos.cambiarTipo(user, dto.cargo, dto.tipo, dto.prendido);
  }

  // El bloque «Canales» de Conversaciones (doc 28 §14).
  @Put('canales')
  cambiarCanal(@Body() dto: CambiarCanalDto, @CurrentUser() user: User) {
    this.logger.info(
      `PUT /permisos/canales ${dto.cargo} ${dto.canal} → ${dto.prendido} with user ${user.id}`,
    );
    return this.permisos.cambiarCanal(user, dto.cargo, dto.canal, dto.prendido);
  }

  @Put('canales/:id/personas')
  canalPrivado(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CanalPrivadoDto,
    @CurrentUser() user: User,
  ) {
    this.logger.info(
      `PUT /permisos/canales/${id}/personas ${dto.personas?.length ?? 'por cargo'} with user ${user.id}`,
    );
    return this.permisos.canalPrivado(user, id, dto.personas);
  }

  @Post('fabrica')
  volverAFabrica(@CurrentUser() user: User) {
    this.logger.info(`POST /permisos/fabrica with user ${user.id}`);
    return this.permisos.volverAFabrica(user);
  }
}
