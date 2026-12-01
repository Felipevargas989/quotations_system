import { NORMAS_DE_LA_CASA } from '../generacion/instrucciones';
import { trabajarEnElTaller } from '../generacion/taller';
import { armar, CUENTA, entorno, planDe } from './generacion-de-prueba';

// LOS DATOS DE LA EMPRESA QUE LEE LA IA DE LOS ANEXOS. La página web vive
// en Configuración de empresa (decisión 47, 19-10; Felipe: "página web
// debería traer la de Eventia o no?"): la misma de los correos y del
// formulario público. La de «Mi empresa» quedó de antes y solo sirve si
// Configuración no tiene.

jest.mock('../generacion/taller', () => ({
  ...jest.requireActual<object>('../generacion/taller'),
  trabajarEnElTaller: jest.fn(),
}));
beforeEach(() => (trabajarEnElTaller as jest.Mock).mockReset());

describe('Los datos de la empresa en los anexos', () => {
  it('el correo y el celular del pago, el país y el plazo salen solos (01-12, la 4364-621-COT26)', () =>
    entorno(async () => {
      const { oferente, servicio, ejecutar } = armar();
      oferente.empresa.mockResolvedValue({
        name: 'Empresa de prueba',
        logo_url: null,
        sitio_web: null,
        whatsapp: '+56 9 1111 2222',
        bank_details: {
          banco: 'Banco de Prueba',
          numero: '000111',
          correo_pagos: 'pagos@prueba.cl',
        },
      });
      oferente.oferente.mockResolvedValue({
        razon_social: 'PRUEBA SPA',
        rut: '11.111.111-1',
      });
      await servicio.generarAnexos(1, CUENTA, 40, { monto_total: 1_190_000 });
      const sistema = planDe(ejecutar).sistema;
      expect(sistema).toContain(
        '- Correo para pagos (el del comprobante o aviso de pago): pagos@prueba.cl',
      );
      expect(sistema).toContain('- Celular de la empresa: +56 9 1111 2222');
      expect(sistema).toContain('- País: Chile.');
      expect(sistema).toContain('contacto de facturación');
      expect(sistema).toContain('«30 días hábiles»');
    }));

  it('los datos fijos de la ficha del oferente van a la IA (migración 225, decisión 141)', () =>
    entorno(async () => {
      const { oferente, servicio, ejecutar } = armar();
      oferente.empresa.mockResolvedValue({
        name: 'Nombre en Configuración',
        logo_url: null,
        sitio_web: null,
        bank_details: null,
      });
      oferente.oferente.mockResolvedValue({
        razon_social: 'PRUEBA SPA',
        rut: '11.111.111-1',
        coordinador_rut: '22.222.222-2',
        nombre_fantasia: 'Prueba Eventos',
        facturacion_nombre: 'Ana Prueba',
        facturacion_correo: 'factura@prueba.cl',
        pagos_celular: '+56 9 3333 4444',
        vigencia_oferta: '30 días',
        plazo_entrega: '30 días hábiles',
      });
      await servicio.generarAnexos(1, CUENTA, 40, { monto_total: 1_190_000 });
      const sistema = planDe(ejecutar).sistema;
      expect(sistema).toContain('- RUT del coordinador: 22.222.222-2');
      expect(sistema).toContain('- Nombre de fantasía: Prueba Eventos');
      expect(sistema).not.toContain('Nombre en Configuración');
      expect(sistema).toContain('- Contacto de facturación: Ana Prueba');
      expect(sistema).toContain('- Correo de facturación: factura@prueba.cl');
      expect(sistema).toContain(
        '- Celular para el comprobante de pago: +56 9 3333 4444',
      );
      expect(sistema).toContain('- Vigencia de la oferta por defecto: 30 días');
      expect(sistema).toContain(
        '- Plazo de entrega por defecto (en días hábiles): 30 días hábiles',
      );
    }));

  it('sin correo de pagos ni celular guardados, no los inventa', () =>
    entorno(async () => {
      const { oferente, servicio, ejecutar } = armar();
      oferente.oferente.mockResolvedValue({
        razon_social: 'PRUEBA SPA',
        rut: '11.111.111-1',
      });
      await servicio.generarAnexos(1, CUENTA, 40, { monto_total: 1_190_000 });
      const sistema = planDe(ejecutar).sistema;
      expect(sistema).not.toContain('Correo para pagos');
      expect(sistema).not.toContain('Celular de la empresa:');
    }));

  it('si la web está en los dos lugares, manda la ficha del oferente (Felipe, 01-12; antes mandaba Configuración)', () =>
    entorno(async () => {
      const { oferente, servicio, ejecutar } = armar();
      oferente.empresa.mockResolvedValue({
        name: 'Valle del Sol Quillón',
        logo_url: null,
        bank_details: null,
        sitio_web: 'www.valledelsolquillon.cl',
      });
      oferente.oferente.mockResolvedValue({
        razon_social: 'VALLE DEL SOL QUILLON SPA',
        rut: '77.701.305-K',
        sitio_web: 'www.vieja.cl',
      });
      await servicio.generarAnexos(1, CUENTA, 40, { monto_total: 11_900_000 });
      const sistema = planDe(ejecutar).sistema;
      expect(sistema).toContain('- Página web: www.vieja.cl');
      expect(sistema).not.toContain('- Página web: www.valledelsolquillon.cl');
    }));

  it('si Configuración no tiene, usa la que quedó en «Mi empresa»; sin ninguna, no inventa una', () =>
    entorno(async () => {
      const { oferente, servicio, ejecutar } = armar();
      oferente.oferente.mockResolvedValue({
        razon_social: 'VALLE DEL SOL QUILLON SPA',
        rut: '77.701.305-K',
        sitio_web: 'www.antes.cl',
      });
      await servicio.generarAnexos(1, CUENTA, 40, { monto_total: 11_900_000 });
      expect(planDe(ejecutar).sistema).toContain('- Página web: www.antes.cl');

      ejecutar.mockClear();
      oferente.oferente.mockResolvedValue({
        razon_social: 'VALLE DEL SOL QUILLON SPA',
        rut: '77.701.305-K',
      });
      await servicio.generarAnexos(1, CUENTA, 40, { monto_total: 11_900_000 });
      expect(planDe(ejecutar).sistema).not.toContain('Página web');
    }));

  it('las normas de la casa van en los anexos (decisión 54): montos, fechas, RUT, sin negrita y nada vacío', () =>
    entorno(async () => {
      const { servicio, ejecutar } = armar();
      await servicio.generarAnexos(1, CUENTA, 40, { monto_total: 11_900_000 });
      const sistema = planDe(ejecutar).sistema;
      expect(sistema).toContain(NORMAS_DE_LA_CASA);
      expect(NORMAS_DE_LA_CASA).toContain(
        'Montos en pesos chilenos como $1.234.567',
      );
      expect(NORMAS_DE_LA_CASA).toContain(
        'fechas como 11 de noviembre de 2026',
      );
      expect(NORMAS_DE_LA_CASA).toContain('«No aplica»');
    }));
});
