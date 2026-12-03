import { BadRequestException } from '@nestjs/common';
import type { PeopleRepository } from '../people.repository';
import { PeopleService } from '../people.service';

// EL EVENTO REALIZADO PIDE CONFIRMAR (doc 10 §19, 03-12-2026; antes,
// desde el 30-11, se cerraba). La #199 de 2025, realizada, recibió dos
// filas el 09-11-2026 desde la Planificación. Ahora el personal de un
// realizado sin liquidar se corrige, pero agregar (silla o persona) pide
// `confirmar_realizado`; sin evento (el staff) sigue igual. Lo que cierra
// el personal es la liquidación (personal-se-cierra-al-liquidar.spec.ts).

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
    valorDelCargo: jest.fn().mockResolvedValue(null),
  };
  const logger = { setContext: jest.fn(), info: jest.fn(), warn: jest.fn() };
  const service = new PeopleService(
    repo as unknown as PeopleRepository,
    logger as never,
  );
  return { service, repo };
};

describe('evento realizado: agregar gente pide confirmar', () => {
  it('una persona en un evento realizado, sin confirmar, se rechaza sin insertar', async () => {
    const { service, repo } = armar('realizada');
    await expect(
      service.addStaff(
        { person_id: 13, quotation_id: 'q199', day: '2025-09-30', role_id: 33 },
        1,
      ),
    ).rejects.toThrow(BadRequestException);
    expect(repo.addStaff).not.toHaveBeenCalled();
  });

  it('una silla vacía en un evento realizado, sin confirmar, también se rechaza', async () => {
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

  it('con la confirmación de la pantalla, la persona y la silla entran', async () => {
    const { service, repo } = armar('realizada');
    await service.addStaff(
      {
        person_id: 13,
        quotation_id: 'q536',
        day: '2026-11-24',
        role_id: 33,
        confirmar_realizado: true,
      },
      1,
    );
    await service.addStaff(
      {
        person_id: null,
        quotation_id: 'q536',
        role_id: 33,
        confirmar_realizado: true,
      },
      1,
    );
    expect(repo.addStaff).toHaveBeenCalledTimes(2);
    // La confirmación no es columna: no llega a la base.
    expect(repo.addStaff).not.toHaveBeenCalledWith(
      expect.objectContaining({ confirmar_realizado: true }),
    );
  });

  it('el mensaje dice qué hacer', async () => {
    const { service } = armar('realizada');
    await expect(
      service.addStaff(
        { person_id: 13, quotation_id: 'q536', day: '2026-11-24' },
        1,
      ),
    ).rejects.toThrow('Este evento ya se realizó: confirma en la pantalla');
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
