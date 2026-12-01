import { ForbiddenException } from '@nestjs/common';
import { UserRole } from 'src/users/entities/user.entity';
import { exigirProductosOSoloSinCosto } from '../solo-sin-costo';

// EDITAR UN SERVICIO SIN «PRODUCTOS Y PRECIOS» (doc 22 §10, 01-12-2026):
// Camila marca «sin costo»; el nombre y el precio, solo Felipe.
describe('exigirProductosOSoloSinCosto', () => {
  const felipe = {
    role: UserRole.ADMINISTRADOR,
    permisos: ['catalogo', 'catalogo_productos'] as never,
  };
  const camila = {
    role: UserRole.ADMINISTRADOR,
    permisos: ['catalogo'] as never,
  };

  it('con productos y precios, cambia lo que quiera', () => {
    expect(() =>
      exigirProductosOSoloSinCosto(felipe, { name: 'Palta', price: 500 }),
    ).not.toThrow();
  });

  it('sin él, puede marcar «sin costo»', () => {
    expect(() =>
      exigirProductosOSoloSinCosto(camila, { no_cost: true }),
    ).not.toThrow();
    // Un campo que viene sin valor no cuenta.
    expect(() =>
      exigirProductosOSoloSinCosto(camila, { no_cost: false, name: undefined }),
    ).not.toThrow();
  });

  it.each([
    { price: 500 },
    { name: 'Palta reina' },
    { is_active: false },
    { no_cost: true, price: 1 },
  ])('sin él, no cambia %o', (cambios) => {
    expect(() => exigirProductosOSoloSinCosto(camila, cambios)).toThrow(
      ForbiddenException,
    );
  });

  it('sin la lista en la sesión, vale lo de fábrica del cargo', () => {
    expect(() =>
      exigirProductosOSoloSinCosto(
        { role: UserRole.ADMINISTRADOR },
        { price: 500 },
      ),
    ).not.toThrow();
  });
});
