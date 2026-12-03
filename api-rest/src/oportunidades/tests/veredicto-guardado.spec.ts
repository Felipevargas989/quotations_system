import {
  armar,
  conLlave,
  CUENTA,
  pieza,
  VALIDACION,
} from './armar-la-validacion';

// «VALIDAR TODO» CON UNA SOLA REGLA (decisión 159 del doc 17, 02-12): el
// veredicto guardado con su huella, y desde la 159.2 las fotos que ahora se
// leen. Salió de validacion.service.spec.ts cuando pasó las 800 líneas.

describe('ValidacionService — decisión 159: el veredicto guardado', () => {
  it('si nada cambió desde la última validación, devuelve la misma y no le pregunta a la IA', () =>
    conLlave(async () => {
      const { repo, servicio } = armar();
      const ejecutar = jest
        .spyOn(servicio, 'ejecutar')
        .mockResolvedValue(undefined);
      await servicio.pedir(1, CUENTA, 40);
      const { huella } = repo.crear.mock.calls[0][0] as { huella: string };
      expect(huella).toMatch(/^[0-9a-f]{64}$/);

      const ultima = { id: 8, estado: 'listo', huella, resultado: VALIDACION };
      repo.ultimo.mockResolvedValue(ultima);
      repo.crear.mockClear();
      ejecutar.mockClear();
      await expect(servicio.pedir(1, CUENTA, 40)).resolves.toBe(ultima);
      expect(repo.crear).not.toHaveBeenCalled();
      expect(ejecutar).not.toHaveBeenCalled();
    }));

  it('si cambió un archivo, vuelve a validar con su veredicto anterior a la vista y lo que cambió', () =>
    conLlave(async () => {
      const { elSet, repo, servicio } = armar();
      const ejecutar = jest
        .spyOn(servicio, 'ejecutar')
        .mockResolvedValue(undefined);
      repo.ultimo.mockResolvedValue({
        id: 7,
        estado: 'listo',
        huella: 'otra',
        resultado: VALIDACION,
        archivos: [
          {
            nombre: 'Anexo1.pdf',
            carpeta: '1. Administrativa',
            ruta: 'vieja',
            bytes: 900,
          },
        ],
      });
      elSet.piezas.mockResolvedValue([pieza('Anexo1.pdf')]);
      await servicio.pedir(1, CUENTA, 40);
      expect(repo.crear).toHaveBeenCalled();
      expect(ejecutar.mock.calls[0][4].anterior).toEqual({
        requisitos: VALIDACION.requisitos,
        cambios: ['Cambió «Anexo1.pdf».'],
      });
    }));

  it('el veredicto: al día con la misma huella; con otra, viejo y dice qué cambió', async () => {
    const { repo, servicio } = armar();
    await conLlave(async () => {
      jest.spyOn(servicio, 'ejecutar').mockResolvedValue(undefined);
      await servicio.pedir(1, CUENTA, 40);
    });
    const { huella } = repo.crear.mock.calls[0][0] as { huella: string };
    const fila = {
      id: 8,
      estado: 'listo',
      huella,
      creado_en: '2026-12-02T23:18:01Z',
      terminado_en: '2026-12-02T23:19:30Z',
      costo_usd: 0.66,
      error: null,
      resultado: VALIDACION,
      archivos: [
        {
          nombre: 'Anexo1.pdf',
          carpeta: '1. Administrativa',
          ruta: 'c1/oportunidades/40/postulacion/x_Anexo1.pdf',
          bytes: 1000,
        },
      ],
      no_leidos: [],
    };
    repo.ultimo.mockResolvedValue(fila);
    const alDia = await servicio.veredicto(1, 40);
    expect(alDia).toMatchObject({
      vigente: true,
      cartel: 'no',
      validacion: { id: 8, archivos_leidos: 1, resumen: VALIDACION.resumen },
    });
    expect(alDia.filas[0]).toMatchObject({
      que: 'Anexo N°1 firmado',
      estado: 'corregir',
    });
    repo.ultimo.mockResolvedValue({ ...fila, huella: 'otra' });
    const vieja = await servicio.veredicto(1, 40);
    expect(vieja).toMatchObject({ vigente: false, cartel: 'vieja' });
    expect(vieja.cambios).toEqual([
      'Cambiaron las bases, la carpeta o los datos de la empresa.',
    ]);
  });

  it('una validación de antes (sin huella) está al día si nada de «Mi postulación» cambió después y sus archivos siguen', async () => {
    const { repo, adjuntos, servicio } = armar();
    const fila = {
      id: 49,
      estado: 'listo',
      huella: null,
      creado_en: '2026-12-02T21:57:32.857Z',
      terminado_en: '2026-12-02T21:58:41Z',
      costo_usd: 0.6,
      error: null,
      resultado: { ...VALIDACION, requisitos: [] },
      archivos: [{ nombre: 'Anexo1.pdf', carpeta: '1. Administrativa' }],
      no_leidos: [],
    };
    repo.ultimo.mockResolvedValue(fila);
    const listar = jest.fn().mockResolvedValue([
      {
        nombre: 'Anexo1.pdf',
        creado_en: '2026-12-02T21:57:29.169Z',
        editado_en: null,
      },
    ]);
    (adjuntos as Record<string, unknown>).listar = listar;
    await expect(servicio.veredicto(1, 40)).resolves.toMatchObject({
      vigente: true,
      cartel: 'listo',
    });
    listar.mockResolvedValue([
      {
        nombre: 'Anexo1.pdf',
        creado_en: '2026-12-02T21:57:29Z',
        editado_en: '2026-12-02T22:30:00Z',
      },
    ]);
    await expect(servicio.veredicto(1, 40)).resolves.toMatchObject({
      vigente: false,
      cartel: 'vieja',
    });
  });
});

