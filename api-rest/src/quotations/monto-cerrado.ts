import { ForbiddenException } from '@nestjs/common';
import { UserRole } from '../users/entities/user.entity';

// EL MONTO CERRADO (doc 27; Felipe, 17-12-2026): lo que se cobra queda fijo
// aunque cambien los servicios o las personas. La cuenta vive en
// `utils/money.ts`; acá, quién lo puede poner. Solo administración: cierra el
// precio por fuera del tope de descuento de los demás cargos, que igual
// pueden cambiar los servicios y las personas de una con monto cerrado.

export const SOLO_ADMINISTRACION =
  'El monto cerrado lo pone, lo cambia o lo quita administración.';

type Monto = number | string | null | undefined;

/** Lanza 403 si el cargo cambia el monto cerrado sin ser administración.
 *  `nuevo` undefined = el guardado no lo toca. Sin cargo (los llamados
 *  internos del motor), no se revisa. */
export const revisarMontoCerrado = (
  role: string | null | undefined,
  nuevo: Monto,
  antes?: Monto,
): void => {
  if (!role || role === (UserRole.ADMINISTRADOR as string)) return;
  if (nuevo === undefined) return;
  if ((Number(nuevo) || 0) === (Number(antes) || 0)) return;
  throw new ForbiddenException(SOLO_ADMINISTRACION);
};
