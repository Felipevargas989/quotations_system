import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { IsInt, IsString, MaxLength } from 'class-validator';
import { CurrentUser } from 'src/auth';
import { Derecho } from 'src/auth/derecho.decorator';
import { Permiso } from 'src/auth/permiso.decorator';
import { Roles } from 'src/auth/roles.decorator';
import { UserRole, type User } from 'src/users/entities/user.entity';
import { ChatsDeLaCotizacionService } from './chats-de-la-cotizacion.service';

class BuscarChatDto {
  @IsString()
  @MaxLength(100)
  texto: string;
}

class VincularChatDto {
  @IsInt()
  chat: number;
}

/** «Conversaciones», en la ficha de la cotización (doc 28 §98). */
@Derecho('conversaciones')
@Roles(UserRole.RECEPCION, UserRole.VENDEDOR, UserRole.ADMINISTRADOR)
@Permiso('conversaciones')
@Controller('conversaciones/de-la-cotizacion')
export class ChatsDeLaCotizacionController {
  constructor(private readonly chats: ChatsDeLaCotizacionService) {}

  @Get(':id')
  lista(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: User) {
    return this.chats.lista(user, id);
  }

  @Get(':id/buscar')
  buscar(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() { texto }: BuscarChatDto,
    @CurrentUser() user: User,
  ) {
    return this.chats.buscar(user, id, texto);
  }

  @Post(':id/vincular')
  vincular(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { chat }: VincularChatDto,
    @CurrentUser() user: User,
  ) {
    return this.chats.vincular(user, id, chat);
  }
}