describe('ValidacionService — decisión 159.2: las fotos se leen', () => {
  const FOTO = { nombre: '01 Salón.jpg', ruta: 'c1/foto1.jpg', bytes: 400_000 };
  const FOTOS_DEL_RECINTO = pieza('Fotos del recinto.pdf', {
    ruta: '',
    carpetas: ['compra_agil'],
    adjuntos: [FOTO],
  });

  it('una validación que no abrió las fotos no se reusa aunque nada haya cambiado: hoy sí se leen', () =>
    conLlave(async () => {
      const { elSet, repo, servicio } = armar();
      const ejecutar = jest
        .spyOn(servicio, 'ejecutar')
        .mockResolvedValue(undefined);
      elSet.piezas.mockResolvedValue([pieza('Anexo1.pdf'), FOTOS_DEL_RECINTO]);
      await servicio.pedir(1, CUENTA, 40);
      const { huella, archivos } = repo.crear.mock.calls[0][0] as {
        huella: string;
        archivos: Array<{ nombre: string }>;
      };
      // Lee la foto, como imagen, dentro de su PDF.
      expect(archivos.map((a) => a.nombre)).toEqual([
        'Anexo1.pdf',
        '01 Salón.jpg',
      ]);
      repo.ultimo.mockResolvedValue({
        id: 52,
        estado: 'listo',
        huella,
        resultado: VALIDACION,
        archivos: [{ nombre: 'Anexo1.pdf' }],
        no_leidos: [{ nombre: '01 Salón.jpg', motivo: 'es una imagen' }],
      });
      repo.crear.mockClear();
      ejecutar.mockClear();
      await servicio.pedir(1, CUENTA, 40);
      expect(repo.crear).toHaveBeenCalled();
    }));

  it('el veredicto: vieja, y dice que ahora se pueden leer', async () => {
    const { elSet, repo, servicio } = armar();
    elSet.piezas.mockResolvedValue([pieza('Anexo1.pdf'), FOTOS_DEL_RECINTO]);
    repo.ultimo.mockResolvedValue({
      id: 52,
      estado: 'listo',
      huella: 'la-misma-da-igual',
      creado_en: '2026-12-02T23:59:00Z',
      terminado_en: null,
      costo_usd: 0.19,
      error: null,
      resultado: { ...VALIDACION, requisitos: [] },
      archivos: [{ nombre: 'Anexo1.pdf' }],
      no_leidos: [{ nombre: '01 Salón.jpg', motivo: 'es una imagen' }],
    });
    const v = await servicio.veredicto(1, 40);
    expect(v.vigente).toBe(false);
    expect(v.cambios[0]).toBe(
      'La última validación no pudo abrir «01 Salón.jpg»; ahora sí se leen.',
    );
    expect(v.lectura).toEqual({ leidos: 1, de: 2 });
  });
});
