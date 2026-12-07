import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateQuotationPublicDto } from '../../dto/create-quotation-public.dto';
import { CreateQuotationDto } from '../../dto/create-quotation.dto';
import { UpdateQuotationDto } from '../../dto/update-quotation.dto';

// LA CASILLA «REQUIERE FACTURA» SE RETIRÓ (doc 19 §9.67, 07-12-2026;
// migración 238). La vitrina vieja la sigue mandando al duplicar mientras
// el motor nuevo ya está arriba: el motor la acepta (sin 400) y la bota,
// para que nunca llegue a la base, donde la columna ya no existe.
describe('requiere factura: se acepta y no llega a la base', () => {
  const opciones = { whitelist: true, forbidNonWhitelisted: true };
  const base = {
    client_id: 'c1',
    event_type: 'Matrimonio',
    people_count: 80,
    event_date: '2026-12-12',
    quotation_status: 'solicitada',
    request_type: 'cotizacion',
  };

  it('al crear (Duplicar de la vitrina vieja) no da error y no viaja', async () => {
    const dto = plainToInstance(CreateQuotationDto, {
      ...base,
      requires_invoice: true,
    });
    const errores = await validate(dto, opciones);
    expect(errores.map((e) => e.property)).not.toContain('requires_invoice');
    expect(dto.requires_invoice).toBeUndefined();
    expect(JSON.stringify(dto)).not.toContain('requires_invoice');
  });

  it('al editar tampoco: el parche llega sin ella', async () => {
    const dto = plainToInstance(UpdateQuotationDto, {
      requires_invoice: false,
      people_count: 90,
    });
    const errores = await validate(dto, opciones);
    expect(errores.map((e) => e.property)).not.toContain('requires_invoice');
    expect(JSON.stringify(dto)).toBe('{"people_count":90}');
  });

  it('el formulario público tampoco la deja pasar a la base', async () => {
    const dto = plainToInstance(CreateQuotationPublicDto, {
      requires_invoice: true,
    });
    const errores = await validate(dto, opciones);
    expect(errores.map((e) => e.property)).not.toContain('requires_invoice');
    expect(JSON.stringify(dto)).not.toContain('requires_invoice');
  });

  it('sin la casilla, nada cambia', async () => {
    const dto = plainToInstance(CreateQuotationDto, base);
    const errores = await validate(dto, opciones);
    expect(errores).toEqual([]);
    expect(JSON.stringify(dto)).not.toContain('requires_invoice');
  });
});
