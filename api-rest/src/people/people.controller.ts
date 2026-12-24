import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { CurrentUser } from 'src/auth';
import { Derecho } from 'src/auth/derecho.decorator';
import { DentroDe, Permiso } from 'src/auth/permiso.decorator';
import { ADMIN_ONLY, OPERATIONS_AND_UP, Roles } from 'src/auth/roles.decorator';
import { AlcanceDeRecepcion } from 'src/clients/alcance-de-recepcion';
import { DelEvento } from 'src/clients/del-evento.decorator';
import type { User } from 'src/users/entities/user.entity';
import { logSafe } from '../logging/log-safe';
import { AnticipoService } from './anticipo.service';
import { CandadoDeNominaRepository } from './candado-de-nomina.repository';
import { AnticipoDto } from './dto/anticipo.dto';
import { CambioDeTipoDto, OrigenDelTipoDto } from './dto/cambio-de-tipo.dto';
import { CreatePersonDto } from './dto/create-person.dto';
import {
  CerrarFichaDto,
  CreateDayNoteDto,
  CreatePayrollDto,
  CreatePoolDto,
  CreateReviewDto,
  PagoDto,
  PersonasDeLaNominaDto,
  PreviaPreliminarDto,
  ReabrirLiquidacionDto,
  RepartirDto,
  SeleccionEnElBancoDto,
  SeleccionPayrollDto,
  SoloPropinaDto,
  UpdateDayNoteDto,
  UpdatePoolDto,
  UpsertSheetDto,
} from './dto/etapas.dto';
import {
  CreateEventStaffDto,
  UpdateEventStaffDto,
} from './dto/event-staff.dto';
import { CreateJobRoleDto, UpdateJobRoleDto } from './dto/job-role.dto';
import {
  TareasDeLaPersonaDto,
  TareasGeneralesDto,
} from './dto/tareas-del-dia.dto';
import { UpdatePersonDto } from './dto/update-person.dto';
import { PagoEnElBancoService } from './pago-en-el-banco.service';
import { PeopleService } from './people.service';
import { PropinaDeOtrosEventosService } from './propina-de-otros-eventos.service';
import { PropinaRepartidaService } from './propina-repartida.service';
import { ReabrirNominaService } from './reabrir-nomina.service';
import { TareasDelDiaService } from './tareas-del-dia.service';
import { TipoDePersonaService } from './tipo-de-persona.service';
import { TurnosService } from './turnos/turnos.service';

// Cargo de clase (14-09-2026): todo el módulo es de ADMIN_ONLY; las rutas
// que otras pantallas usan lo bajan una a una con su propio @Roles.
@Roles(...ADMIN_ONLY)
// Módulo propio (14-09-2026): Personal es de Valle del Sol. Las rutas que
// usan Post-Venta y el Dashboard se abren una a una con @Derecho(null).
@Derecho('personal')
@Controller('people')
export class PeopleController {
  constructor(
    private readonly peopleService: PeopleService,
    private readonly logger: PinoLogger,
    // La planificación muestra solo los eventos de los tipos de cliente
    // que trabaja el cargo (doc 22 §9, tanda 3).
    private readonly alcance: AlcanceDeRecepcion,
    private readonly tipos: TipoDePersonaService,
    // La gente de los otros eventos del día (doc 10, 19-11-2026).
    private readonly otrosEventos: PropinaDeOtrosEventosService,
    // La propina no se deshace a medias (doc 10 §14, 19-11-2026).
    private readonly propinaRepartida: PropinaRepartidaService,
    // El candado a lo pagado (doc 10 §15).
    private readonly candado: CandadoDeNominaRepository,
    // El anticipo: una nómina de una persona (doc 10 §18).
    private readonly anticipo: AnticipoService,
    // Las tareas del Plan del día (doc 10 §21).
    private readonly tareas: TareasDelDiaService,
    // El pago sigue al banco: seleccionar y aprobar (doc 10 §22).
    private readonly pagoEnElBanco: PagoEnElBancoService,
    private readonly reabrirNominaService: ReabrirNominaService,
    // El link para confirmar turnos (doc 10 §27).
    private readonly turnos: TurnosService,
  ) {
    this.logger.setContext(PeopleController.name);
  }

