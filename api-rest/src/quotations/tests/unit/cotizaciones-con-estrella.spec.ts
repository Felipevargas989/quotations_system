import { ForbiddenException } from '@nestjs/common';
import type { UpdateQuotationDto } from 'src/quotations/dto/update-quotation.dto';
import { QuotationsService } from '../../quotations.service';

// Con la estrella apagada (doc 22 §16), cambiar el estado y borrar se
// revisan como cierre; un cambio de otra cosa, no.
describe('QuotationsService: cotizaciones con estrella', () => {
  const exigirQueLaCambie = jest
    .fn()
    .mockRejectedValue(new ForbiddenException('con estrella'));
  const data = {
    company_id: 1,
    request_type: 'cotizacion',
    quotation_status: 'enviada',
    total_amount: 24_580_000,
    clients: { client_type: 'Club Adulto Mayor' },
  };
  const service = Object.assign(
    Object.create(QuotationsService.prototype) as object,
    {
      alcance: { exigirQueLaCambie },
      logger: { info: jest.fn(), error: jest.fn(), warn: jest.fn() },
      quotationsRepository: {
        findOne: jest.fn().mockResolvedValue({ data, error: null }),
      },
    },
  ) as unknown as QuotationsService;

  it.each([
    [{ quotation_status: 'rechazada' }, true],
    [{ quotation_status: 'enviada', people_count: 20 }, false],
    [{ people_count: 20 }, false],
  ])('editar %j: cierra = %s', async (cambio, cierra) => {
    await expect(
      service.update('q1', cambio as UpdateQuotationDto, 1, 'operaciones'),
    ).rejects.toThrow('con estrella');
    expect(exigirQueLaCambie).toHaveBeenLastCalledWith(
      { role: 'operaciones', company_id: 1 },
      data,
      cierra,
    );
  });

  it('borrar es un cierre', async () => {
    await expect(service.remove('q1', 1, 'operaciones')).rejects.toThrow(
      'con estrella',
    );
    expect(exigirQueLaCambie).toHaveBeenLastCalledWith(
      expect.anything(),
      data,
      true,
    );
  });
});
