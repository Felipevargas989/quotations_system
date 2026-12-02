import {
  loQueDiceHoy,
  puestasAlDia,
} from '../mercado-publico/compras-agiles-al-dia';
import type { CompraAgilListada } from '../mercado-publico/tipos';

// Decisión 150: la Navidad del Hospital de Bulnes seguía «Publicada» con su
// primer cierre, y estaba cancelada.

const item = (
  codigo: string,
  glosa: string,
  cierre: string,
): CompraAgilListada =>
  ({
    codigo,
    nombre: 'RECINTO PARA CELEBRACIÓN NAVIDAD',
    estado: { glosa },
    fechas: { fecha_cierre: cierre },
  }) as unknown as CompraAgilListada;

describe('las compras ágiles conocidas, al día (decisión 150)', () => {
  it('lee el estado y el cierre (hora de Chile) del detalle', () => {
    expect(
      loQueDiceHoy({
        estado: { glosa: 'Publicada', codigo: 'publicada' },
        fechas: { fecha_cierre: '2026-11-30 11:00' },
      }),
    ).toEqual({
      estado: 'Publicada',
      fecha_cierre: '2026-11-30T14:00:00.000Z',
    });
    expect(loQueDiceHoy(null)).toEqual({ estado: null, fecha_cierre: null });
  });

  it('un segundo llamado mueve el cierre y queda en el historial', () => {
    const conocidos = new Map([
      [
        '1057706-6-COT26',
        { fecha_cierre: '2026-11-30T14:00:00.000Z', estado: 'Publicada' },
      ],
    ]);
    const [a] = puestasAlDia(
      [item('1057706-6-COT26', 'Publicada', '2026-12-03 10:36')],
      conocidos,
    );
    expect(a.fecha_cierre).toBe('2026-12-03T13:36:00.000Z');
    expect(a.estado).toBeNull();
    expect(a.cambios.map((c) => c.tipo)).toEqual(['fecha_cierre']);
  });

  it('otro estado se anota; lo que no cambió y lo desconocido, no', () => {
    const conocidos = new Map([
      [
        'A-COT26',
        { fecha_cierre: '2026-11-30T14:00:00.000Z', estado: 'Publicada' },
      ],
      [
        'B-COT26',
        { fecha_cierre: '2026-11-30T14:00:00.000Z', estado: 'Publicada' },
      ],
    ]);
    const r = puestasAlDia(
      [
        item('A-COT26', 'Cancelada', '2026-11-30 11:00'),
        item('B-COT26', 'Publicada', '2026-11-30 11:00'),
        item('C-COT26', 'Publicada', '2026-12-05 10:00'),
      ],
      conocidos,
    );
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({
      codigo: 'A-COT26',
      estado: 'Cancelada',
      fecha_cierre: '2026-11-30T14:00:00.000Z',
    });
    expect(r[0].cambios).toEqual([
      {
        codigo: 'A-COT26',
        tipo: 'estado',
        antes: { estado: 'Publicada' },
        despues: { estado: 'Cancelada' },
      },
    ]);
  });

  it('una compra que terminó no mueve su cierre (02-12, la Navidad de Bulnes cancelada)', () => {
    expect(
      loQueDiceHoy({
        estado: { glosa: 'Cancelada' },
        fechas: { fecha_cierre: '2026-12-03 13:36' },
      }),
    ).toEqual({ estado: 'Cancelada', fecha_cierre: null });
    const conocidos = new Map([
      [
        '1057706-6-COT26',
        { fecha_cierre: '2026-11-30T17:00:00.000Z', estado: 'Publicada' },
      ],
    ]);
    const [a] = puestasAlDia(
      [item('1057706-6-COT26', 'Cancelada', '2026-12-03 13:36')],
      conocidos,
    );
    expect(a.estado).toBe('Cancelada');
    expect(a.fecha_cierre).toBe('2026-11-30T17:00:00.000Z');
    expect(a.cambios.map((c) => c.tipo)).toEqual(['estado']);
  });
});
