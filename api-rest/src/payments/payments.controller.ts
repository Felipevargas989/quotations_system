import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { PinoLogger } from 'nestjs-pino';
import { CurrentUser } from 'src/auth';
import { Derecho } from 'src/auth/derecho.decorator';
import { DentroDe, Exige, Permiso } from 'src/auth/permiso.decorator';
import {
  OPERATIONS_AND_UP,
  RECEPTION_AND_UP,
  Roles,
} from 'src/auth/roles.decorator';
import { AlcanceDeRecepcion } from 'src/clients/alcance-de-recepcion';
import { DelEvento } from 'src/clients/del-evento.decorator';
import { ChoquesDeFechaService } from 'src/quotations/choques/choques.service';
import { Quotation } from 'src/quotations/entities/quotation.entity';
import type { User } from 'src/users/entities/user.entity';
import { MAX_BYTES_COMPROBANTE } from './comprobantes/leer-comprobante';
import { LeerComprobanteService } from './comprobantes/leer-comprobante.service';
import {
  CreateOverflowTransactionDto,
  SobranteDelRegistroDto,
} from './dto/create-overflow-transaction.dto';
import { CreatePaymentPlanDto } from './dto/create-payment-plan.dto';
import { CreatePaymentTransactionDto } from './dto/create-payment-transaction.dto';
import { EditarPlanDto } from './dto/editar-plan.dto';
import { AplicarOrdenDto, ProponerOrdenDto } from './dto/ordenar-pagos.dto';
import { UpdatePaymentScheduleDto } from './dto/update-payment-schedule.dto';
import { UpdatePaymentTransactionDto } from './dto/update-payment-transaction.dto';
import { Payment, PaymentTransaction } from './entities/payment.entity';
import { OrdenarPagosService } from './ordenar/ordenar-pagos.service';
import { PaymentsService } from './payments.service';
import { SobranteAlRegistrarService } from './registrar/sobrante-al-registrar.service';

