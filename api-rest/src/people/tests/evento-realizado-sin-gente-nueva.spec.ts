import { BadRequestException } from '@nestjs/common';
import type { PeopleRepository } from '../people.repository';
import { PeopleService } from '../people.service';

// EN UN EVENTO REALIZADO NO SE PONE GENTE (Felipe, 30-11-2026). La #199
// de 2025, realizada, recibió dos filas el 09-11-2026 desde la
// Planificación. El motor ahora frena tanto la silla vacía como el alta
// con nombre; sin evento (el staff) sigue igual.

const armar = (estado: string) => {
  const repo = {
    esRecursoDeLaEmpresa: jest.fn().mockResolvedValue(true),
    esCotizacionDeLaEmpresa: jest.fn().mockResolvedValue(true),
    estadoDeLaCotizacion: jest.fn().mockResolvedValue(estado),
    findOne: jest.fn().mockResolvedValue({
      id: 13,
      company_id: 1,
      default_kind: 'freelance',
      default_role_id: 33,
      weekly_schedule: null,
      days_off: null,
    }),
    findDormida: jest.fn().mockResolvedValue(null),
    findSillaVacia: jest.fn().mockResolvedValue(null),
    addStaff: jest.fn().mockResolvedValue({ id: 1 }),
    updateStaff: jest.fn().mockResolvedValue({ id: 1 }),
  };
  const logger = { setContext: jest.fn(), info: jest.fn(), warn: jest.fn() };
  const service = new PeopleService(
    repo as unknown as PeopleRepository,
    logger as never,
  );
  return { service, repo };
};

describe('evento realizado: no se le carga gente', () => {
  it('una persona en un evento realizado se rechaza sin insertar', async () => {
    const { service, repo } = armar('realizada');
    await expect(
      service.addStaff(
        { person_id: 13, quotation_id: 'q199', day: '2025-09-30', role_id: 33 },
        1,
      ),
    ).rejects.toThrow(BadRequestException);
    expect(repo.addStaff).not.toHaveBeenCalled();
  });

  it('una silla vacía en un evento realizado también se rechaza', async () => {
    const { service, repo } = armar('realizada');
    await expect(
      service.addStaff(
        {
          person_id: null,
          quotation_id: 'q199',
          day: '2025-09-30',
          role_id: 33,
        },
        1,
      ),
    ).rejects.toThrow(BadRequestException);
    expect(repo.addStaff).not.toHaveBeenCalled();
  });

  it('en un evento aceptado se sigue pudiendo', async () => {
    const { service, repo } = armar('aceptada');
    await service.addStaff(
      { person_id: 13, quotation_id: 'q712', day: '2026-12-01', role_id: 33 },
      1,
    );
    expect(repo.addStaff).toHaveBeenCalledTimes(1);
  });

  it('sin evento (staff) no se pregunta el estado', async () => {
    const { service, repo } = armar('realizada');
    await service.addStaff(
      { person_id: 13, day: '2026-12-01', role_id: 33 },
      1,
    );
    expect(repo.estadoDeLaCotizacion).not.toHaveBeenCalled();
    expect(repo.addStaff).toHaveBeenCalledTimes(1);
  });
});
