import { BadRequestException } from '@nestjs/common';
import type { MesDeImpuestos, Resumen } from './calculo';

// El archivo del SII (doc 29 §9.4): se revisa campo por campo antes de guardar.

type Fila = Record<string, unknown>;

const malo = (que: string): never => {
  throw new BadRequestException(`El archivo tiene un problema: ${que}.`);
};
const esFila = (v: unknown): v is Fila =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const entero = (v: unknown, que: string): number =>
  typeof v === 'number' && Number.isSafeInteger(v) ? v : malo(que);
const texto = (v: unknown, que: string): string =>
  typeof v === 'string' ? v.slice(0, 200) : malo(que);
const fecha = (v: unknown, que: string): string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : malo(que);
const filas = (v: unknown, que: string): Fila[] =>
  Array.isArray(v) && v.every(esFila) ? v : malo(que);

const resumen = (v: unknown, que: string): Resumen[] =>
  filas(v, que).map((f) => ({
    tipo: entero(f.tipo, que),
    n: entero(f.n, que),
    neto: entero(f.neto, que),
    exento: entero(f.exento, que),
    iva: entero(f.iva, que),
  }));

const utm = (v: unknown, que: string) => {
  if (v === null || v === undefined) return null;
  const n = entero(v, que);
  return n > 0 ? n : malo(que);
};

function codigos(v: unknown, que: string) {
  if (v === null || v === undefined) return null;
  if (!esFila(v)) return malo(que);
  return Object.fromEntries(
    Object.entries(v).map(([k, n]) => [k, entero(n, que)]),
  );
}

export type MesDelArchivo = Omit<MesDeImpuestos, 'impuesto_unico'>;

export function leerArchivo(contenido: string): MesDelArchivo[] {
  let datos: unknown;
  try {
    datos = JSON.parse(contenido);
  } catch {
    throw new BadRequestException('El archivo no se puede leer.');
  }
  const meses = esFila(datos) ? datos.impuestos : null;
  if (!Array.isArray(meses) || meses.length === 0 || meses.length > 120)
    throw new BadRequestException('El archivo no trae los meses del SII.');
  return filas(meses, 'los meses').map((m) => {
    const mes = texto(m.mes, 'un mes');
    if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(mes)) malo(`el mes ${mes}`);
    const pagado = m.pagado ?? null;
    return {
      mes,
      ventas: resumen(m.ventas, `las ventas de ${mes}`),
      compras: resumen(m.compras, `las compras de ${mes}`),
      sin_aceptar: resumen(m.sin_aceptar ?? [], `lo sin aceptar de ${mes}`),
      anticipos: filas(m.anticipos ?? [], `los anticipos de ${mes}`).map(
        (a) => ({
          proveedor: texto(a.proveedor, `un anticipo de ${mes}`),
          folio: entero(a.folio, `un anticipo de ${mes}`),
          fecha: fecha(a.fecha, `un anticipo de ${mes}`),
          monto: entero(a.monto, `un anticipo de ${mes}`),
        }),
      ),
      honorarios: filas(m.honorarios ?? [], `los honorarios de ${mes}`).map(
        (h) => ({
          nombre: texto(h.nombre, `un honorario de ${mes}`),
          folio: entero(h.folio, `un honorario de ${mes}`),
          fecha: fecha(h.fecha, `un honorario de ${mes}`),
          bruto: entero(h.bruto, `un honorario de ${mes}`),
          retencion: entero(h.retencion, `un honorario de ${mes}`),
        }),
      ),
      utm: utm(m.utm, `la UTM de ${mes}`),
      utm_siguiente: utm(m.utm_siguiente, `la UTM de ${mes}`),
      declarado: codigos(m.declarado, `lo declarado en ${mes}`),
      pagado: esFila(pagado)
        ? {
            monto: entero(pagado.monto, `el pago de ${mes}`),
            fecha: fecha(pagado.fecha, `el pago de ${mes}`),
          }
        : null,
      registro_al: m.registro_al
        ? fecha(m.registro_al, `la fecha de ${mes}`)
        : null,
    };
  });
}
