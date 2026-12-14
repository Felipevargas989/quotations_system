import { mensajeDe } from 'src/logging/mensaje-de-error';
import type {
  AmbienteDeFacturacion,
  FacturacionCl,
} from '../facturacion-cl/facturacion-cl';
import type {
  DocumentoTributario,
  DocumentosTributariosRepository,
} from './documentos-tributarios.repository';
import {
  nombreDelPdfDe,
  nombreEnElEvento,
  nombreParaElBalde,
} from './nombre-del-pdf';

/**
 * LA COPIA PROPIA DEL PDF (doc 19, L10): el enlace de facturacion.cl es
 * público, así que Eventia guarda su copia en el balde privado. Si el
 * documento es de un evento, también queda en Documentos → Facturas del
 * evento (§9.2). La usan la factura (paso 2c) y la boleta (paso 3).
 */

/** Lo que no es de producción lo dice en el nombre de Documentos. */
const EN_EL_NOMBRE: Partial<Record<AmbienteDeFacturacion, string>> = {
  simulado: ' (simulada)',
  prueba: ' (prueba)',
};

/** Los PDF que se están trayendo ahora, por documento. El reintento al
 *  emitir y quien aprieta «Ver» pueden pedir el mismo casi a la vez (la
 *  421, el 14-12-2026): el segundo espera al primero, y el PDF queda una
 *  sola vez en los Documentos del evento. */
const enCamino = new Map<string, Promise<DocumentoTributario>>();

export function guardarCopiaDelPdf(
  repo: DocumentosTributariosRepository,
  conexion: FacturacionCl,
  doc: DocumentoTributario,
  companyId: number,
  quotationId: string | null,
): Promise<DocumentoTributario> {
  const clave = `${companyId}:${doc.id}`;
  const ya = enCamino.get(clave);
  if (ya) return ya;
  const copia = traerLaCopia(
    repo,
    conexion,
    doc,
    companyId,
    quotationId,
  ).finally(() => enCamino.delete(clave));
  enCamino.set(clave, copia);
  return copia;
}

async function traerLaCopia(
  repo: DocumentosTributariosRepository,
  conexion: FacturacionCl,
  doc: DocumentoTributario,
  companyId: number,
  quotationId: string | null,
): Promise<DocumentoTributario> {
  if (doc.folio == null) return doc;
  const pdf = await conexion.obtenerPdf(doc.tipo, doc.folio);
  // Todavía no está: la pantalla dice «PDF en camino» (§9.10).
  if (!pdf) return doc;
  // §9.35: «F383_cliente_460_OC». Si no se pueden leer el cliente, la
  // cotización o la OC, va con lo que hay: la copia no se pierde por eso.
  const datos = await Promise.resolve()
    .then(() => repo.datosDelNombreDelPdf(doc.id, companyId))
    .catch(() => null);
  const nombre = nombreDelPdfDe({
    ...datos,
    tipo: doc.tipo,
    folio: doc.folio,
  });
  const sufijo = doc.ambiente === 'produccion' ? '' : `_${doc.ambiente}`;
  const archivo = `${nombreParaElBalde(nombre)}${sufijo}.pdf`;
  const ruta = quotationId
    ? `c${companyId}/event-documents/${quotationId}/facturas/${archivo}`
    : `c${companyId}/documentos-tributarios/${archivo}`;
  await repo.guardarPdf(ruta, pdf);
  const conPdf = await repo.actualizar(doc.id, companyId, { pdf_path: ruta });
  // §9.39: en Documentos del evento, con un nombre que se lee («Factura
  // N° 386 · $2.805.800»): uno que termina en «.pdf» no se muestra.
  if (quotationId)
    await repo.agregarAlEvento(
      quotationId,
      `${nombreEnElEvento(doc)}${EN_EL_NOMBRE[doc.ambiente] ?? ''}`,
      ruta,
    );
  return conPdf;
}

/**
 * Cuándo se vuelve a pedir el PDF que no llegó al emitir (§9.33): en
 * producción, facturacion.cl lo tiene un rato después de mandar el
 * documento al SII. Medido el 08-11: la factura N° 381 no lo tenía al
 * emitirse y sí dos minutos después; Felipe: *"me da la sensación que si
 * le das unos segundos ya lo trae solo, prueba con 5 a 10 segundos"*. Se
 * pide a los 5 y a los 10 segundos, y después más espaciado, hasta las
 * 36 horas (§9.64). Cuando llega, la copia queda en Documentos → Facturas
 * del evento (`guardarCopiaDelPdf`).
 */
