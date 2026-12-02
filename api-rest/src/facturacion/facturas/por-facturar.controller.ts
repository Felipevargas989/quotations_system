import {
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { CurrentUser } from 'src/auth';
import { Derecho } from 'src/auth/derecho.decorator';
import { Permiso } from 'src/auth/permiso.decorator';
import { ADMIN_ONLY, OPERATIONS_AND_UP, Roles } from 'src/auth/roles.decorator';
import type { User } from 'src/users/entities/user.entity';
import { FacturasAprobadasService } from '../aprobadas/facturas-aprobadas.service';
import { PorFacturarService } from './por-facturar.service';

// «Por facturar» de la sección Facturación (doc 19 §9.21): los eventos
// aceptados o realizados a los que les queda algo por emitir. Desde el
// 07-11 (§9.23) es de «Facturar eventos» (`facturacion_eventos`:
// operaciones y el administrador, de fábrica), que también los emite, por
// la ruta del evento. Y desde el 07-11 en la tarde (§9.24), «Ya está
// facturado» y «Devolver»: lo facturado fuera de Eventia sale de la lista.
// Solo con el módulo propio `facturacion`, y la empresa sale SIEMPRE de la
// sesión.
@Derecho('facturacion')
@Controller('facturacion/por-facturar')
export class PorFacturarController {
  constructor(
    private readonly facturas: PorFacturarService,
    private readonly aprobadas: FacturasAprobadasService,
  ) {}

  /** Con lo aprobado que espera (§9.48): la fila dice «Aprobada» y la
   *  revisión lo abre ya aprobado. */
  @Permiso('facturacion_eventos')
  @Get()
  @Roles(...OPERATIONS_AND_UP)
  async porFacturar(@CurrentUser() user: User) {
    const [lista, aprobadas] = await Promise.all([
      this.facturas.porFacturar(user.company_id),
      this.aprobadas.lista(user.company_id),
    ]);
    return { ...lista, aprobadas };
  }

  /** La primera lectura de las OC (doc 19 §9.26): BelIA lee las de
   *  Documentos que todavía no lee, de los eventos de «Por facturar». */
  @Permiso('facturacion_eventos')
  @Post('leer-ordenes')
  @Roles(...OPERATIONS_AND_UP)
  leerOrdenes(@CurrentUser() user: User) {
    return this.facturas.leerOrdenesPendientes(user);
  }

  /** «Ya está facturado» (§9.65): reservado al súper administrador de la
   *  empresa (`facturacion_ya_facturado`, doc 22 §10). */
  @Permiso('facturacion_ya_facturado')
  @Post(':quotationId/facturado-fuera')
  @Roles(...ADMIN_ONLY)
  marcarFacturadoFuera(
    @Param('quotationId', ParseUUIDPipe) quotationId: string,
    @CurrentUser() user: User,
  ) {
    return this.facturas.marcarFacturadoFuera(quotationId, user);
  }

  @Permiso('facturacion_eventos')
  @Delete(':quotationId/facturado-fuera')
  @Roles(...OPERATIONS_AND_UP)
  desmarcarFacturadoFuera(
    @Param('quotationId', ParseUUIDPipe) quotationId: string,
    @CurrentUser() user: User,
  ) {
    return this.facturas.desmarcarFacturadoFuera(quotationId, user);
  }
}
