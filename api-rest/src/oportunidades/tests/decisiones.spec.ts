import type { SupabaseService } from 'src/supabase/supabase.service';
import { DecisionesRepository } from '../decisiones/decisiones.repository';

// EL PORQUÉ DE UN DESCARTE (decisión 113): va al último descarte de esa
// oportunidad, solo de la empresa de la sesión. Las decisiones las anotan
// los triggers de la migración 175; el porqué llega con el mismo cambio de
// estado (lo prueba oportunidades.service.spec.ts).

type Paso = unknown[];

function armar(ultimos: Array<{ id: number }>) {
  const consultas: { tabla: string; pasos: Paso[] }[] = [];
  const from = jest.fn((tabla: string) => {
    const consulta = { tabla, pasos: [] as Paso[] };
    consultas.push(consulta);
    const cadena: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'order', 'limit', 'update']) {
      cadena[m] = (...args: unknown[]) => {
        consulta.pasos.push([m, ...args]);
        return cadena;
      };
    }
    cadena.then = (bien: (v: unknown) => unknown) =>
      Promise.resolve({
        data: consulta.pasos.some(([m]) => m === 'update') ? null : ultimos,
        error: null,
      }).then(bien);
    return cadena;
  });
  const repo = new DecisionesRepository({
    client: { from },
  } as unknown as SupabaseService);
  return { repo, consultas };
}

describe('El porqué de un descarte (decisión 113)', () => {
  it('va al último descarte de esa oportunidad y de la empresa', async () => {
    const { repo, consultas } = armar([{ id: 41 }]);
    await expect(repo.ponerMotivo(1, 9, 'muy_lejos')).resolves.toEqual({
      motivo: 'muy_lejos',
    });
    const [busca, guarda] = consultas;
    expect(busca.pasos).toEqual(
      expect.arrayContaining([
        ['eq', 'company_id', 1],
        ['eq', 'oportunidad_id', 9],
        ['eq', 'decision', 'descartada'],
        ['order', 'creado_en', { ascending: false }],
        ['limit', 1],
      ]),
    );
    expect(guarda.pasos).toEqual(
      expect.arrayContaining([
        ['update', { motivo: 'muy_lejos', motivo_detalle: null }],
        ['eq', 'id', 41],
        ['eq', 'company_id', 1],
      ]),
    );
  });

  it('la línea escrita va solo con «Otro» (decisión 162)', async () => {
    const conOtro = armar([{ id: 41 }]);
    await conOtro.repo.ponerMotivo(
      1,
      9,
      'otro',
      '  El comprador paga a 90 días ',
    );
    expect(conOtro.consultas[1].pasos).toEqual(
      expect.arrayContaining([
        [
          'update',
          { motivo: 'otro', motivo_detalle: 'El comprador paga a 90 días' },
        ],
      ]),
    );
    const sinOtro = armar([{ id: 41 }]);
    await sinOtro.repo.ponerMotivo(1, 9, 'fecha_ocupada', 'se cuela');
    expect(sinOtro.consultas[1].pasos).toEqual(
      expect.arrayContaining([
        ['update', { motivo: 'fecha_ocupada', motivo_detalle: null }],
      ]),
    );
  });

  it('si no hay descarte de esa empresa, no guarda nada', async () => {
    const { repo, consultas } = armar([]);
    await expect(repo.ponerMotivo(2, 9, 'otro')).resolves.toBeNull();
    expect(consultas).toHaveLength(1);
  });
});
