import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';

/** Cifra los permisos del conector antes de guardarlos (AES-256-GCM), con
 *  una clave que sale de un secreto del motor: quien lea la base no los ve. */
const claveDe = (secreto: string) =>
  createHash('sha256').update(`conector-de-aloha|${secreto}`).digest();

export const cifrar = (texto: string, secreto: string): string => {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', claveDe(secreto), iv);
  const cuerpo = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), cuerpo]).toString('base64');
};

export const descifrar = (cifrado: string, secreto: string): string => {
  const b = Buffer.from(cifrado, 'base64');
  const d = createDecipheriv(
    'aes-256-gcm',
    claveDe(secreto),
    b.subarray(0, 12),
  );
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
};