  // ---- Cargos ----
  // Van ANTES de las rutas con :id para que "roles" no se lea como un id.

  @Permiso('personal')
  @Get('roles')
  findRoles(@CurrentUser() user: User, @Query('todos') todos?: string) {
    this.logger.info(`GET /people/roles with user ${user.id}`);
    return this.peopleService.findRoles(user.company_id, todos === 'true');
  }

  @Permiso('personal')
  @Post('roles')
  createRole(@Body() dto: CreateJobRoleDto, @CurrentUser() user: User) {
    this.logger.info(`POST /people/roles ${dto.name}`);
    return this.peopleService.createRole(user.company_id, dto.name);
  }

  @Permiso('personal')
  @Patch('roles/:id')
  updateRole(
    @Param('id') id: string,
    @Body() dto: UpdateJobRoleDto,
    @CurrentUser() user: User,
  ) {
    this.logger.info(`PATCH /people/roles/${id}`);
    return this.peopleService.updateRole(+id, dto, user.company_id);
  }

  // Un cargo se APAGA, no se borra: si alguien lo tiene como cargo por
  // defecto, borrarlo dejaría esa ficha apuntando a la nada.
  @Permiso('personal')
  @Delete('roles/:id')
  deactivateRole(@Param('id') id: string, @CurrentUser() user: User) {
    this.logger.info(`DELETE /people/roles/${id} (apagar)`);
    return this.peopleService.deactivateRole(+id, user.company_id);
  }

  // ---- Quién trabaja cada día ----
  // Antes de las rutas con :id, para que "staff" no se lea como un id.

  @Roles(...OPERATIONS_AND_UP)
  @Derecho(null)
  @Permiso('postventa', 'personal')
  @DentroDe('cotizaciones', 'calendario')
  // Las sillas de un evento (Post-Venta → Gestión): solo si el cargo
  // trabaja el tipo de su cliente (doc 22 §9, tanda 2). Por rango, la
  // planificación de Personal: sin las sillas de esos eventos, y con las de
  // los días de restaurante, que no son de un evento (tanda 3).
  @DelEvento({ query: 'evento' })
  @Get('staff')
  async findStaff(
    @Query('evento') evento: string | undefined,
    @Query('desde') desde: string | undefined,
    @Query('hasta') hasta: string | undefined,
    @CurrentUser() user: User,
  ) {
    // Por evento (la ficha) o por rango (la planificación semanal).
    if (evento) {
      this.logger.info(`GET /people/staff evento ${evento}`);
      // Cada traída dice de qué otro evento viene (origen_evento).
      return this.otrosEventos.conOrigen(
        user.company_id,
        evento,
        await this.peopleService.findStaff(user.company_id, evento),
      );
    }
    if (desde && hasta) {
      this.logger.info(`GET /people/staff ${desde} a ${hasta}`);
      return this.alcance.soloLasQueVe(
        user,
        await this.peopleService.findStaffRange(user.company_id, desde, hasta),
        (s) => s.quotation_id,
        'queda',
      );
    }
    throw new BadRequestException('Falta el evento o el rango de fechas');
  }

  /**
   * LO CERRADO DE LA SÁBANA (doc 10 §19, 03-12-2026): los eventos y días
   * de staff de esas fechas que ya no se tocan (liquidados o pagados),
   * dicho por el candado del motor. La pantalla solo los achura.
   */
  @Permiso('personal')
  @Get('staff/cerrados')
  cerrados(
    @Query('desde') desde: string,
    @Query('hasta') hasta: string,
    @CurrentUser() user: User,
  ) {
    const DIA = /^\d{4}-\d{2}-\d{2}$/;
    if (!DIA.test(desde ?? '') || !DIA.test(hasta ?? ''))
      throw new BadRequestException('Faltan las fechas desde y hasta');
    return this.candado.cerradosEnRango(user.company_id, desde, hasta);
  }

  /**
   * LAS TAREAS DEL PLAN DEL DÍA (doc 10 §21, 05-12-2026): Tarea AM y PM
   * por persona y el recuadro de tareas generales. Las escribe quien tiene
   * el permiso de Personal (donde vive la Planificación). No pasan por el
   * candado de lo liquidado: no tocan plata. Antes de las rutas con :id.
   */
  @Permiso('personal')
  @Get('plan-del-dia/:fecha/tareas')
  tareasDelDia(@Param('fecha') fecha: string, @CurrentUser() user: User) {
    return this.tareas.delDia(user.company_id, fecha);
  }

