import { BadRequestException } from '@nestjs/common';
import 'reflect-metadata';
import { PERMISO_KEY } from '../../auth/permiso.decorator';
import { ROLES_KEY } from '../../auth/roles.decorator';
import { mockPinoLogger } from '../../testing/mocks';
import { FacturacionClSimulado } from '../facturacion-cl/simulado';
import { FacturasController } from '../facturas/facturas.controller';
import { hojaDeLaProForma, LEYENDA } from '../pro-forma/hoja-de-la-pro-forma';
import { ProFormaService } from '../pro-forma/pro-forma.service';
import { armar, PEDIDA } from './armar-facturas';

/**
 * LA FACTURA PRO FORMA (doc 19 §9.63, 02-12-2026): el PDF que muestra cómo
 * va a quedar la factura antes de emitirla. Sale de la MISMA revisión de la
 * vista previa (los montos de la pantalla), sin folio, sin preguntarle nada
 * a facturacion.cl y sin crear ningún documento tributario.
 */

const EMISOR = {
  razon_social: 'Valle del Sol Quillon SPA',
  rut: '77701305K',
  giro: 'Actividades de Hoteleria',
  direccion: 'Los Guindos 467',
  comuna: 'Quillón',
  region: 'Región de Ñuble',
  telefono: null,
  correo: null,
  sitio_web: null,
  logo_url: 'https://ejemplo/logo.png',
};

const armarProForma = () => {
  const simulado = new FacturacionClSimulado({
    ultimoFolio: () => Promise.resolve(41),
  });
  const folio = jest.spyOn(simulado, 'folioSiguiente');
  const procesar = jest.spyOn(simulado, 'procesar');
  const base = armar({ simulado });
  const repo = {
    emisor: jest.fn().mockResolvedValue(EMISOR),
    logoComoDato: jest.fn().mockResolvedValue('data:image/png;base64,AAAA'),
    guardarEnElEvento: jest
      .fn()
      .mockResolvedValue({ id: 99, file_name: 'x', category: 'otros' }),
  };
  let html = '';
  const impresora = {
    imprimir: jest.fn().mockImplementation((h: string) => {
      html = h;
      return Promise.resolve(Buffer.from('%PDF-pro-forma'));
    }),
  };
  const servicio = new ProFormaService(
    base.servicio,
    repo as never,
    impresora as never,
    mockPinoLogger() as never,
  );
  return {
    servicio,
    facturas: base.servicio,
    tributarios: base.repo,
    repo,
    impresora,
    folio,
    procesar,
    html: () => html,
  };
};