// El plan de pagos, los abonos y los reembolsos entran con Gestiona y
// Cobra (paso 3.2, 14-09-2026). La lectura de cuotas de una cotización
// queda abierta más abajo: la pide el cotizador para avisar que hay un
// plan vivo, y en una empresa de Cotiza simplemente viene vacía.
//
// Los tipos de cliente de cada cargo (doc 22 §9, tanda 2): cada puerta que
// toca un evento dice con @DelEvento de cuál es, y las dos listas de toda
// la empresa traen solo los eventos que el cargo ve.
@Derecho('post_venta')
@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly sobranteAlRegistrar: SobranteAlRegistrarService,
    private readonly paymentsService: PaymentsService,
    private readonly logger: PinoLogger,
    // Recepción ve las cuotas solo de lo que ve (doc 21).
    private readonly alcance: AlcanceDeRecepcion,
    private readonly ordenarPagos: OrdenarPagosService,
    private readonly leerComprobante: LeerComprobanteService,
    // Guardar el plan acepta la cotización (doc 28 §82).
    private readonly choques: ChoquesDeFechaService,
  ) {}

  // BelIA lee el comprobante que se acaba de elegir en «Registrar pago»
  // (doc 20 §27, 10-12-2026): propone monto, fecha y medio; no guarda nada.
  // Multipart: el cuerpo no llega a los guardias, así que el evento va en
  // la query.
  @Roles(...OPERATIONS_AND_UP)
  @Permiso('postventa')
  @DelEvento({ query: 'quotationId' })
  @Post('comprobantes/leer')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MAX_BYTES_COMPROBANTE } }),
  )
  leerElComprobante(
    @Query('quotationId', ParseUUIDPipe) quotationId: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: User,
  ) {
    this.logger.info(`POST /payments/comprobantes/leer with user ${user.id}`);
    return this.leerComprobante.leerArchivo(file, user.company_id, quotationId);
  }

  // La varita «Ordenar pagos» (doc 14 §Ordenar pagos, 10-12-2026). Proponer
  // no cambia nada; aplicar pide la huella de la propuesta. El interruptor
  // no vale solo: exige además Post-Venta prendido (Felipe, 10-12-2026).
  @Roles(...OPERATIONS_AND_UP)
  @Permiso('pagos_ordenar')
  @Exige('postventa')
  @DelEvento({ body: 'quotation_id' })
  @Post('ordenar/propuesta')
  proponerOrden(@Body() dto: ProponerOrdenDto, @CurrentUser() user: User) {
    this.logger.info(`POST /payments/ordenar/propuesta with user ${user.id}`);
    return this.ordenarPagos.proponer(dto.quotation_id, user.company_id);
  }

  @Roles(...OPERATIONS_AND_UP)
  @Permiso('pagos_ordenar')
  @Exige('postventa')
  @DelEvento({ body: 'quotation_id' })
  @Post('ordenar')
  aplicarOrden(@Body() dto: AplicarOrdenDto, @CurrentUser() user: User) {
    this.logger.info(`POST /payments/ordenar with user ${user.id}`);
    return this.ordenarPagos.aplicar(
      dto.quotation_id,
      dto.huella,
      user,
      dto.sobrante,
    );
  }

  // El plan acordado: la foto más antigua del plan (migración 240).
  @Roles(...OPERATIONS_AND_UP)
  @Permiso('postventa')
  @DelEvento({ query: 'quotationId' })
  @Get('plan-acordado')
  planAcordado(
    @Query('quotationId', ParseUUIDPipe) quotationId: string,
    @CurrentUser() user: User,
  ) {
    return this.ordenarPagos.planAcordado(quotationId, user.company_id);
  }

  @Roles(...OPERATIONS_AND_UP)
  @Permiso('postventa')
  @DentroDe('cotizaciones')
  @DelEvento({ body: 'quotation_id' })
  @Post('plan')
  async createPaymentPlan(
    @Body() createPaymentPlanDto: CreatePaymentPlanDto,
    @CurrentUser() user: User,
  ) {
    this.logger.info(`POST /payments/plan with user ${user.id}`);
    await this.choques.revisarLaExclusividad(
      user.company_id,
      createPaymentPlanDto.quotation_id,
      { quotation_status: 'aceptada' },
    );
    return this.paymentsService.createPaymentPlan(
      createPaymentPlanDto,
      user.company_id,
      // Quien guarda el plan firma la aceptación en el Seguimiento.
      { quien: user },
    );
  }

  // «Editar plan de pagos» de Post-Venta (doc 14 §Editar el plan,
  // 28-10-2026): llegan las cuotas sin plata; las que tienen pagos quedan.
  @Roles(...OPERATIONS_AND_UP)
  @Permiso('postventa')
  @DelEvento({ body: 'quotation_id' })
  @Put('plan')
  editarPlan(@Body() dto: EditarPlanDto, @CurrentUser() user: User) {
    this.logger.info(`PUT /payments/plan with user ${user.id}`);
    return this.paymentsService.editarPlan(dto, user.company_id);
  }

  // Las aceptadas, realizadas y anuladas sin ninguna cuota: Post-Venta las
  // muestra con el aviso «Sin plan de pagos» (28-10-2026, caso 703).
  @Roles(...OPERATIONS_AND_UP)
  @Permiso('postventa')
  @Get('eventos-sin-plan')
  async findEventosSinPlan(@CurrentUser() user: User) {
    this.logger.info(`GET /payments/eventos-sin-plan with user ${user.id}`);
    const r = await this.paymentsService.findEventosSinPlan(user.company_id);
    return {
      ...r,
      data: await this.alcance.soloLasQueVe(
        user,
        r.data as { id: string }[],
        (q) => q.id,
      ),
    };
  }

  // Lo cobrado como adicional por evento (doc 14 «Pagaron de más», punto
  // 9, 11-12-2026): Post-Venta lo descuenta del saldo con `saldoDelEvento`,
  // igual que los reembolsos de `GET /refunds/paid-map`.
  @Roles(...OPERATIONS_AND_UP)
  @Permiso('postventa')
  @Get('adicionales-map')
  async adicionalesPorEvento(@CurrentUser() user: User) {
    this.logger.info(`GET /payments/adicionales-map with user ${user.id}`);
    return this.alcance.soloLasClavesQueVe(
      user,
      await this.paymentsService.adicionalesPorEvento(user.company_id),
    );
  }

  @Roles(...RECEPTION_AND_UP)
  @Derecho(null)
  @Permiso('cotizaciones', 'postventa', 'dashboard')
  @Get()
  async findAllPaymensFromQuotation(
    @Query('quotationId') quotationId: Quotation['id'],
    @CurrentUser() user: User,
  ) {
    // Recepción: las cuotas de una cotización que no es de particulares no
    // le llegan (doc 21); antes le llegaban las de cualquiera.
    if (!(await this.alcance.veLaCotizacion(user, quotationId))) return [];
    return this.paymentsService.findAllPaymentsFromQuotation(
      [quotationId],
      user.company_id,
    );
  }

  @Roles(...OPERATIONS_AND_UP)
  @Permiso('postventa')
  @Get('transactions')
  async findAllPaymentsWithTransactions(@CurrentUser() user: User) {
    this.logger.info(`GET /payments/transactions with user ${user.id}`);
    return this.alcance.soloLasQueVe(
      user,
      await this.paymentsService.findAllPaymentsWithTransactions(
        user.company_id,
      ),
      (p) => p.quotation_id,
    );
  }

  @Roles(...OPERATIONS_AND_UP)
  @Permiso('postventa')
  @DelEvento({ body: 'quotation_id' })
  @Post('transactions')
  createPaymentTransaction(
    @Body() createPaymentTransactionDto: CreatePaymentTransactionDto,
    @CurrentUser() user: User,
  ) {
    this.logger.info(`POST /payments/transactions with user ${user.id}`);
    return this.paymentsService.createPaymentTransaction(
      createPaymentTransactionDto,
      user.company_id,
      user.id,
    );
  }

  @Roles(...OPERATIONS_AND_UP)
  @Permiso('postventa')
  @DelEvento({ body: 'quotation_id' })
  @Post('transactions/overflow')
  createOverflowPaymentTransaction(
    @Body() createOverflowTransactionDto: CreateOverflowTransactionDto,
    @CurrentUser() user: User,
  ) {
    this.logger.info(
      `POST /payments/transactions/overflow with user ${user.id}`,
    );
    // Desde el sprint 2 del caso 353 (doc 14, «Pagaron de más»), el pago
    // puede pasar el saldo con la decisión de lo que sobra.
    return this.sobranteAlRegistrar.registrar(
      createOverflowTransactionDto,
      user.company_id,
      user.id,
    );
  }

  /**
   * «Registrar pago»: cuánto sobraría con este monto y qué falta decidir
   * (doc 14, caso 353, sprint 2). No cambia nada.
   */
  @Roles(...OPERATIONS_AND_UP)
  @Permiso('postventa')
  @DelEvento({ body: 'quotation_id' })
  @Post('transactions/sobrante')
  sobranteDelRegistro(
    @Body() dto: SobranteDelRegistroDto,
    @CurrentUser() user: User,
  ) {
    this.logger.info(
      `POST /payments/transactions/sobrante with user ${user.id}`,
    );
    return this.sobranteAlRegistrar.cuantoSobra(
      dto.quotation_id,
      dto.amount,
      user.company_id,
    );
  }

  @Roles(...OPERATIONS_AND_UP)
  @Permiso('postventa')
  @DelEvento({ tabla: 'payment_transactions', param: 'id' })
  @Patch('transactions/:id')
  updatePaymentTransaction(
    @Param('id') paymentTransactionId: PaymentTransaction['id'],
    @Body() updatePaymentTransactionDto: UpdatePaymentTransactionDto,
    @CurrentUser() user: User,
  ) {
    this.logger.info(
      `PATCH /payments/transactions/${paymentTransactionId} with updatePaymentTransactionDto ${JSON.stringify(updatePaymentTransactionDto)}`,
    );
    return this.paymentsService.updatePaymentTransaction(
      paymentTransactionId,
      updatePaymentTransactionDto,
      user.company_id,
    );
  }
  // @Get(':id')
  // findOne(@Param('id') id: string) {
  //   return this.paymentsService.findOne(+id);
  // }

  // Calendario de pagos, Nivel A: solo fecha y nota, solo cuotas sin
  // dinero registrado (el servicio lo verifica).
  @Roles(...OPERATIONS_AND_UP)
  @Permiso('postventa')
  @DelEvento({ tabla: 'payments', param: 'id' })
  @Patch(':id')
  updatePaymentSchedule(
    @Param('id') id: Payment['id'],
    @Body() dto: UpdatePaymentScheduleDto,
    @CurrentUser() user: User,
  ) {
    this.logger.info(`PATCH /payments/${id} with user ${user.id}`);
    return this.paymentsService.updatePaymentSchedule(id, dto, user.company_id);
  }

  @Roles(...OPERATIONS_AND_UP)
  @Permiso('postventa')
  @DelEvento({ tabla: 'payments', param: 'id' })
  @Delete(':id')
  removePayment(@Param('id') id: Payment['id'], @CurrentUser() user: User) {
    this.logger.info(`DELETE /payments/${id}`);
    return this.paymentsService.removePayment(id, user.company_id);
  }

  @Roles(...OPERATIONS_AND_UP)
  @Permiso('postventa')
  @DelEvento({ tabla: 'payment_transactions', param: 'id' })
  @Delete('transactions/:id')
  removePaymentTransaction(@Param('id') id: number, @CurrentUser() user: User) {
    this.logger.info(`DELETE /payments/transactions/${id}`);
    return this.paymentsService.removePaymentTransaction(+id, user.company_id);
  }
}
