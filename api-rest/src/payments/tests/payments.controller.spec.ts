import { Test, TestingModule } from '@nestjs/testing';
import { PinoLogger } from 'nestjs-pino';
import { AlcanceDeRecepcion } from 'src/clients/alcance-de-recepcion';
import { ChoquesDeFechaService } from 'src/quotations/choques/choques.service';
import { mockPinoLogger, provideMock } from '../../testing/mocks';
import { LeerComprobanteService } from '../comprobantes/leer-comprobante.service';
import { OrdenarPagosService } from '../ordenar/ordenar-pagos.service';
import { PaymentsController } from '../payments.controller';
import { PaymentsService } from '../payments.service';
import { SobranteAlRegistrarService } from '../registrar/sobrante-al-registrar.service';

// Esqueleto reparado (Fase 2 Bloque B): el controller se construye con
// sus servicios mockeados — nunca instanciar servicios reales acá.
describe('PaymentsController', () => {
  let controller: PaymentsController;
  const revisarLaExclusividad = jest.fn();
  const createPaymentPlan = jest.fn();

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PaymentsController],
      providers: [
        // Lo que ve recepción (doc 21).
        {
          provide: AlcanceDeRecepcion,
          useValue: {
            veLaCotizacion: jest.fn().mockResolvedValue(true),
            veLosMontos: jest.fn().mockResolvedValue(true),
          },
        },
        provideMock(PaymentsService, { createPaymentPlan }),
        // La varita y BelIA que lee el comprobante (doc 14, 10-12-2026).
        provideMock(OrdenarPagosService),
        provideMock(SobranteAlRegistrarService),
        provideMock(LeerComprobanteService),
        // Un día exclusivo es de un solo evento (doc 28 §82).
        provideMock(ChoquesDeFechaService, { revisarLaExclusividad }),
        { provide: PinoLogger, useValue: mockPinoLogger() },
      ],
    }).compile();

    controller = module.get<PaymentsController>(PaymentsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('guardar el plan acepta: si el día es exclusivo de otro, no arma las cuotas', async () => {
    revisarLaExclusividad.mockRejectedValueOnce(new Error('es exclusiva'));
    await expect(
      controller.createPaymentPlan({ quotation_id: 'q1', payments: [] }, {
        id: 'u1',
        company_id: 1,
      } as never),
    ).rejects.toThrow('es exclusiva');
    expect(revisarLaExclusividad).toHaveBeenCalledWith(1, 'q1', {
      quotation_status: 'aceptada',
    });
    expect(createPaymentPlan).not.toHaveBeenCalled();
  });
});