describe('La pro forma', () => {
  it('dice «PRO FORMA» bien visible y sus montos son los de la vista previa', async () => {
    const { servicio, facturas, html } = armarProForma();
    const vista = await facturas.revisar('ev-423', 1, PEDIDA);
    const r = await servicio.armar('ev-423', 1, PEDIDA);

    expect(r.pdf.toString()).toBe('%PDF-pro-forma');
    const hoja = html();
    expect(hoja).toContain(LEYENDA);
    expect(LEYENDA).toBe(
      'PRO FORMA · documento sin validez tributaria · no es una factura',
    );
    expect(hoja).toContain('Sin folio · sin timbre del SII');
    // Los mismos montos de la pantalla (los de `revisar`).
    expect(vista.montos).toEqual({
      neto: 2084034,
      exento: 0,
      iva: 395966,
      total: 2480000,
    });
    for (const m of ['$2.084.034', '$395.966', '$2.480.000'])
      expect(hoja).toContain(m);
    // El emisor, el destinatario y la referencia a la OC.
    expect(hoja).toContain('Valle del Sol Quillon SPA');
    expect(hoja).toContain('77.701.305-K');
    expect(hoja).toContain('ILUSTRE MUNICIPALIDAD DE QUILLON');
    expect(hoja).toContain('N° 1213301-49-AG26');
    expect(hoja).toContain('data:image/png;base64,AAAA');
    expect(r.nombre).toMatch(/^Pro forma · Factura · \$2\.480\.000 · /);
    expect(r.archivo).toBe('Pro forma 423 OC 1213301-49-AG26.pdf');
  });

  it('con lo corregido en pantalla: otro precio, otro total', async () => {
    const { servicio, html } = armarProForma();
    await servicio.armar('ev-423', 1, {
      ...PEDIDA,
      lineas: [{ ...PEDIDA.lineas[0], precio: 1190000 }],
    });
    expect(html()).toContain('$1.190.000');
    expect(html()).toContain('$190.000');
    expect(html()).not.toContain('$2.480.000');
  });

  it('no emite nada: ni folio, ni facturacion.cl, ni documento tributario', async () => {
    const pf = armarProForma();
    await pf.servicio.armar('ev-423', 1, PEDIDA);
    expect(pf.folio).not.toHaveBeenCalled();
    expect(pf.procesar).not.toHaveBeenCalled();
    // `documentos_tributarios` ni se toca: ni se crea ni se guarda nada.
    expect(pf.tributarios.crear).not.toHaveBeenCalled();
    expect(pf.tributarios.actualizar).not.toHaveBeenCalled();
    expect(pf.tributarios.guardarPdf).not.toHaveBeenCalled();
    expect(pf.tributarios.agregarAlEvento).not.toHaveBeenCalled();
    expect(pf.repo.guardarEnElEvento).not.toHaveBeenCalled();
  });

  it('guardarla la deja en Documentos → «Otros» del evento, nunca como factura', async () => {
    const pf = armarProForma();
    await pf.servicio.guardar('ev-423', 1, PEDIDA);
    expect(pf.repo.guardarEnElEvento).toHaveBeenCalledWith(
      'ev-423',
      expect.stringMatching(
        /^c1\/event-documents\/ev-423\/otros\/pro-forma_423_\d+\.pdf$/,
      ),
      expect.stringMatching(/^Pro forma · Factura · \$2\.480\.000/),
      expect.any(Buffer),
    );
  });

  it('sin montos (una línea que no sirve), no la arma', async () => {
    const { servicio, impresora } = armarProForma();
    await expect(
      servicio.armar('ev-423', 1, {
        ...PEDIDA,
        lineas: [{ ...PEDIDA.lineas[0], cantidad: 0 }],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(impresora.imprimir).not.toHaveBeenCalled();
  });

  it('no se arma de un evento que no está aceptado ni realizado', async () => {
    const pf = armarProForma();
    const base = armar();
    base.repo.eventoAFacturar.mockResolvedValue({
      id: 'ev-423',
      numero: 423,
      estado: 'solicitada',
    });
    const otro = new ProFormaService(
      base.servicio,
      pf.repo as never,
      pf.impresora as never,
      mockPinoLogger() as never,
    );
    await expect(otro.armar('ev-423', 1, PEDIDA)).rejects.toThrow(
      'Se factura un evento aceptado o ya realizado',
    );
  });
});

describe('La puerta de la pro forma', () => {
  it.each(['proFormaEnPdf', 'guardarProForma'])(
    '%s: solo «Facturar eventos», operaciones y el administrador, como «revisar»',
    (metodo) => {
      const h = (
        FacturasController.prototype as unknown as Record<string, object>
      )[metodo];
      const revisar = (
        FacturasController.prototype as unknown as Record<string, object>
      ).revisar;
      expect(Reflect.getMetadata(PERMISO_KEY, h)).toEqual([
        'facturacion_eventos',
      ]);
      expect(Reflect.getMetadata(ROLES_KEY, h)).toEqual(
        Reflect.getMetadata(ROLES_KEY, revisar),
      );
    },
  );
});

describe('La hoja', () => {
  it('escapa lo que escribe la persona', () => {
    const hoja = hojaDeLaProForma({
      emisor: { ...EMISOR, logo: null },
      pedida: {
        ...PEDIDA,
        lineas: [{ ...PEDIDA.lineas[0], descripcion: '<script>x</script>' }],
      },
      vista: { montos: null, pago: null, observaciones: [] },
      fecha: '2026-12-02',
      hoy: '2026-12-02',
      evento: null,
    });
    expect(hoja).not.toContain('<script>x');
    expect(hoja).toContain('&lt;script&gt;');
  });
});