  @Permiso('personal')
  @Put('plan-del-dia/:fecha/tareas/:personId')
  guardarTareasDeLaPersona(
    @Param('fecha') fecha: string,
    @Param('personId', ParseIntPipe) personId: number,
    @Body() dto: TareasDeLaPersonaDto,
    @CurrentUser() user: User,
  ) {
    this.logger.info(`PUT /people/plan-del-dia/${fecha}/tareas/${personId}`);
    return this.tareas.guardarDeLaPersona(
      user.company_id,
      fecha,
      personId,
      dto,
      user.id ?? null,
    );
  }

  @Permiso('personal')
  @Put('plan-del-dia/:fecha/generales')
  guardarTareasGenerales(
    @Param('fecha') fecha: string,
    @Body() dto: TareasGeneralesDto,
    @CurrentUser() user: User,
  ) {
    this.logger.info(`PUT /people/plan-del-dia/${fecha}/generales`);
    return this.tareas.guardarGenerales(
      user.company_id,
      fecha,
      dto.texto,
      user.id ?? null,
    );
  }

  @Roles(...OPERATIONS_AND_UP)
  @Derecho(null)
  @Permiso('postventa', 'personal')
  @DelEvento({ body: 'quotation_id' })
  @Post('staff')
  addStaff(@Body() dto: CreateEventStaffDto, @CurrentUser() user: User) {
    this.logger.info(`POST /people/staff ${logSafe(dto)}`);
    return this.peopleService.addStaff(dto, user.company_id);
  }

  // La sábana lo llama UNA vez al abrirse: deja el año de toda la
  // planta proyectado. Desplazarse por los meses ya no carga nada.
  @Permiso('personal')
  @Post('staff/proyectar-planta')
  async proyectarPlanta(@CurrentUser() user: User) {
    this.logger.info('POST /people/staff/proyectar-planta');
    // Antes de proyectar, el tipo guardado de quien tuvo un cambio a
    // futuro que ya llegó (doc 10 §12). Si falla, se proyecta igual: la
    // proyección lee el tipo de cada día del historial.
    await this.tipos
      .ponerAlDia(user.company_id)
      .catch((e) => this.logger.error(`ponerAlDia: ${String(e)}`));
    return this.peopleService.proyectarTodaLaPlanta(user.company_id);
  }

  @Roles(...OPERATIONS_AND_UP)
  @Derecho(null)
  @Permiso('postventa', 'personal')
  @DelEvento({ tabla: 'event_staff', param: 'id' })
  @Patch('staff/:id')
  async updateStaff(
    @Param('id') id: string,
    @Body() dto: UpdateEventStaffDto,
    @CurrentUser() user: User,
  ) {
    this.logger.info(`PATCH /people/staff/${id}`);
    const fila = await this.peopleService.updateStaff(
      +id,
      dto,
      user.company_id,
    );
    // Lo que la persona confirmó y cambió, se confirma de nuevo (§27).
    return this.turnos.trasElCambio(user.company_id, fila, dto);
  }

  @Roles(...OPERATIONS_AND_UP)
  @Derecho(null)
  @Permiso('postventa', 'personal')
  @DelEvento({ tabla: 'event_staff', param: 'id' })
  @Delete('staff/:id')
  removeStaff(
    @Param('id') id: string,
    @Query('liberar') liberar: string | undefined,
    @CurrentUser() user: User,
  ) {
    this.logger.info(
      `DELETE /people/staff/${id}${liberar ? ' (liberar)' : ''}`,
    );
    // Con sus traídas sin origen de los otros eventos (doc 10, 19-11-2026).
    return this.otrosEventos.sacar(+id, user.company_id, liberar === '1');
  }

  /** Lo que YA se le pagó al equipo, mes a mes: el flujo de caja del
   *  panel usa la fecha en que se marcó pagado en la nómina. */
  @Derecho(null)
  @Permiso('dashboard', 'personal')
  @Get('pagado-por-mes')
  pagadoPorMes(@CurrentUser() user: User) {
    return this.peopleService.pagadoDePersonalPorMes(user.company_id);
  }

