import { BadRequestException } from '@nestjs/common';
import type { PinoLogger } from 'nestjs-pino';
import type { QuotationFollowupsService } from 'src/quotation-followups/quotation-followups.service';
import type { User } from 'src/users/entities/user.entity';
import type { Quotation } from '../../entities/quotation.entity';
import { RevisionDelEnvioService } from '../../revision-del-envio.service';
import type { RevisionDelServicioRepository } from '../../revision-del-servicio.repository';

// «Revisado, sale igual» (doc 13): sin motivo frena; con motivo anota en la
// bitácora con el nombre de quien envía y los graves pasan a avisos.
const secciones = new Map([
  [
    'Almuerzo',
    new Map([
      ['1', 'Fijos'],
      ['5', 'Postres'],
      ['4', 'Ensaladas'],
    ]),
  ],
]);
const q = {
  id: 'q-833',
  quotation_number: 833,
  event_date: '2099-12-14T00:00:00Z',
  event_end_date: null,
  people_count: 40,
  children_count: 0,
  items: {
    variable_services: [
      {
        day: 1,
        category: 'Almuerzo',
        people: 40,
        items: [{ codigo: '1' }, { codigo: '4' }, { codigo: '5' }],
      },
    ],
  },
} as unknown as Quotation;
const user = { id: 'u1', company_id: 1, full_name: 'Camila' } as User;

const armar = () => {
  const create = jest.fn().mockResolvedValue({});
  const s = new RevisionDelEnvioService(
    {
      secciones: jest.fn().mockResolvedValue(secciones),
    } as unknown as RevisionDelServicioRepository,
    { create } as unknown as QuotationFollowupsService,
    { setContext: jest.fn(), info: jest.fn() } as unknown as PinoLogger,
  );
  return { s, create };
};

describe('RevisionDelEnvioService.revisarParaEnviar', () => {
  it('sin motivo devuelve los graves y no anota nada', async () => {
    const { s, create } = armar();
    const r = await s.revisarParaEnviar(q, user);
    expect(r.graves[0]).toMatch(/sin plato de fondo/);
    expect(create).not.toHaveBeenCalled();
  });

  it('con motivo anota en la bitácora y los graves pasan a avisos', async () => {
    const { s, create } = armar();
    const r = await s.revisarParaEnviar(
      q,
      user,
      'Almuerzo vegetariano, el cliente lo pidió así',
    );
    expect(r.graves).toEqual([]);
    expect(r.sale_igual).toBe(true);
    expect(r.avisos[0]).toMatch(/sin plato de fondo/);
    expect(create).toHaveBeenCalledWith(user, {
      quotation_id: 'q-833',
      tipo: 'otro',
      note: expect.stringMatching(
        /^Revisado, sale igual\..*Motivo: Almuerzo vegetariano/,
      ),
    });
  });

  it('un motivo de una letra no vale', async () => {
    const { s } = armar();
    await expect(s.revisarParaEnviar(q, user, 'ok')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
