import { CompaniesService } from '../companies.service';
import {
  condicionesDe,
  condicionesLimpias,
} from '../condiciones-de-la-reserva';
import type { UpdateCompanyDto } from '../dto/update-company.dto';

const texto = {
  puntos: [
    { titulo: ' Reserva ', texto: 'Con el 30%.', otra: 1 },
    { titulo: '', texto: ' ' },
  ],
  cierre: { titulo: '', texto: '' },
};
const limpio = {
  puntos: [{ titulo: 'Reserva', texto: 'Con el 30%.' }],
  cierre: null,
};

describe('las condiciones de la reserva (migración 252)', () => {
  it('limpia lo vacío y lo que no es del texto', () => {
    expect(condicionesLimpias(texto)).toEqual(limpio);
    expect(condicionesLimpias({ puntos: [] })).toBeNull();
    expect(condicionesLimpias('x')).toBeNull();
  });

  it('lo aceptado antes de que existieran no las lleva', () => {
    expect(condicionesDe({}, texto)).toEqual(limpio);
    expect(condicionesDe({ sin_condiciones: true }, texto)).toBeNull();
  });

  const servicio = (antes: unknown) => {
    const repo = {
      findOne: jest.fn().mockResolvedValue({
        data: { condiciones_reserva: antes },
        error: null,
      }),
      update: jest.fn().mockResolvedValue({ data: {}, error: null }),
      marcarAceptadasSinCondiciones: jest.fn().mockResolvedValue(undefined),
    };
    const logger = { setContext: jest.fn(), info: jest.fn(), error: jest.fn() };
    return { repo, s: new CompaniesService(repo as never, logger as never) };
  };
  const guardar = (c: unknown) =>
    ({ condiciones_reserva: c }) as unknown as UpdateCompanyDto;

  it('al escribirlas por primera vez marca lo ya aceptado, una sola vez', async () => {
    const primera = servicio(null);
    await primera.s.update(1, guardar(texto));
    expect(primera.repo.marcarAceptadasSinCondiciones).toHaveBeenCalledWith(1);
    expect(primera.repo.update).toHaveBeenCalledWith(1, {
      condiciones_reserva: limpio,
    });

    const despues = servicio(limpio);
    await despues.s.update(1, guardar(texto));
    expect(despues.repo.marcarAceptadasSinCondiciones).not.toHaveBeenCalled();
  });

  it('si no vienen, no las toca', async () => {
    const { s, repo } = servicio(null);
    await s.update(1, { name: 'X' } as UpdateCompanyDto);
    expect(repo.findOne).not.toHaveBeenCalled();
    expect(repo.update).toHaveBeenCalledWith(1, { name: 'X' });
  });
});
