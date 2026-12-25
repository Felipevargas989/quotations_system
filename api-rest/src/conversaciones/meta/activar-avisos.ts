import { BadRequestException } from '@nestjs/common';
import type { TipoDeCanal } from './entrada';
import {
  FALTAN_LOS_AVISOS,
  type MetaClient,
  type PaginaConectable,
} from './meta.client';

export const FALTAN_LOS_DE_INSTAGRAM =
  'Falta un paso en Meta: en la app, Webhooks → Instagram, marca messages. Y en el Instagram del teléfono: Mensajes → Controles → Herramientas conectadas → permitir acceso a los mensajes. Este aviso se quita solo con el primer mensaje.';

export const CAMBIO_OTRO_SISTEMA =
  'Al conectar cambió la conexión de otro sistema con este número. Revisa que Aloha siga recibiendo mensajes.';

export const SOLO_EN_EL_TELEFONO =
  'Ese número funciona solo en el teléfono: Meta todavía no lo habilita para otros sistemas. No se cambió nada.';

/** Avisos que se quitan solos cuando llega el primer mensaje. */
export const esperaElPrimerMensaje = (error: string | null): boolean =>
  error === FALTAN_LOS_AVISOS || error === FALTAN_LOS_DE_INSTAGRAM;

export const SOLO_SIRVE_PARA_INSTAGRAM =
  'Esa llave conecta Instagram, y esta página no tiene uno unido. Para Facebook va la llave de Messenger que genera la app de Meta.';

/** La página y, si tiene, su Instagram. La llave del usuario del sistema
 *  no toca Facebook: el 24-12-2026 reemplazó la buena (doc 28 §60). */
export const cuentasDe = (
  p: PaginaConectable,
): { tipo: TipoDeCanal; id: string; nombre: string }[] => {
  if (p.soloInstagram && !p.instagram)
    throw new BadRequestException(SOLO_SIRVE_PARA_INSTAGRAM);
  return [
    ...(p.soloInstagram
      ? []
      : [{ tipo: 'messenger' as const, id: p.id, nombre: p.nombre }]),
    ...(p.instagram ? [{ tipo: 'instagram' as const, ...p.instagram }] : []),
  ];
};

/** Pide a Meta que avise cada mensaje. Devuelve qué le falta a cada canal. */
export async function activarLosAvisos(
  meta: MetaClient,
  pagina: PaginaConectable,
  app: { app: string; secreto: string; palabra: string },
): Promise<(tipo: TipoDeCanal) => string | null> {
  const avisa = await meta.suscribir(pagina.llave, pagina.id);
  const avisaInstagram =
    !pagina.instagram ||
    (await meta.activarAvisosDeInstagram(app.app, app.secreto, app.palabra));
  return (tipo) => {
    if (tipo === 'instagram')
      return avisa && avisaInstagram ? null : FALTAN_LOS_DE_INSTAGRAM;
    return avisa ? null : FALTAN_LOS_AVISOS;
  };
}
