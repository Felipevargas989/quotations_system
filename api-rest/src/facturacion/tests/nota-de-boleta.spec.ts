import { BadRequestException } from '@nestjs/common';
import { PERMISO_KEY } from 'src/auth/permiso.decorator';
import { UserRole } from 'src/users/entities/user.entity';
import { revisarArchivo } from '../facturacion-cl/simulado';
import { NotasController } from '../notas/notas.controller';
import { ADMIN, FACTURA_1, armar } from './notas-de-prueba';

/**
 * LA NOTA DE CRÉDITO DE UNA BOLETA (doc 19 §9.5, L21 resuelta el 03-12): se
 * anula entera, con sus líneas con IVA (MntBruto) y, sin el RUT del
 * huésped, a nombre de la empresa. Con la boleta N° 45014 del evento 772.
 */
const BOLETA_45014 = {
  ...FACTURA_1,
  id: 40,
  tipo: 39,
  folio: 45014,
  fecha_emision: '2026-12-03',
  receptor: { rut: '66666666-6', razon_social: '', correo: null },
  detalle: [
    {
      descripcion: 'Cabaña 4 · Cabaña 4 personas, 2 noches',
      cantidad: 2,
      precio: 130000,
      cabana: 'Cabaña 4',
    },
    { descripcion: 'Tinaja 4 horas', cantidad: 1, precio: 544000 },
  ],
  neto: 675630,
  iva: 128370,
  total: 804000,
  quotation_id: 'ev-772',
  orden_de_compra_id: null,
};

describe('La nota de crédito de una boleta (L21)', () => {
  it('la anula entera: NC con código 1 a la boleta 39, líneas con IVA, a nombre de la empresa', async () => {
    const { servicio, repo, boletas } = armar({ documentos: [BOLETA_45014] });
    const nc = await servicio.emitirNota(ADMIN, 40, {
      accion: 'anular',
      motivo: 'El huésped canceló',
    });
    expect(nc).toMatchObject({
      tipo: 61,
      estado: 'emitido',
      total: 804000,
      neto: 675630,
      iva: 128370,
      modifica_id: 40,
      codigo_referencia: 1,
    });
    const archivo = (
      (repo.crear.mock.calls as unknown[][])[0][0] as {
        archivo_enviado: string;
      }
    ).archivo_enviado;
    expect(archivo).toContain('1;39;45014;2026-12-03;1;El huésped canceló;');
    // ->Totales<- con MntBruto = 1 y las líneas tal cual, con IVA.
    expect(archivo).toContain('0;0;0;0;675630;0;19;128370;804000;1;');
    expect(archivo).toContain(
      'Cabaña 4 · Cabaña 4 personas, 2 noches;2;130000;',
    );
    // Sin el RUT del huésped (66666666-6), a nombre de la empresa.
    expect(archivo).toContain('77701305-K;Valle del Sol Quillón SpA;');
    expect(revisarArchivo(archivo)).toMatchObject({ tipo: 61 });
    // La cabaña queda libre para la boleta con el monto correcto.
    expect(boletas.desamarrarDeLaBoleta).toHaveBeenCalledWith(40, 1);

    const lista = await servicio.lista(1, '2026-12', UserRole.ADMINISTRADOR);
    const boleta = lista.documentos.find((d) => d.id === 40);
    expect(boleta?.cadena).toMatchObject({ como: 'anulado', texto: 'Anulada' });
    expect(boleta?.acciones).toMatchObject({ anular: false, rebajar: false });
    const nota = lista.documentos.find((d) => d.tipo === 61);
    expect(nota).toMatchObject({
      que_hace: 'anula la Boleta 45014',
      cliente: 'Boleta',
    });
    // La boleta anulada deja de contar: lo del mes queda en cero.
    expect(lista.resumen.facturado).toBe(0);
  });

  it('la boleta con el RUT y el nombre del cliente: la nota va a su nombre', async () => {
    const { servicio, repo } = armar({
      documentos: [
        {
          ...BOLETA_45014,
          receptor: {
            rut: '12.345.678-5',
            razon_social: 'Juan Pérez',
            correo: 'juan@example.com',
          },
        },
      ],
    });
    await servicio.emitirNota(ADMIN, 40, { accion: 'anular', motivo: 'x' });
    const archivo = (
      (repo.crear.mock.calls as unknown[][])[0][0] as {
        archivo_enviado: string;
      }
    ).archivo_enviado;
    expect(archivo).toContain('12345678-5;Juan Pérez;');
    expect(archivo).not.toContain('juan@example.com');
  });

  it('la lista ofrece «Anular…» en la boleta, nunca rebajar ni corregir', async () => {
    const { servicio } = armar({ documentos: [BOLETA_45014] });
    const lista = await servicio.lista(1, '2026-12', UserRole.ADMINISTRADOR);
    expect(lista.documentos[0].acciones).toMatchObject({
      anular: true,
      rebajar: false,
      corregir: false,
    });
  });

  it('el SII no deja rebajar ni corregir una boleta', async () => {
    const { servicio, repo } = armar({ documentos: [BOLETA_45014] });
    await expect(
      servicio.revisarNota(ADMIN, 40, {
        accion: 'rebajar',
        motivo: 'Una noche menos',
        monto: 130000,
      }),
    ).rejects.toThrow('El SII no deja rebajar ni corregir una boleta');
    await expect(
      servicio.emitirNota(ADMIN, 40, { accion: 'corregir', motivo: 'x' }),
    ).rejects.toThrow(BadRequestException);
    expect(repo.crear).not.toHaveBeenCalled();
  });

  it('una boleta de otro ambiente no recibe nota', async () => {
    const enPrueba = {
      ambiente: 'prueba',
      folioSiguiente: jest.fn().mockResolvedValue(1),
    };
    const { servicio, repo } = armar({
      documentos: [BOLETA_45014],
      conexion: { de: () => enPrueba },
    });
    await expect(
      servicio.emitirNota(ADMIN, 40, { accion: 'anular', motivo: 'x' }),
    ).rejects.toThrow(
      'Boleta 45014 salió en el modo simulado y hoy se emite en el ambiente de prueba: no se le emiten notas',
    );
    const lista = await servicio.lista(1, '2026-12', UserRole.ADMINISTRADOR);
    expect(lista.documentos[0].acciones.anular).toBe(false);
    expect(repo.crear).not.toHaveBeenCalled();
  });

  it('sin el permiso de notas no se ofrece, y la puerta pide «facturacion_notas»', async () => {
    const { servicio } = armar({ documentos: [BOLETA_45014] });
    const lista = await servicio.lista(1, '2026-12', UserRole.OPERACIONES);
    expect(lista.documentos[0].acciones.anular).toBe(false);
    const permiso = (metodo: keyof NotasController) =>
      Reflect.getMetadata(
        PERMISO_KEY,
        NotasController.prototype[metodo] as object,
      ) as unknown;
    expect(permiso('emitirNota')).toEqual(['facturacion_notas']);
    expect(permiso('revisarNota')).toEqual(['facturacion_notas']);
  });

  it('sin el RUT de la empresa en «Mi empresa», la nota de la boleta sin RUT no se arma', async () => {
    const { servicio } = armar({ documentos: [BOLETA_45014] });
    (
      servicio as unknown as {
        ordenes: { empresaQueVende: jest.Mock };
      }
    ).ordenes.empresaQueVende.mockResolvedValue({ nombre: 'VDS', rut: null });
    await expect(
      servicio.revisarNota(ADMIN, 40, { accion: 'anular', motivo: 'x' }),
    ).rejects.toThrow('falta el RUT de la empresa en «Mi empresa»');
  });
});