const MINUTO = 60_000;
const HORA = 60 * MINUTO;
export const REINTENTOS_DEL_PDF_MS = [
  // Los primeros segundos (08-11): casi siempre llega aquí.
  5_000,
  5_000,
  10_000,
  20_000,
  MINUTO,
  2 * MINUTO,
  // §9.64 (Felipe, 02-12: *"pide los 5, 15, 30, cada una hora, cada 12
  // horas, cada 24 horas, 36 horas"*): a los 5, 15 y 30 minutos, a la hora,
  // y a las 12, 24 y 36 horas de emitida. Antes se rendía a los 9 minutos
  // y las 398 a 401 de la #407 quedaron sin PDF ni lugar en su evento.
  80_000,
  10 * MINUTO,
  15 * MINUTO,
  30 * MINUTO,
  11 * HORA,
  12 * HORA,
  12 * HORA,
];

/** Lo que queda de los intentos para un documento emitido hace
 *  `transcurrido` ms (al encender el motor, §9.64): uno al tiro, por si se
 *  perdió alguno mientras el motor estaba apagado, y después los que
 *  faltan, a su hora. Vacío si ya pasaron todos. */
export function intentosQueQuedan(
  transcurrido: number,
  esperas: readonly number[] = REINTENTOS_DEL_PDF_MS,
): number[] {
  let acumulado = 0;
  for (let i = 0; i < esperas.length; i++) {
    acumulado += esperas[i];
    if (acumulado > transcurrido)
      return [0, acumulado - transcurrido, ...esperas.slice(i + 1)];
  }
  return [];
}

/** Al encender el motor (§9.64): retoma los intentos de un documento que
 *  sigue esperando su PDF. Los intentos viven en la memoria del motor, y
 *  cada vez que se sube una mejora el motor se reinicia y los perdía. */
export function retomarElPdf(
  repo: DocumentosTributariosRepository,
  conexion: FacturacionCl,
  doc: DocumentoTributario,
  companyId: number,
  registro: Registro,
  ahora = Date.now(),
): boolean {
  const quedan = intentosQueQuedan(ahora - new Date(doc.created_at).getTime());
  if (!quedan.length || doc.folio == null) return false;
  reintentarElPdf(
    repo,
    conexion,
    doc,
    companyId,
    doc.quotation_id,
    registro,
    quedan,
    0,
  );
  return true;
}

interface Registro {
  info(texto: string): void;
  warn(texto: string): void;
}

/**
 * La copia del PDF al emitir, y si todavía no llega, se vuelve a pedir
 * sola por detrás unas veces (Felipe, 08-11: *"el PDF lo dejaría
 * automático, ese siempre se debe extraer solo desde facturación.cl"*).
 * Quien emite no espera: el documento sale con lo que hay, y si al final
 * no llega, se baja al descargarlo (`pedirPdf`).
 */
export async function guardarCopiaDelPdfAlEmitir(
  repo: DocumentosTributariosRepository,
  conexion: FacturacionCl,
  doc: DocumentoTributario,
  companyId: number,
  quotationId: string | null,
  registro: Registro,
  esperas: readonly number[] = REINTENTOS_DEL_PDF_MS,
): Promise<DocumentoTributario> {
  const conPdf = await guardarCopiaDelPdf(
    repo,
    conexion,
    doc,
    companyId,
    quotationId,
  ).catch((e: unknown) => {
    registro.warn(`PDF del documento ${doc.folio}: ${mensajeDe(e)}`);
    return doc;
  });
  if (!conPdf.pdf_path && doc.folio != null)
    reintentarElPdf(
      repo,
      conexion,
      doc,
      companyId,
      quotationId,
      registro,
      esperas,
      0,
    );
  return conPdf;
}

function reintentarElPdf(
  repo: DocumentosTributariosRepository,
  conexion: FacturacionCl,
  doc: DocumentoTributario,
  companyId: number,
  quotationId: string | null,
  registro: Registro,
  esperas: readonly number[],
  intento: number,
): void {
  if (intento >= esperas.length) {
    registro.warn(
      `PDF del documento ${doc.folio}: no llegó en ${esperas.length} intentos; se baja al descargarlo`,
    );
    return;
  }
  const espera = setTimeout(() => {
    void (async () => {
      try {
        const ahora = await repo.documento(doc.id, companyId);
        // Ya llegó (lo pidió alguien) o ya no está emitido: nada que hacer.
        if (!ahora || ahora.pdf_path || ahora.estado !== 'emitido') return;
        const conPdf = await guardarCopiaDelPdf(
          repo,
          conexion,
          ahora,
          companyId,
          quotationId,
        );
        if (conPdf.pdf_path) {
          registro.info(
            `PDF del documento ${doc.folio}: llegó en el intento ${intento + 2}`,
          );
          return;
        }
      } catch (e) {
        registro.warn(`PDF del documento ${doc.folio}: ${mensajeDe(e)}`);
      }
      reintentarElPdf(
        repo,
        conexion,
        doc,
        companyId,
        quotationId,
        registro,
        esperas,
        intento + 1,
      );
    })();
  }, esperas[intento]);
  espera.unref?.();
}
