import { Test, TestingModule } from '@nestjs/testing';
import { PinoLogger } from 'nestjs-pino';
import { CierresDeCabanasService } from 'src/aloha/cierres/cierres.service';
import { ClientsService } from 'src/clients/clients.service';
import { ConsultasService } from 'src/consultas/consultas.service';
import { EmailService } from 'src/email/email.service';
import { PaymentsService } from 'src/payments/payments.service';
import { QuotationFollowupsService } from 'src/quotation-followups/quotation-followups.service';
import { QuotationStatus } from 'src/quotations/constants/constants';
import { QuotationsRepository } from 'src/quotations/quotations.repository';
import { RefundsService } from 'src/refunds/refunds.service';
import { StorageService } from 'src/storage/storage.service';
import { User, UserRole } from 'src/users/entities/user.entity';
import { UsersService } from 'src/users/users.service';
import { PortalReceiptsRepository } from '../../portal-receipts.controller';
import { QuotationsService } from '../../quotations.service';

// LAS CABAÑAS SE LIBERAN SOLAS (doc 26 §5.2; Felipe, 01-12-2026): al
// salir de aceptada o cambiar la fecha, Eventia cancela en Aloha las
// cabañas que cerró y lo anota en el Seguimiento a nombre de BelIA.
describe('QuotationsService: las cabañas de Aloha se liberan solas', () => {
  let service: QuotationsService;
  let liberarSolas: jest.Mock;
  let crearComoBelia: jest.Mock;

  const camila = {
    id: 'user-camila',
    email: 'camila@valledelsol.cl',
    role: UserRole.ADMINISTRADOR,
    company_id: 1,
  } as User;

  const armar = async (
    estado: QuotationStatus,
    liberadas: { liberadas: string[]; fallidas: number } | null = {
      liberadas: ['VDSQ-000700', 'VDSQ-000701'],
      fallidas: 0,
    },
  ) => {
    const repo = {
      findOne: jest.fn().mockResolvedValue({
        data: {
          id: 'q-7',
          company_id: 1,
          quotation_status: estado,
          event_date: '2026-12-14T00:00:00+00:00',
        },
        error: null,
      }),
      update: jest.fn().mockResolvedValue({ id: 'q-7' }),
      cerrarCompromisosDeLaVenta: jest.fn().mockResolvedValue(0),
      findContactById: jest.fn().mockResolvedValue(null),
      findContactByName: jest.fn().mockResolvedValue(null),
    };
    liberarSolas = jest.fn().mockResolvedValue(liberadas);
    crearComoBelia = jest.fn().mockResolvedValue(undefined);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        QuotationsService,
        { provide: QuotationsRepository, useValue: repo },
        {
          provide: RefundsService,
          useValue: { findPendingByQuotation: jest.fn().mockResolvedValue([]) },
        },
        {
          provide: PaymentsService,
          useValue: {
            findAllPaymentsFromQuotation: jest
              .fn()
              .mockResolvedValue({ data: [], error: null }),
            deletePaymentPlan: jest.fn(),
            cerrarPlanAlAnular: jest.fn(),
          },
        },
        { provide: ClientsService, useValue: {} },
        { provide: EmailService, useValue: { sendEmail: jest.fn() } },
        { provide: UsersService, useValue: {} },
        { provide: StorageService, useValue: {} },
        {
          provide: ConsultasService,
          useValue: { embudoPara: jest.fn().mockResolvedValue(null) },
        },
        {
          provide: PortalReceiptsRepository,
          useValue: { pendingPaymentIds: jest.fn() },
        },
        {
          provide: QuotationFollowupsService,
          useValue: {
            registrarCambioDeEstado: jest.fn().mockResolvedValue(undefined),
            crearComoBelia,
          },
        },
        { provide: CierresDeCabanasService, useValue: { liberarSolas } },
        {
          provide: PinoLogger,
          useValue: {
            setContext: jest.fn(),
            error: jest.fn(),
            info: jest.fn(),
            warn: jest.fn(),
          },
        },
      ],
    }).compile();
    service = module.get<QuotationsService>(QuotationsService);
  };

  const guardar = (cambio: Record<string, unknown>) =>
    service.update(
      'q-7',
      cambio as never,
      1,
      'administrador',
      undefined,
      camila,
    );

  it('al anular, libera y lo anota con los códigos', async () => {
    await armar(QuotationStatus.ACEPTADA);
    await guardar({
      quotation_status: QuotationStatus.CANCELADA,
      loss_reason: 'clima',
    });
    expect(liberarSolas).toHaveBeenCalledWith(1, 'q-7');
    expect(crearComoBelia).toHaveBeenCalledWith(
      1,
      expect.objectContaining({
        quotation_id: 'q-7',
        note: 'Se liberaron 2 cabañas en Aloha porque pasó a Anulada (VDSQ-000700, VDSQ-000701).',
      }),
    );
  });

  it('al cambiar la fecha también libera', async () => {
    await armar(QuotationStatus.ACEPTADA);
    await guardar({ event_date: '2026-12-21' });
    expect(liberarSolas).toHaveBeenCalledWith(1, 'q-7');
    const [, nota] = crearComoBelia.mock.calls[0] as [number, { note: string }];
    expect(nota.note).toContain('cambió la fecha del evento');
  });

  it('la misma fecha, otro guardado o marcar realizado no liberan', async () => {
    await armar(QuotationStatus.ACEPTADA);
    await guardar({ event_date: '2026-12-14' });
    await guardar({ observations: 'Llega a las 10' });
    await guardar({ quotation_status: QuotationStatus.ACEPTADA });
    expect(liberarSolas).not.toHaveBeenCalled();
  });

  it('sin cabañas cerradas no anota nada', async () => {
    await armar(QuotationStatus.ACEPTADA, null);
    await guardar({ event_date: '2026-12-21' });
    expect(crearComoBelia).not.toHaveBeenCalled();
  });
});
