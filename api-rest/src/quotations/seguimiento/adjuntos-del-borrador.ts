import { mensajeDe } from 'src/logging/mensaje-de-error';
import type { AdjuntoDeOutlook, OutlookDeLaCasa } from './outlook';

// LAS FACTURAS EN EL BORRADOR (doc 20 §21; Felipe, 01-12-2026). «Respóndele
// a este cliente» puede llevar adjunto el PDF de las facturas vigentes del
// evento. Quien las elige y revisa el permiso es BelIA
// (`asistente/propuestas/seguimiento-desde-el-chat.ts`); acá solo se cuelgan
// del borrador, que sigue sin enviarse: lo revisa y lo envía una persona.

export type FacturasParaElCorreo = {
  /** Una por factura, para que la IA las nombre con su folio y su monto. */
  lineas: string[];
  adjuntos: AdjuntoDeOutlook[];
};

/** Cuelga los PDF del borrador y dice cuántos quedaron. Uno que falla no
 *  bota el borrador: queda anotado y la persona lo adjunta a mano. */
export async function adjuntarAlBorrador(
  outlook: Pick<OutlookDeLaCasa, 'adjuntar'>,
  buzon: string,
  borradorId: string,
  facturas: FacturasParaElCorreo | undefined,
  logger: { warn(texto: string): void },
): Promise<number> {
  let puestos = 0;
  for (const a of facturas?.adjuntos ?? []) {
    try {
      await outlook.adjuntar(buzon, borradorId, a);
      puestos += 1;
    } catch (e) {
      logger.warn(`no pude adjuntar ${a.name} al borrador: ${mensajeDe(e)}`);
    }
  }
  return puestos;
}
