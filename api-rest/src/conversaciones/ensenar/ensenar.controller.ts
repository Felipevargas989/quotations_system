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
} from '@nestjs/common';
import { CurrentUser } from 'src/auth';
import { Derecho } from 'src/auth/derecho.decorator';
import { Permiso } from 'src/auth/permiso.decorator';
import { ADMIN_ONLY, Roles } from 'src/auth/roles.decorator';
import type { User } from 'src/users/entities/user.entity';
import { DatoParaResponderDto, NuevaReglaDto, ReglaDto } from './ensenar.dto';
import { EnsenarService } from './ensenar.service';

// ENSEÑAR A BELIA (doc 28 §43). Felipe, 24-12-2026: «el entrenar a Belia
// debe ser un rol exclusivo mío». `belia_ensenar` está reservado al súper
// administrador de la empresa (doc 22 §10).
@Derecho('conversaciones')
@Roles(...ADMIN_ONLY)
@Permiso('belia_ensenar')
@Controller('conversaciones/ensenar')
export class EnsenarController {
  constructor(private readonly ensenar: EnsenarService) {}

  @Get()
  ver(@CurrentUser() user: User) {
    return this.ensenar.ver(user);
  }

  @Post()
  crear(@Body() dto: NuevaReglaDto, @CurrentUser() user: User) {
    return this.ensenar.crear(user, dto.texto, dto.pregunta);
  }

  @Patch(':id')
  cambiar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReglaDto,
    @CurrentUser() user: User,
  ) {
    return this.ensenar.cambiar(user, id, dto.texto);
  }

  @Delete('preguntas/:id')
  descartarPregunta(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: User,
  ) {
    return this.ensenar.descartarPregunta(user, id);
  }

  @Delete(':id')
  olvidar(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: User) {
    return this.ensenar.olvidar(user, id);
  }

  /** Desde el chat: BelIA escribe de nuevo su respuesta con este dato. */
  @Post('chats/:chat/:sugerencia')
  responderCon(
    @Param('chat', ParseIntPipe) chat: number,
    @Param('sugerencia', ParseIntPipe) sugerencia: number,
    @Body() dto: DatoParaResponderDto,
    @CurrentUser() user: User,
  ) {
    return this.ensenar.responderCon(user, chat, sugerencia, dto);
  }
}
