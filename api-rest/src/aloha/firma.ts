import { createHmac, timingSafeEqual } from 'crypto';

// LA FIRMA DE LOS AVISOS DE ALOHA (doc 26 §3, 30-11-2026).
//
// Documentación de Aloha, «Firmar y verificar webhooks» (leída el
// 30-11-2026 en docs.aloha.co):
//   X-Webhook-Signature = "sha256=" + hex(hmac_sha256("{ts}.{cuerpo}", secreto))
//   X-Webhook-Timestamp = segundos Unix, como texto
// Se firma el cuerpo CRUDO, tal como llegó: Aloha lo serializa con PHP y
// cualquier otro serializador cambia los bytes con una tilde o una eñe
// (justo los nombres de los huéspedes). La ventana de 5 minutos la pone
// quien recibe; cada reintento llega firmado con su propia hora.
//
// Hospitality (medido con el primer aviso real, 30-11-2026) usa la MISMA
// fórmula en otra cabecera: `Aloha-Signature: t=<segundos>,v1=<hex>`, y
// el id de la entrega en `Aloha-Webhook-Id`. Las dos formas se aceptan.

export type CabecerasDeAloha = {
  firma?: string;
  timestamp?: string;
};

/** Lee `Aloha-Signature: t=...,v1=...` (Hospitality) y la deja en la
 *  forma de `X-Webhook-*` (Pagos). Si no viene, no cambia nada. */
export function cabecerasDeHospitality(
  alohaSignature: string | undefined,
): CabecerasDeAloha {
  if (!alohaSignature) return {};
  const partes = new Map<string, string>();
  for (const pedazo of alohaSignature.split(',')) {
    const [clave, ...resto] = pedazo.split('=');
    if (clave && resto.length) partes.set(clave.trim(), resto.join('=').trim());
  }
  const t = partes.get('t');
  const v1 = partes.get('v1');
  if (!t || !v1) return {};
  return { timestamp: t, firma: `sha256=${v1}` };
}

export function verificarFirmaAloha(
  secreto: string,
  cuerpoCrudo: Buffer,
  cabeceras: CabecerasDeAloha,
  ahoraEnSegundos: number = Math.floor(Date.now() / 1000),
): boolean {
  const { firma, timestamp } = cabeceras;
  if (!secreto || !firma || !timestamp) return false;
  if (!/^\d+$/.test(timestamp)) return false;
  if (Math.abs(ahoraEnSegundos - Number(timestamp)) > 300) return false;

  const hmac = createHmac('sha256', secreto);
  hmac.update(`${timestamp}.`);
  hmac.update(cuerpoCrudo);
  const esperada = Buffer.from(`sha256=${hmac.digest('hex')}`, 'utf8');
  const dada = Buffer.from(firma, 'utf8');
  return dada.length === esperada.length && timingSafeEqual(dada, esperada);
}