  /** El costo de personal por evento y cargo, desde las sillas. */
  @Derecho(null)
  @Permiso('dashboard', 'personal')
  @Get('costo-personal')
  async costoPersonal(@CurrentUser() user: User) {
    // Sin los eventos de un tipo de cliente que su cargo no trabaja (doc
    // 22 §9.8).
    return this.alcance.soloLasQueVe(
      user,
      await this.peopleService.costoPersonal(user.company_id),
      (f) => f.quotation_id,
    );
  }

  /** La planta con turno, los citados como staff y la gente de los otros
   *  eventos de esos días entran a su ficha (doc 10, 19-11-2026). */
  @Permiso('personal')
  @DelEvento({ param: 'quotationId' })
  @Post('sheets/:quotationId/traer-planta')
  traerPlanta(
    @Param('quotationId') quotationId: string,
    @CurrentUser() user: User,
  ) {
    return this.otrosEventos.traerAlEvento(quotationId, user.company_id);
  }

  // ---- El ciclo de la ficha ----

  @Roles(...OPERATIONS_AND_UP)
  @Derecho(null)
  @Permiso('postventa', 'personal')
  @Get('sheets')
  async findSheets(@CurrentUser() user: User) {
    return this.alcance.soloLasQueVe(
      user,
      (await this.peopleService.findSheets(user.company_id)) as {
        quotation_id?: string | null;
      }[],
      (f) => f.quotation_id,
    );
  }

  @Permiso('personal')
  @DelEvento({ body: 'quotation_id' })
  @Post('sheets')
  upsertSheet(@Body() dto: UpsertSheetDto, @CurrentUser() user: User) {
    this.logger.info(`POST /people/sheets ${dto.quotation_id} ${dto.status}`);
    return this.peopleService.upsertSheet(dto, user.company_id);
  }

  @Permiso('personal')
  @DelEvento({ body: 'quotation_id' })
  @Post('sheets/cerrar')
  cerrarFicha(@Body() dto: CerrarFichaDto, @CurrentUser() user: User) {
    this.logger.info(`POST /people/sheets/cerrar ${dto.quotation_id}`);
    return this.peopleService.cerrarFicha(dto, user.company_id);
  }

  // ---- Los pozos y el reparto ----

  @Permiso('personal')
  @Get('pools')
  findPools(@CurrentUser() user: User) {
    return this.peopleService.findPools(user.company_id);
  }

  @Permiso('personal')
  @Post('pools')
  createPool(@Body() dto: CreatePoolDto, @CurrentUser() user: User) {
    this.logger.info(`POST /people/pools ${logSafe(dto)}`);
    return this.peopleService.createPool(dto, user.company_id);
  }

  @Permiso('personal')
  @Patch('pools/:id')
  updatePool(
    @Param('id') id: string,
    @Body() dto: UpdatePoolDto,
    @CurrentUser() user: User,
  ) {
    this.logger.info(`PATCH /people/pools/${id} ${logSafe(dto)}`);
    return this.propinaRepartida.cambiarPozo(+id, dto, user.company_id);
  }

  @Permiso('personal')
  @Delete('pools/:id')
  removePool(@Param('id') id: string, @CurrentUser() user: User) {
    return this.peopleService.removePool(+id, user.company_id);
  }

  @Permiso('personal')
  @Post('pools/:id/sin-propina')
  sinPropina(@Param('id') id: string, @CurrentUser() user: User) {
    this.logger.info(`POST /people/pools/${id}/sin-propina`);
    return this.propinaRepartida.marcarSinPropina(+id, user.company_id);
  }

  // La fila solo-de-propina del invitado del evento: se crea o corrige
  // desde la tabla del día (el extra y el "sin propina" viven ahí).
  @Permiso('personal')
  @Post('staff/del-evento-al-dia')
  async soloPropinaDelDia(
    @Body() dto: SoloPropinaDto,
    @CurrentUser() user: User,
  ) {
    this.logger.info(`POST /people/staff/del-evento-al-dia ${logSafe(dto)}`);
    // El día pagado no recibe ni cambia invitados (doc 10 §15).
    await this.candado.exigirDiaDeLaJornadaAbierto(
      user.company_id,
      dto.evento_staff_id,
    );
    return this.peopleService.soloPropinaDelDia(dto, user.company_id);
  }

