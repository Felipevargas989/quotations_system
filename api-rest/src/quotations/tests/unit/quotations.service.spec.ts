import { ForbiddenException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PinoLogger } from 'nestjs-pino';
import {
  AlcanceDeRecepcion,
  noLoTrabaja,
} from 'src/clients/alcance-de-recepcion';
import { ClientsService } from 'src/clients/clients.service';
import { ConsultasService } from 'src/consultas/consultas.service';
import { EmailService } from 'src/email/email.service';
import { CreatePaymentDto } from 'src/payments/dto/create-payment.dto';
import { PaymentsService } from 'src/payments/payments.service';
import {
  QuotationStatus,
  RequestType,
} from 'src/quotations/constants/constants';
import { UpdateQuotationDto } from 'src/quotations/dto/update-quotation.dto';
import { QuotationsRepository } from 'src/quotations/quotations.repository';
import { RefundsService } from 'src/refunds/refunds.service';
import { StorageService } from 'src/storage/storage.service';
import { UserRole } from 'src/users/entities/user.entity';
import { UsersService } from 'src/users/users.service';
import { PortalReceiptsRepository } from '../../portal-receipts.controller';
import { QuotationsService } from '../../quotations.service';

describe('QuotationsService', () => {
  // service to test
  let service: QuotationsService;

  // mock dependencies
  let quotationsRepositoryMock: jest.Mocked<QuotationsRepository>;
  let refundsServiceMock: jest.Mocked<RefundsService>;
  let paymentsServiceMock: jest.Mocked<PaymentsService>;
  let clientsServiceMock: jest.Mocked<ClientsService>;
  let emailServiceMock: jest.Mocked<EmailService>;
  let usersServiceMock: jest.Mocked<UsersService>;
  let loggerMock: jest.Mocked<PinoLogger>;
  let alcanceMock: {
    trabaja: jest.Mock;
    exigirQueLaCambie: jest.Mock;
    exigirElTipoDelCliente: jest.Mock;
  };

  beforeEach(async () => {
    // Create mock objects
    quotationsRepositoryMock = {
      findOne: jest.fn(),
      findAll: jest.fn(),
      // create: jest.fn(),
      update: jest.fn(),
      // Ninguna es de una licitación, salvo que la prueba diga otra cosa.
      licitacionDe: jest.fn().mockResolvedValue(null),
      // delete: jest.fn(),
    } as any;

    refundsServiceMock = {
      create: jest.fn(),
      // Tarea #42 (compensación): update() consulta los reembolsos
      // pendientes antes de crear deuda nueva. Sin reembolsos (lista
      // vacía), el comportamiento es el de siempre — que es justo lo
      // que estas pruebas verifican.
      findPendingByQuotation: jest.fn().mockResolvedValue([]),
      // findAll: jest.fn(),
      // findOne: jest.fn(),
      // update: jest.fn(),
    } as any;

    paymentsServiceMock = {
      findAllPaymentsFromQuotation: jest.fn(),
      createPayment: jest.fn(),
      // Tras crear la cuota nueva, se vuelve a llenar contra el total nuevo.
      rellenarCuotas: jest.fn().mockResolvedValue(undefined),
      update: jest.fn(),
      // Cuotas que se llenan (doc 14): el reparto real se prueba en
      // reparto-del-cambio-de-total.spec.ts. Acá basta su contrato: sin
      // cuotas, la rebaja entera es reembolso y el alza entera es cuota
      // nueva.
      // El plan mantiene su forma (doc 14): el reparto real se prueba en
      // cuotas-que-se-llenan(.servicio).spec.ts. Acá basta su contrato:
      // sin cuotas, la rebaja entera es reembolso y el alza entera es
      // cuota nueva.
      cambiarTotalDelPlan: jest
        .fn()
        .mockImplementation((_id: string, diferencia: number) =>
          Promise.resolve(
            diferencia < 0
              ? { reembolso: -diferencia, cuotaNueva: 0 }
              : { reembolso: 0, cuotaNueva: diferencia },
          ),
        ),
      // findAll: jest.fn(),
      // findOne: jest.fn(),
      // update: jest.fn(),
    } as any;

    clientsServiceMock = {
      // findOne: jest.fn(),
      // create: jest.fn(),
      // update: jest.fn(),
      // findAll: jest.fn(),
    } as any;

    emailServiceMock = {
      // sendEmail: jest.fn(),
    } as any;

    usersServiceMock = {
      // findOne: jest.fn(),
      // findAll: jest.fn(),
      // create: jest.fn(),
      // update: jest.fn(),
    } as any;

    loggerMock = {
      info: jest.fn(),
      error: jest.fn(),
      // warn: jest.fn(),
      // debug: jest.fn(),
      setContext: jest.fn(),
    } as any;

    // Lo de fábrica (doc 22 §9): recepción trabaja los particulares y los
    // demás cargos, todos.
    alcanceMock = {
      // Como la de verdad: el tipo decide (la estrella se prueba en
      // `alcance-de-recepcion.spec.ts`).
      exigirQueLaCambie: jest.fn(
        async (
          s: { role?: string },
          q: { clients?: { client_type?: string | null } | null },
        ) => {
          const tipo = q.clients?.client_type;
          if (!(await alcanceMock.trabaja(s, tipo))) throw noLoTrabaja(tipo);
        },
      ),
      trabaja: jest.fn((s: { role?: string }, tipo?: string | null) =>
        Promise.resolve(
          s.role !== UserRole.RECEPCION || tipo === 'Particulares',
        ),
      ),
      exigirElTipoDelCliente: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        QuotationsService,
        {
          provide: QuotationsRepository,
          useValue: quotationsRepositoryMock,
        },
        {
          provide: RefundsService,
          useValue: refundsServiceMock,
        },
        {
          provide: PaymentsService,
          useValue: paymentsServiceMock,
        },
        {
          provide: ClientsService,
          useValue: clientsServiceMock,
        },
        {
          provide: EmailService,
          useValue: emailServiceMock,
        },
        {
          provide: UsersService,
          useValue: usersServiceMock,
        },
        {
          provide: StorageService,
          useValue: { upload: jest.fn() } as any,
        },
        // El embudo de consultas (05-09): acá no filtra nada.
        {
          provide: ConsultasService,
          useValue: { embudoPara: jest.fn().mockResolvedValue(null) },
        },
        {
          provide: PortalReceiptsRepository,
          useValue: {
            insert: jest.fn(),
            pendingPaymentIds: jest.fn().mockResolvedValue(new Set()),
          } as any,
        },
        {
          provide: PinoLogger,
          useValue: loggerMock,
        },
        // Lo que trabaja recepción (doc 21): «Particulares» es particular.
        {
          provide: AlcanceDeRecepcion,
          useValue: alcanceMock,
        },
      ],
    }).compile();

    service = module.get<QuotationsService>(QuotationsService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('checkConflictsWithExistingQuotations()', () => {
    // Felipe (18-08): "el requerimiento se cuenta a él solo". Al editar,
    // la propia fila no es un choque; otra en la misma fecha, sí.
    const fila = (id: string) =>
      ({
        id,
        event_date: '2026-09-09T00:00:00Z',
        event_end_date: null,
      }) as never;

    it('editando, se excluye a sí misma: sola en el día no hay choque', async () => {
      quotationsRepositoryMock.findAll.mockResolvedValue([fila('yo')] as never);
      const r = await service.checkConflictsWithExistingQuotations(
        { event_date: '2026-09-09', exclude_id: 'yo' } as never,
        1,
      );
      expect(r.has_conflicts).toBe(false);
    });

    it('otra cotización en la misma fecha sigue chocando', async () => {
      quotationsRepositoryMock.findAll.mockResolvedValue([
        fila('yo'),
        fila('otra'),
      ] as never);
      const r = await service.checkConflictsWithExistingQuotations(
        { event_date: '2026-09-09', exclude_id: 'yo' } as never,
        1,
      );
      expect(r.has_conflicts).toBe(true);
    });

    it('sin exclude_id (creando) se cuenta todo, como siempre', async () => {
      quotationsRepositoryMock.findAll.mockResolvedValue([fila('a')] as never);
      const r = await service.checkConflictsWithExistingQuotations(
        { event_date: '2026-09-09' } as never,
        1,
      );
      expect(r.has_conflicts).toBe(true);
    });
  });

  describe('update()', () => {
    it('when quotation query thorugh an error, it should throw an error', async () => {
      quotationsRepositoryMock.findOne.mockResolvedValue({
        error: new Error(),
      });

      // await service.update('1', {}, 1);
      await expect(service.update('1', {}, 1)).rejects.toThrow();
    });

    it('when quotation is null, it should throw an error', async () => {
      quotationsRepositoryMock.findOne.mockResolvedValue({
        data: null,
        error: null,
      });

      await expect(service.update('1', {}, 1)).rejects.toThrow(
        'Quotation not found',
      );
    });

    // El candado de recepción (12-08). Se prueba acá porque la regla
    // mira el tipo GUARDADO de la cotización, no el parche: el
    // controlador no puede decidirlo solo.
    describe('candado de recepción', () => {
      it('recepción NO puede editar una cotización', async () => {
        quotationsRepositoryMock.findOne.mockResolvedValue({
          data: {
            quotation_status: QuotationStatus.EN_NEGOCIACION,
            request_type: RequestType.COTIZACION,
          },
          error: null,
        });

        await expect(
          service.update('1', {}, 1, UserRole.RECEPCION),
        ).rejects.toThrow(ForbiddenException);
        expect(quotationsRepositoryMock.update).not.toHaveBeenCalled();
      });

      it('recepción SÍ puede editar un requerimiento', async () => {
        quotationsRepositoryMock.findOne.mockResolvedValue({
          data: {
            quotation_status: QuotationStatus.EN_NEGOCIACION,
            request_type: RequestType.REQUERIMIENTO,
          },
          error: null,
        });

        await service.update('1', {}, 1, UserRole.RECEPCION);

        expect(quotationsRepositoryMock.update).toHaveBeenCalled();
      });

      // Doc 21 (04-11-2026): recepción también cotiza a los particulares.
      const deParticular = (c: Record<string, unknown> = {}) => ({
        data: {
          quotation_status: QuotationStatus.ENVIADA,
          request_type: RequestType.COTIZACION,
          clients: { client_type: 'Particulares' },
          ...c,
        },
        error: null,
      });

      it('recepción SÍ edita una cotización de un particular', async () => {
        quotationsRepositoryMock.findOne.mockResolvedValue(deParticular());
        await service.update(
          '1',
          { quotation_status: QuotationStatus.EN_NEGOCIACION } as never,
          1,
          UserRole.RECEPCION,
        );
        expect(quotationsRepositoryMock.update).toHaveBeenCalled();
      });

      it('pero sin descuento, sin aceptarla y sin tocar una aceptada', async () => {
        quotationsRepositoryMock.findOne.mockResolvedValue(deParticular());
        await expect(
          service.update(
            '1',
            { discount_percentage: 10 } as never,
            1,
            UserRole.RECEPCION,
          ),
        ).rejects.toThrow('descuentos');
        await expect(
          service.update(
            '1',
            { quotation_status: QuotationStatus.ACEPTADA } as never,
            1,
            UserRole.RECEPCION,
          ),
        ).rejects.toThrow('operaciones');
        quotationsRepositoryMock.findOne.mockResolvedValue(
          deParticular({ quotation_status: QuotationStatus.ACEPTADA }),
        );
        await expect(
          service.update('1', {}, 1, UserRole.RECEPCION),
        ).rejects.toThrow('Post-Venta');
        expect(quotationsRepositoryMock.update).not.toHaveBeenCalled();
      });

      it('el descuento que ya dio quien vende viaja igual al guardar', async () => {
        quotationsRepositoryMock.findOne.mockResolvedValue(
          deParticular({ discount_percentage: 10, discount_amount: 0 }),
        );
        await service.update(
          '1',
          { people_count: 40, discount_percentage: 10 } as never,
          1,
          UserRole.RECEPCION,
        );
        expect(quotationsRepositoryMock.update).toHaveBeenCalled();
        await expect(
          service.update(
            '1',
            { discount_percentage: 15 } as never,
            1,
            UserRole.RECEPCION,
          ),
        ).rejects.toThrow('descuentos');
      });

      it('no pasa a cotización el requerimiento de una empresa', async () => {
        quotationsRepositoryMock.findOne.mockResolvedValue(
          deParticular({
            request_type: RequestType.REQUERIMIENTO,
            clients: { client_type: 'Empresas' },
          }),
        );
        await expect(
          service.update(
            '1',
            { request_type: RequestType.COTIZACION } as never,
            1,
            UserRole.RECEPCION,
          ),
        ).rejects.toThrow('«Empresas»');
        expect(quotationsRepositoryMock.update).not.toHaveBeenCalled();
      });

      // Doc 22 §9: lo del tipo vale para cada cargo, con sus interruptores.
      it('cancelar una se revisa como cierre; cambiar las personas, no', async () => {
        quotationsRepositoryMock.findOne.mockResolvedValue({
          data: {
            company_id: 1,
            request_type: 'cotizacion',
            quotation_status: 'enviada',
            clients: { client_type: 'Particulares' },
          },
          error: null,
        } as never);
        alcanceMock.exigirQueLaCambie.mockRejectedValue(
          new ForbiddenException('con estrella'),
        );
        for (const [cambio, cierra] of [
          [{ quotation_status: 'rechazada' }, true],
          [{ people_count: 20 }, false],
        ] as const) {
          await expect(
            service.update('q1', cambio as never, 1, 'operaciones'),
          ).rejects.toThrow('con estrella');
          expect(alcanceMock.exigirQueLaCambie).toHaveBeenLastCalledWith(
            expect.anything(),
            expect.anything(),
            cierra,
          );
        }
        await expect(service.remove('q1', 1, 'operaciones')).rejects.toThrow(
          'con estrella',
        );
      });

      it('un vendedor con «Empresas» apagado no edita ni borra una de empresa', async () => {
        alcanceMock.trabaja.mockImplementation((_s, tipo?: string | null) =>
          Promise.resolve(tipo !== 'Empresas'),
        );
        quotationsRepositoryMock.findOne.mockResolvedValue(
          deParticular({ company_id: 1, clients: { client_type: 'Empresas' } }),
        );
        await expect(
          service.update('1', {}, 1, UserRole.VENDEDOR),
        ).rejects.toThrow('«Empresas»');
        await expect(service.remove('1', 1, UserRole.VENDEDOR)).rejects.toThrow(
          '«Empresas»',
        );
        expect(quotationsRepositoryMock.update).not.toHaveBeenCalled();
        // Un requerimiento de empresa sí: son de todos.
        quotationsRepositoryMock.findOne.mockResolvedValue(
          deParticular({
            request_type: RequestType.REQUERIMIENTO,
            clients: { client_type: 'Empresas' },
          }),
        );
        await service.update('1', {}, 1, UserRole.VENDEDOR);
        expect(quotationsRepositoryMock.update).toHaveBeenCalled();
      });

      it('ni la pasa a un cliente que no es particular', async () => {
        quotationsRepositoryMock.findOne.mockResolvedValue(deParticular());
        alcanceMock.exigirElTipoDelCliente.mockRejectedValueOnce(
          new ForbiddenException('Recepción cotiza a clientes particulares'),
        );
        await expect(
          service.update(
            '1',
            { client_id: 'c-empresa' } as never,
            1,
            UserRole.RECEPCION,
          ),
        ).rejects.toThrow(ForbiddenException);
        expect(alcanceMock.exigirElTipoDelCliente).toHaveBeenCalledWith(
          { role: UserRole.RECEPCION, company_id: 1 },
          'c-empresa',
        );
      });

      // Los llamados internos del backend (cron de seguimiento, portal
      // de pagos) no traen rol. Si el candado los frenara, se caería el
      // seguimiento automático — por eso esta prueba.
      it('sin rol (llamado interno) pasa igual', async () => {
        quotationsRepositoryMock.findOne.mockResolvedValue({
          data: {
            quotation_status: QuotationStatus.EN_NEGOCIACION,
            request_type: RequestType.COTIZACION,
          },
          error: null,
        });

        await service.update('1', {}, 1);

        expect(quotationsRepositoryMock.update).toHaveBeenCalled();
      });
    });

    // La cotización de una licitación se edita como cualquiera desde la
    // decisión 69 del doc 17 (22-10): se le agrega a mano lo que se
    // subcontrata. Antes (decisión 35) era de solo lectura.
    describe('la cotización de una licitación', () => {
      it('se edita a mano: servicios, montos, personas y fechas', async () => {
        quotationsRepositoryMock.findOne.mockResolvedValue({
          data: {
            quotation_status: QuotationStatus.SOLICITADA,
            request_type: RequestType.COTIZACION,
          } as never,
          error: null,
        });
        quotationsRepositoryMock.licitacionDe.mockResolvedValue({
          id: 40,
          codigo: '1532886-5-LE26',
        });
        await service.update(
          '1',
          { people_count: 170 },
          1,
          UserRole.ADMINISTRADOR,
        );
        expect(quotationsRepositoryMock.licitacionDe).not.toHaveBeenCalled();
        expect(quotationsRepositoryMock.update).toHaveBeenCalled();
      });
    });

    it('when quotation status is differente from ACEPTADA and ENVIADA, it should execute the repo.update function', async () => {
      quotationsRepositoryMock.findOne.mockResolvedValue({
        data: {
          quotation_status: QuotationStatus.EN_NEGOCIACION,
        },
        error: null,
      });

      const params: UpdateQuotationDto = {
        quotation_status: QuotationStatus.EN_NEGOCIACION,
      };

      const quotation_id = '1';
      const company_id = 1;

      await service.update(quotation_id, params, company_id);

      // service.update.
      expect(quotationsRepositoryMock.update).toHaveBeenCalledWith(
        quotation_id,
        params,
        company_id,
      );
    });

    describe('if quotation_status is ACEPTADA', () => {
      it('si el reparto del plan falla, la cotización no se guarda con el plan a medias', async () => {
        quotationsRepositoryMock.findOne.mockResolvedValue({
          data: {
            quotation_status: QuotationStatus.ACEPTADA,
            total_amount: 100,
            subtotal_amount: 100,
            fixed_value: 100,
            items: { fixed_services: [{ precio: 100, quantity: 1 }] },
          },
          error: null,
        });
        paymentsServiceMock.cambiarTotalDelPlan.mockRejectedValueOnce(
          new Error('falló la base'),
        );

        await expect(
          service.update('1', { total_amount: 90, discount_amount: 10 }, 1),
        ).rejects.toThrow();
        expect(quotationsRepositoryMock.update).not.toHaveBeenCalled();
      });

      it('when quotation total_amount is the same as original, it should update the quotation', async () => {
        const quotation_id = '1';
        const company_id = 1;

        const params: UpdateQuotationDto = {
          total_amount: 100,
        };

        quotationsRepositoryMock.findOne.mockResolvedValue({
          data: {
            quotation_status: QuotationStatus.ACEPTADA,
            total_amount: 100,
            subtotal_amount: 100,
            fixed_value: 100,
            items: { fixed_services: [{ precio: 100, quantity: 1 }] },
          },
          error: null,
        });

        paymentsServiceMock.findAllPaymentsFromQuotation.mockReturnValue({
          data: null,
          error: null,
        });

        // await expect(service.update('1', params, 1)).rejects.toThrow();
        await service.update(quotation_id, params, 1);

        expect(quotationsRepositoryMock.update).toHaveBeenCalledWith(
          quotation_id,
          params,
          company_id,
        );
      });

      it('when new quotation total_amount is smaller than the original and not payments are created, it should create a refund and update the quotation', async () => {
        const quotation_id = '1';
        const company_id = 1;

        const originalAmount = 100;
        const newTotalAmount = 90;

        const params: UpdateQuotationDto = {
          total_amount: newTotalAmount,
          discount_amount: 10,
        };

        quotationsRepositoryMock.findOne.mockResolvedValue({
          data: {
            quotation_status: QuotationStatus.ACEPTADA,
            total_amount: originalAmount,
            subtotal_amount: 100,
            fixed_value: 100,
            items: { fixed_services: [{ precio: 100, quantity: 1 }] },
          },
          error: null,
        });

        paymentsServiceMock.findAllPaymentsFromQuotation.mockReturnValue({
          data: [],
          error: null,
        });

        // act
        await service.update(quotation_id, params, 1);

        // assert refund creation was called
        expect(refundsServiceMock.create).toHaveBeenCalledWith({
          amount: originalAmount - newTotalAmount,
          quotation_id: quotation_id,
        });

        // assert quotation update was called
        expect(quotationsRepositoryMock.update).toHaveBeenCalledWith(
          quotation_id,
          params,
          company_id,
        );
      });

      it('when new quotation total_amount is greather than the original and not payments are created, it should creates a new payment and update the quotation', async () => {
        const quotation_id = '1';
        const company_id = 1;

        const originalAmount = 90;
        const newTotalAmount = 100;

        const params: UpdateQuotationDto = {
          total_amount: newTotalAmount,
          subtotal_amount: 100,
          fixed_value: 100,
          items: { fixed_services: [], variable_services: [] } as never,
        };
        params.items = {
          fixed_services: [{ precio: 100, quantity: 1 }],
          variable_services: [],
        } as never;

        quotationsRepositoryMock.findOne.mockResolvedValue({
          data: {
            quotation_status: QuotationStatus.ACEPTADA,
            total_amount: originalAmount,
          },
          error: null,
        });

        paymentsServiceMock.findAllPaymentsFromQuotation.mockReturnValue({
          data: [],
          error: null,
        });

        // act
        await service.update(quotation_id, params, 1);

        // assert refund creation was not called
        expect(refundsServiceMock.create).toHaveBeenCalledTimes(0);

        // assert new payment was created
        const newPaymentPayload: Omit<CreatePaymentDto, 'notes'> = {
          quotation_id: quotation_id,
          amount: newTotalAmount - originalAmount,
        };
        expect(paymentsServiceMock.createPayment).toHaveBeenCalledWith(
          {
            ...newPaymentPayload,
            notes: 'Pago creado por diferencia de total_amount',
          },
          company_id,
        );
        expect(paymentsServiceMock.rellenarCuotas).toHaveBeenCalledWith(
          quotation_id,
          company_id,
          newTotalAmount,
        );

        // assert quotation update was called
        expect(quotationsRepositoryMock.update).toHaveBeenCalledWith(
          quotation_id,
          params,
          company_id,
        );
      });

      it('cuando sube el total y hay cuotas, reparte el alza entre ellas (cuotas que se llenan, doc 14)', async () => {
        const quotation_id = '1';
        const company_id = 1;

        const originalAmount = 90;
        const newTotalAmount = 100;

        const params: UpdateQuotationDto = {
          total_amount: newTotalAmount,
          subtotal_amount: 100,
          fixed_value: 100,
          items: { fixed_services: [], variable_services: [] } as never,
        };
        params.items = {
          fixed_services: [{ precio: 100, quantity: 1 }],
          variable_services: [],
        } as never;

        quotationsRepositoryMock.findOne.mockResolvedValue({
          data: {
            quotation_status: QuotationStatus.ACEPTADA,
            total_amount: originalAmount,
          },
          error: null,
        });

        const payments = [
          {
            id: 1,
            amount: 10,
          },
          {
            id: 2,
            amount: 20,
          },
        ];

        paymentsServiceMock.findAllPaymentsFromQuotation.mockReturnValue({
          data: payments,
          error: null,
        });
        // Hay cuotas vigentes: el alza entra en ellas, sin cuota nueva.
        paymentsServiceMock.cambiarTotalDelPlan.mockResolvedValueOnce({
          reembolso: 0,
          cuotaNueva: 0,
        });

        // act
        await service.update(quotation_id, params, 1);

        // assert refund creation was not called
        expect(refundsServiceMock.create).toHaveBeenCalledTimes(0);

        // assert new payment was not created
        expect(paymentsServiceMock.createPayment).toHaveBeenCalledTimes(0);

        // el alza va al reparto proporcional, ya no entera a la última
        expect(paymentsServiceMock.cambiarTotalDelPlan).toHaveBeenCalledWith(
          quotation_id,
          newTotalAmount - originalAmount,
          company_id,
        );
        expect(paymentsServiceMock.update).not.toHaveBeenCalled();

        // assert quotation update was called
        expect(quotationsRepositoryMock.update).toHaveBeenCalledWith(
          quotation_id,
          params,
          company_id,
        );
      });
    });
  });

  // ESTADO DE LA COSECHA (migración 63). Dos invariantes que en este
  // repo se sostienen en código de aplicación y no en la base: el
  // aislamiento por compañía, y que "Automático" no borre el rastro de
  // quién tocó la fila.
  describe('setHarvestStatus()', () => {
    const idCotizacion = 'q-1';

    it('guarda el estado y deja anotado quién y cuándo', async () => {
      quotationsRepositoryMock.findOne.mockResolvedValue({
        data: { id: idCotizacion, company_id: 7 },
        error: null,
      } as any);
      quotationsRepositoryMock.update.mockResolvedValue({} as any);

      const r = await service.setHarvestStatus(
        idCotizacion,
        7,
        'user-9',
        'en_gestion',
      );

      expect(r).toEqual({ ok: true, estado: 'en_gestion' });
      const cambios = quotationsRepositoryMock.update.mock
        .calls[0][1] as unknown as Record<string, unknown>;
      expect(cambios).toMatchObject({
        harvest_status: 'en_gestion',
        recontacted_by: 'user-9',
      });
      expect(cambios.recontacted_at).toEqual(expect.any(String));
    });

    it('volver a automático borra el estado pero NO el rastro', async () => {
      quotationsRepositoryMock.findOne.mockResolvedValue({
        data: { id: idCotizacion, company_id: 7 },
        error: null,
      } as any);
      quotationsRepositoryMock.update.mockResolvedValue({} as any);

      await service.setHarvestStatus(idCotizacion, 7, 'user-9', null);

      const cambios = quotationsRepositoryMock.update.mock
        .calls[0][1] as unknown as Record<string, unknown>;
      expect(cambios.harvest_status).toBeNull();
      expect(cambios.recontacted_by).toBe('user-9');
      expect(cambios.recontacted_at).toEqual(expect.any(String));
    });

    it('no toca una cotización de otra compañía', async () => {
      quotationsRepositoryMock.findOne.mockResolvedValue({
        data: { id: idCotizacion, company_id: 99 },
        error: null,
      } as any);

      await expect(
        service.setHarvestStatus(idCotizacion, 7, 'user-9', 'descartado'),
      ).rejects.toThrow('Quotation not found');
      expect(quotationsRepositoryMock.update).not.toHaveBeenCalled();
    });
  });
});
