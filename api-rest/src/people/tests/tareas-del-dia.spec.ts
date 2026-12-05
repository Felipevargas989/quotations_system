import { BadRequestException, NotFoundException } from '@nestjs/common';
import { TareasDelDiaRepository } from '../tareas-del-dia.repository';
import { TareasDelDiaService } from '../tareas-del-dia.service';
import { baseEnMemoria, type Fila } from './base-en-memoria';

/**
 * LAS TAREAS DEL PLAN DEL DÍA (doc 10 §21, 05-12-2026). Corre el
 * repositorio de verdad contra una base en memoria con dos empresas.
 */
const DIA = '2026-12-05';

function armar() {
  const tablas: Record<string, Fila[]> = {
    people: [
      { id: 7, company_id: 1, name: 'Camila Alvarez' },
      { id: 8, company_id: 1, name: 'Fabiola Aguayo' },
      { id: 15, company_id: 1, name: 'Soledad Molina' },
      { id: 90, company_id: 2, name: 'De otra empresa' },
    ],
    tareas_de_la_persona: [],
    tareas_generales_del_dia: [
      { id: 1, company_id: 2, fecha: DIA, texto: 'Ajeno' },
    ],
  };
  const logger = { setContext: jest.fn(), info: jest.fn(), error: jest.fn() };
  const repo = new TareasDelDiaRepository(
    baseEnMemoria(tablas) as never,
    logger as never,
  );
  return { tablas, servicio: new TareasDelDiaService(repo) };
}

describe('Tareas del Plan del día', () => {
  it('guarda Tarea AM y PM y las lee del día', async () => {
    const { servicio } = armar();
    await servicio.guardarDeLaPersona(
      1,
      DIA,
      7,
      { tareas_am: '  Montar salón ', tareas_pm: '' },
      'u1',
    );
    const leido = await servicio.delDia(1, DIA);
    expect(leido.personas).toHaveLength(1);
    expect(leido.personas[0]).toMatchObject({
      person_id: 7,
      tareas_am: 'Montar salón',
      tareas_pm: null,
    });
    expect(leido.generales).toBeNull();
  });

  it('cambiar actualiza la misma fila; vaciar las dos la borra', async () => {
    const { servicio, tablas } = armar();
    await servicio.guardarDeLaPersona(1, DIA, 7, { tareas_am: 'A' }, 'u1');
    await servicio.guardarDeLaPersona(
      1,
      DIA,
      7,
      { tareas_am: 'A', tareas_pm: 'B' },
      'u1',
    );
    expect(tablas.tareas_de_la_persona).toHaveLength(1);
    expect(tablas.tareas_de_la_persona[0]).toMatchObject({
      tareas_am: 'A',
      tareas_pm: 'B',
    });
    await servicio.guardarDeLaPersona(
      1,
      DIA,
      7,
      { tareas_am: ' ', tareas_pm: null },
      'u1',
    );
    expect(tablas.tareas_de_la_persona).toHaveLength(0);
  });

  it('las generales: una por empresa y día; vacías se borran; no se cruzan', async () => {
    const { servicio, tablas } = armar();
    await servicio.guardarGenerales(1, DIA, 'Sacar mesas', 'u1');
    await servicio.guardarGenerales(1, DIA, 'Sacar mesas del galpón', 'u1');
    expect((await servicio.delDia(1, DIA)).generales).toBe(
      'Sacar mesas del galpón',
    );
    expect((await servicio.delDia(2, DIA)).generales).toBe('Ajeno');
    await servicio.guardarGenerales(1, DIA, '   ', 'u1');
    expect((await servicio.delDia(1, DIA)).generales).toBeNull();
    expect(tablas.tareas_generales_del_dia).toHaveLength(1);
  });

  it('dos guardados a la vez de la misma persona no chocan', async () => {
    const { servicio, tablas } = armar();
    await Promise.all([
      servicio.guardarDeLaPersona(1, DIA, 15, { tareas_am: 'A' }, 'u1'),
      servicio.guardarDeLaPersona(
        1,
        DIA,
        15,
        { tareas_am: 'A', tareas_pm: 'B' },
        'u1',
      ),
    ]);
    expect(tablas.tareas_de_la_persona).toHaveLength(1);
  });

  it('una persona de otra empresa no existe', async () => {
    const { servicio } = armar();
    await expect(
      servicio.guardarDeLaPersona(1, DIA, 90, { tareas_am: 'x' }, 'u1'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('el día mal escrito o un texto muy largo se rechazan', async () => {
    const { servicio } = armar();
    await expect(servicio.delDia(1, '05-12-2026')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      servicio.guardarDeLaPersona(
        1,
        DIA,
        7,
        { tareas_am: 'x'.repeat(501) },
        'u1',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