  @Permiso('personal')
  @Post('pools/:id/repartir')
  async repartir(
    @Param('id') id: string,
    @Body() dto: RepartirDto,
    @CurrentUser() user: User,
  ) {
    this.logger.info(`POST /people/pools/${id}/repartir`);
    // La propina de un día o evento ya pagado no se vuelve a repartir.
    await this.propinaRepartida.exigirPozoAbierto(+id, user.company_id);
    return this.peopleService.repartir(+id, dto, user.company_id);
  }

  // ---- Las estrellas ----

  @Permiso('personal')
  @Get('reviews')
  findReviews(@CurrentUser() user: User, @Query('persona') persona?: string) {
    return this.peopleService.findReviews(
      user.company_id,
      persona ? +persona : undefined,
    );
  }

  @Permiso('personal')
  @Post('reviews')
  createReview(@Body() dto: CreateReviewDto, @CurrentUser() user: User) {
    this.logger.info(`POST /people/reviews persona ${dto.person_id}`);
    return this.peopleService.createReview(dto, user.company_id);
  }

  // ---- La nómina y el pago ----

  @Permiso('personal')
  @Get('payrolls')
  findPayrolls(@CurrentUser() user: User) {
    return this.peopleService.findPayrolls(user.company_id);
  }

  /** El día de restaurante más viejo con gente: el piso de la ventana. */
  @Permiso('personal')
  @Get('dias/mas-viejo')
  async diaMasViejo(@CurrentUser() user: User) {
    return {
      day: await this.peopleService.diaMasViejoDeRestaurante(user.company_id),
    };
  }

  /** Devuelve una liquidación a Liquidación (solo si nada está pagado). */
  @Permiso('personal')
  @Post('payrolls/reabrir')
  async reabrirLiquidacion(
    @Body() dto: ReabrirLiquidacionDto,
    @CurrentUser() user: User,
  ) {
    await this.propinaRepartida.exigirConfirmacionAlReabrir(
      user.company_id,
      dto,
    );
    return this.peopleService.reabrirLiquidacion(dto, user.company_id);
  }

  /** Cuánta propina repartida hay adentro, para el aviso de reabrir. */
  @Permiso('personal')
  @Get('payrolls/reabrir/aviso')
  avisoDeReabrir(
    @Query() dto: ReabrirLiquidacionDto,
    @CurrentUser() user: User,
  ) {
    return this.propinaRepartida.avisoDeReabrir(user.company_id, dto);
  }

  /** Lo liquidado que todavía no entró a ninguna nómina. */
  @Permiso('personal')
  @Get('historico/graficos')
  graficosHistorico(@CurrentUser() user: User) {
    return this.peopleService.graficosHistorico(user.company_id);
  }

  @Permiso('personal')
  @Get('payrolls/pendientes')
  async liquidacionesPendientes(@CurrentUser() user: User) {
    // Cada línea dice si su propina no calza con su pozo (doc 10 §14).
    return this.propinaRepartida.marcarDescalces(
      user.company_id,
      await this.peopleService.liquidacionesPendientes(user.company_id),
    );
  }

  /** Lo que se va a pagar, consolidado, ANTES de generar la nómina. */
  /** La misma revisión, para un evento aún abierto: qué quedaría por pagar. */
  @Permiso('personal')
  @Post('payrolls/previa-preliminar')
  previaPreliminar(
    @Body() dto: PreviaPreliminarDto,
    @CurrentUser() user: User,
  ) {
    return this.peopleService.previaPreliminar(dto, user.company_id);
  }

  @Permiso('personal')
  @Post('payrolls/previa')
  async previaPayroll(
    @Body() dto: SeleccionPayrollDto,
    @CurrentUser() user: User,
  ) {
    await this.propinaRepartida.exigirSinDescalce(user.company_id, dto);
    return this.peopleService.previaPayroll(dto, user.company_id);
  }

  // ---- El anticipo (doc 10 §18): la misma revisión y el mismo pago
  // que la nómina, para una persona y sus días ya trabajados ----
  @Permiso('personal')
  @Post('payrolls/anticipo/previa')
  previaAnticipo(@Body() dto: AnticipoDto, @CurrentUser() user: User) {
    return this.anticipo.previa(dto, user.company_id);
  }

