import { BadRequestException } from '@nestjs/common';
import { normalizarRut, revisarRut } from '../../people/utils/rut';
import { RUT_AUXILIAR } from '../archivo/comun';
import { textoLimpio } from '../archivo/texto';
import type { Receptor } from '../archivo/tipos';

/**
 * LA NOTA DE CRÉDITO DE UNA BOLETA (doc 19 §9.5, L21 resuelta el 03-12).
 *
 * - Solo se anula entera (código 1): el SII no deja rebajar ni corregir una
 *   boleta; «debe anular la boleta mediante una nota de crédito y luego
 *   emitir una nueva con el monto correcto» (guía del SII para anular una
 *   boleta electrónica).
 * - Las líneas van tal cual salieron, con IVA (MntBruto, `armarFactura`).
 * - El RUT 66666666-6 es solo de la boleta: sin el RUT del cliente, la nota
 *   va a nombre de la propia empresa, como la nota de crédito del portal
 *   del SII, que viene «prellenada con la información de su empresa».
 * - Anulada, la boleta suelta su cabaña de «Por boletear».
 */

export const BOLETA = 39;

export const SOLO_SE_ANULA_LA_BOLETA =
  'El SII no deja rebajar ni corregir una boleta: se anula entera con la nota de crédito y se emite otra con el monto correcto';

/** A nombre de quién va la nota: del cliente si la boleta llevaba su RUT y
 *  su nombre; si no, de la empresa. Sin correo: no se le manda a nadie. */
export const receptorDeLaNotaDeBoleta = (
  deLaBoleta: Partial<Receptor> | null | undefined,
  empresa: { nombre: string | null; rut: string | null },
): Receptor => {
  const rut = normalizarRut(deLaBoleta?.rut ?? '');
  const nombre = textoLimpio(deLaBoleta?.razon_social);
  if (rut && rut !== RUT_AUXILIAR && !revisarRut(rut) && nombre)
    return { ...deLaBoleta, rut, razon_social: nombre, correo: null };
  if (!empresa.rut || !empresa.nombre)
    throw new BadRequestException(
      'La boleta no tiene el RUT del cliente y falta el RUT de la empresa en «Mi empresa»: la nota va a su nombre',
    );
  return { rut: empresa.rut, razon_social: empresa.nombre, correo: null };
};

/** ¿Esta nota de crédito anula una boleta? */
export const anulaUnaBoleta = (
  nota: { tipo: number; codigo_referencia: number | null },
  original: { tipo: number } | null,
) =>
  original?.tipo === BOLETA && nota.tipo === 61 && nota.codigo_referencia === 1;
