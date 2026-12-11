import {
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { CurrentUser } from 'src/auth';
import { Derecho } from 'src/auth/derecho.decorator';
import { Permiso } from 'src/auth/permiso.decorator';
import { OPERATIONS_AND_UP, Roles } from 'src/auth/roles.decorator';
import type { User } from 'src/users/entities/user.entity';
import { DEL_TARIFARIO } from '../cargos-del-tarifario';
import { PeriodoDeNotasDeVentaDto } from './notas-de-venta.dto';
import {
  NotasDeVentaService,
  type OrigenDeLaNotaDeVenta,
} from './notas-de-venta.service';

// LAS NOTAS DE VENTA DE «EMITIDOS» (doc 19 §9.84). La lista y el PDF son de
// quien ve la lista de Facturación (`facturacion_documentos`). «✓ Emitir»
// es de quien emite en cada origen: Eventos usa la puerta de siempre
// (`DELETE /facturacion/por-facturar/:quotationId/facturado-fuera`, de
// «Facturar eventos»); Cabañas, la de las boletas (`boletas`, nunca
// recepción); Recepción, la de las solicitudes (`facturacion_solicitudes`).
// Solo con el módulo propio `facturacion`, y la empresa sale SIEMPRE de la
// sesión.

const comoPdf = ({ pdf, archivo }: { pdf: Buffer; archivo: string }) => {
  const ascii = archivo
    .normalize('NFD')
    .replace(/[^\x20-\x7e]/g, '')
    .replace(/"/g, '');
  return new StreamableFile(pdf, {
    type: 'application/pdf',
    disposition: `inline; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(archivo)}`,
    length: pdf.length,
  });
};

@Derecho('facturacion')
@Controller('facturacion/notas-de-venta')
export class NotasDeVentaController {
  constructor(private readonly notas: NotasDeVentaService) {}

  @Permiso('facturacion_documentos')
  @Get()
  @Roles(...OPERATIONS_AND_UP)
  lista(@CurrentUser() user: User, @Query() q: PeriodoDeNotasDeVentaDto) {
    return this.notas.lista(user.company_id, q.desde, q.hasta);
  }

  @Permiso('facturacion_documentos')
  @Get('eventos/:quotationId/pdf')
  @Roles(...OPERATIONS_AND_UP)
  async delEvento(
    @CurrentUser() user: User,
    @Param('quotationId', ParseUUIDPipe) quotationId: string,
  ) {
    return comoPdf(
      await this.notas.pdf(user.company_id, 'eventos', quotationId),
    );
  }

  @Permiso('facturacion_documentos')
  @Get(':origen/:id/pdf')
  @Roles(...OPERATIONS_AND_UP)
  async deCabanaOSolicitud(
    @CurrentUser() user: User,
    @Param('origen') origen: string,
    @Param('id') id: string,
  ) {
    if (origen !== 'cabanas' && origen !== 'recepcion')
      throw new NotFoundException('Esa nota de venta no existe');
    return comoPdf(
      await this.notas.pdf(
        user.company_id,
        origen as OrigenDeLaNotaDeVenta,
        id.slice(0, 80),
      ),
    );
  }

  @Permiso('boletas')
  @Delete('cabanas/:reservaId')
  @Roles(...DEL_TARIFARIO)
  emitirReserva(
    @CurrentUser() user: User,
    @Param('reservaId') reservaId: string,
  ) {
    return this.notas.emitirReserva(user, reservaId.slice(0, 80));
  }

  @Permiso('facturacion_solicitudes')
  @Delete('recepcion/:id')
  @Roles(...OPERATIONS_AND_UP)
  emitirSolicitud(
    @CurrentUser() user: User,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.notas.emitirSolicitud(user, id);
  }
}