  @Permiso('personal')
  @Post('payrolls/anticipo')
  crearAnticipo(@Body() dto: AnticipoDto, @CurrentUser() user: User) {
    this.logger.info(`POST /people/payrolls/anticipo ${logSafe(dto)}`);
    return this.anticipo.crear(dto, user.company_id);
  }

  @Permiso('personal')
  @Post('payrolls')
  async createPayroll(
    @Body() dto: CreatePayrollDto,
    @CurrentUser() user: User,
  ) {
    this.logger.info(`POST /people/payrolls ${logSafe(dto)}`);
    // El segundo candado: una propina descalzada no llega a un pago.
    await this.propinaRepartida.exigirSinDescalce(user.company_id, dto);
    return this.peopleService.createPayroll(dto, user.company_id);
  }

  @Permiso('personal')
  @Get('payrolls/:id')
  getPayroll(@Param('id') id: string, @CurrentUser() user: User) {
    return this.peopleService.getPayroll(+id, user.company_id);
  }

  @Permiso('personal')
  @Patch('payrolls/:id/pago')
  marcarPago(
    @Param('id') id: string,
    @Body() dto: PagoDto,
    @CurrentUser() user: User,
  ) {
    this.logger.info(
      `PATCH /people/payrolls/${id}/pago persona ${dto.person_id}`,
    );
    return this.pagoEnElBanco.marcarPago(+id, dto, user.company_id);
  }

  /** «Seleccionada en el banco», «Quitar» y «Se cayó el banco» (doc 10
   *  §22): seleccionada todavía no es pagada. */
  @Permiso('personal')
  @Patch('payrolls/:id/seleccion')
  seleccionEnElBanco(
    @Param('id') id: string,
    @Body() dto: SeleccionEnElBancoDto,
    @CurrentUser() user: User,
  ) {
    this.logger.info(
      `PATCH /people/payrolls/${id}/seleccion ${dto.seleccionada ? 'sí' : 'no'} ${dto.person_ids.length} fichas`,
    );
    return this.pagoEnElBanco.seleccionar(+id, dto, user.company_id);
  }

  /** «Pagos procesados»: las seleccionadas pasan a pagadas, todas con
   *  la misma hora (doc 10 §22). */
  @Permiso('personal')
  @Post('payrolls/:id/aprobar')
  aprobarEnElBanco(
    @Param('id') id: string,
    @Body() dto: PersonasDeLaNominaDto,
    @CurrentUser() user: User,
  ) {
    this.logger.info(
      `POST /people/payrolls/${id}/aprobar ${dto.person_ids.length} fichas`,
    );
    return this.pagoEnElBanco.aprobar(+id, dto, user.company_id);
  }

  /** «Reabrir» una nómina que no se cargó al banco (doc 10 §29). */
  @Permiso('personal')
  @Post('payrolls/:id/reabrir')
  reabrirNomina(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: User,
  ) {
    this.logger.info(`POST /people/payrolls/${id}/reabrir`);
    return this.reabrirNominaService.reabrir(id, user);
  }

  // ---- El historial de una persona (su pestaña de Pagos) ----
  // Va antes de las rutas con :id sueltas.

  @Permiso('personal')
  @Get(':id/historial')
  findHistorial(@Param('id') id: string, @CurrentUser() user: User) {
    this.logger.info(`GET /people/${id}/historial`);
    return this.peopleService.findHistorial(user.company_id, +id);
  }

  // ---- La ventana «Desde» al cambiar de tipo (doc 10 §12) ----
  // Van antes de las rutas con :id sueltas. Mismo permiso que editar la
  // ficha: quien puede cambiar el tipo en la ficha, puede elegir desde.

  @Permiso('personal')
  @Get(':id/tipo/previa')
  previaDelTipo(
    @Param('id') id: string,
    @Query() dto: CambioDeTipoDto,
    @CurrentUser() user: User,
  ) {
    return this.tipos.previa(user.company_id, +id, dto);
  }

