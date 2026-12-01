import { permisosDelCargo, sinPermiso } from 'src/auth/permisos';
import type { User } from 'src/users/entities/user.entity';

// EDITAR UN SERVICIO SIN «PRODUCTOS Y PRECIOS» (doc 22 §10, 01-12-2026).
//
// Felipe: «la idea es que precios y nombres los pueda cambiar solo yo...
// Camila las recetas». La puerta de editar un servicio queda abierta a
// quien tiene «Catálogo: recetas y costos», pero solo para la marca «sin
// costo», que es parte del costeo. Cualquier otro campo (nombre, precio,
// activo, tipo de cálculo, sección) exige «Catálogo: productos y precios».

const DEL_COSTEO: readonly string[] = ['no_cost'];

export function exigirProductosOSoloSinCosto(
  user: Pick<User, 'role' | 'permisos'>,
  cambios: object,
): void {
  const prendidos = user.permisos ?? permisosDelCargo(user.role);
  if (prendidos.includes('catalogo_productos')) return;
  const tocados = Object.entries(cambios)
    .filter(([, valor]) => valor !== undefined)
    .map(([campo]) => campo);
  if (tocados.some((campo) => !DEL_COSTEO.includes(campo))) {
    throw sinPermiso(
      'El nombre, el precio y los demás datos de un producto los cambia solo el súper administrador.',
    );
  }
}