  @Permiso('personal')
  @Post(':id/tipo')
  cambiarTipo(
    @Param('id') id: string,
    @Body() dto: CambioDeTipoDto,
    @CurrentUser() user: User,
  ) {
    this.logger.info(`POST /people/${id}/tipo ${dto.kind} desde ${dto.desde}`);
    return this.tipos.cambiar(user.company_id, +id, dto, user);
  }

  // Anotar desde cuándo tiene su tipo quien no tiene historial (doc 10
  // §12.1). Su propia puerta: el cambio normal sigue diciendo «Ya es de
  // planta» cuando corresponde.

  @Permiso('personal')
  @Get(':id/tipo/origen/previa')
  previaDelOrigen(
    @Param('id') id: string,
    @Query() dto: OrigenDelTipoDto,
    @CurrentUser() user: User,
  ) {
    return this.tipos.previaDelOrigen(user.company_id, +id, dto);
  }

  @Permiso('personal')
  @Post(':id/tipo/origen')
  anotarOrigen(
    @Param('id') id: string,
    @Body() dto: OrigenDelTipoDto,
    @CurrentUser() user: User,
  ) {
    this.logger.info(`POST /people/${id}/tipo/origen desde ${dto.desde}`);
    return this.tipos.anotarOrigen(user.company_id, +id, dto, user);
  }

  // ---- Las notas del día ----
  // Van antes de las rutas con :id de personas, para que
  // "day-notes" no se lea como el id de una persona.

  @Permiso('personal')
  @Get('day-notes')
  findDayNotes(
    @CurrentUser() user: User,
    @Query('desde') desde: string,
    @Query('hasta') hasta: string,
  ) {
    // El formato se revisa acá: sin esto, una fecha mal escrita llega a
    // Postgres y sale un 500 en vez de un "está mal escrito".
    const DIA = /^\d{4}-\d{2}-\d{2}$/;
    if (!DIA.test(desde ?? '') || !DIA.test(hasta ?? '')) {
      throw new BadRequestException('El rango va como 2026-08-14');
    }
    return this.peopleService.findDayNotes(user.company_id, desde, hasta);
  }

  @Permiso('personal')
  @Post('day-notes')
  createDayNote(@Body() dto: CreateDayNoteDto, @CurrentUser() user: User) {
    this.logger.info(`POST /people/day-notes ${dto.day}`);
    return this.peopleService.createDayNote(dto, user.company_id);
  }

  @Permiso('personal')
  @Patch('day-notes/:id')
  updateDayNote(
    @Param('id') id: string,
    @Body() dto: UpdateDayNoteDto,
    @CurrentUser() user: User,
  ) {
    return this.peopleService.updateDayNote(+id, dto, user.company_id);
  }

  @Permiso('personal')
  @Delete('day-notes/:id')
  removeDayNote(@Param('id') id: string, @CurrentUser() user: User) {
    return this.peopleService.removeDayNote(+id, user.company_id);
  }

  // ---- Personas ----

  @Permiso('personal')
  @Get()
  findAll(@CurrentUser() user: User) {
    this.logger.info(`GET /people with user ${user.id}`);
    return this.peopleService.findAll(user.company_id);
  }

  @Permiso('personal')
  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: User) {
    this.logger.info(`GET /people/${id}`);
    return this.peopleService.findOne(+id, user.company_id);
  }

  @Permiso('personal')
  @Post()
  create(@Body() dto: CreatePersonDto, @CurrentUser() user: User) {
    this.logger.info(`POST /people with ${logSafe(dto)}`);
    return this.peopleService.create(dto, user.company_id);
  }

  @Permiso('personal')
  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdatePersonDto,
    @CurrentUser() user: User,
  ) {
    this.logger.info(`PATCH /people/${id} with ${logSafe(dto)}`);
    // El tipo no se cambia de pasada: si viene otro, queda en el historial
    // desde hoy (doc 10 §12). La ficha nueva lo cambia por la ventana.
    const { default_kind, ...resto } = dto;
    if (default_kind === 'planta' || default_kind === 'freelance') {
      await this.tipos.cambiarSiEsOtro(
        user.company_id,
        +id,
        default_kind,
        user,
      );
    }
    return this.peopleService.update(+id, resto, user.company_id);
  }

  @Permiso('personal')
  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: User) {
    this.logger.info(`DELETE /people/${id}`);
    return this.peopleService.remove(+id, user.company_id);
  }
}
