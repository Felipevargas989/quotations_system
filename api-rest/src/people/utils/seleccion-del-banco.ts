/**
 * SELECCIONADA EN EL BANCO (doc 10 §22, migración 233, 05-12-2026).
 *
 * Felipe paga en Santander Office Banking en dos tiempos: recorre «Pagar
 * una a una» SELECCIONANDO cada transferencia, y al final aprueba hasta
 * 20 por vez con Santander Pass. Antes, «Ya la pagué» daba a la persona
 * por pagada al seleccionarla; si el banco se caía antes de aprobar,
 * quedaba gente pagada en Eventia sin haber recibido nada (Nómina
 * 05-12-2026: 7 personas, desmarcadas a mano por SQL).
 *
 * Tres estados por persona de una nómina (una fila de `payroll_people`):
 *   · pagada       = las dos marcas (así cuenta `findPayrolls` desde el 16-08)
 *   · seleccionada = `selected_at` puesto y todavía sin pagar
 *   · pendiente    = lo demás
 *
 * Reglas puras: el servicio lee los pagos de la nómina, estas funciones
 * dicen a quién se le aplica cada botón, y el repositorio escribe.
 */

export interface PagoDeLaNomina {
  person_id: number;
  jornada_paid: boolean | null;
  propina_paid: boolean | null;
  selected_at?: string | null;
}

export type EstadoEnElBanco = 'pagada' | 'seleccionada' | 'pendiente';

export const estadoEnElBanco = (p: PagoDeLaNomina): EstadoEnElBanco => {
  if (p.jornada_paid && p.propina_paid) return 'pagada';
  return p.selected_at ? 'seleccionada' : 'pendiente';
};

const deLaLista = (pagos: readonly PagoDeLaNomina[], personIds: number[]) => {
  const pedidos = new Set(personIds);
  return pagos.filter((p) => pedidos.has(p.person_id));
};

/**
 * «Seleccionada en el banco» (true) o «Quitar» / «Se cayó el banco»
 * (false). Se selecciona solo lo pendiente y se suelta solo lo
 * seleccionado: lo pagado no se toca desde acá (para eso, «Desmarcar»).
 */
export const aQuienSeleccionar = (
  pagos: readonly PagoDeLaNomina[],
  personIds: number[],
  seleccionada: boolean,
): number[] =>
  deLaLista(pagos, personIds)
    .filter(
      (p) =>
        estadoEnElBanco(p) === (seleccionada ? 'pendiente' : 'seleccionada'),
    )
    .map((p) => p.person_id);

/**
 * «Aprobé en el banco»: pasan a pagadas las que estaban seleccionadas,
 * todas con la misma hora. Una persona que la pantalla mandó pero que
 * ya no está seleccionada (otra pestaña la soltó o ya la pagó) queda
 * fuera: aprobar nunca paga algo que no se seleccionó.
 */
export const aQuienAprobar = (
  pagos: readonly PagoDeLaNomina[],
  personIds: number[],
): number[] =>
  deLaLista(pagos, personIds)
    .filter((p) => estadoEnElBanco(p) === 'seleccionada')
    .map((p) => p.person_id);

/**
 * Lo que escribe marcar o desmarcar a mano una persona.
 *
 * Zona de riesgo 14 del mapa 08: `paid_at` decide en qué mes del panel
 * de caja cae el pago (`utils/pagado-por-mes.ts`), y antes cada llamada
 * lo pisaba con la hora actual, también al desmarcar. Ahora:
 *   · marcar algo pagado pone `paid_at` = ahora;
 *   · desmarcar las dos marcas lo deja NULO (la persona vuelve a
 *     pendiente y sale de la caja);
 *   · desmarcar una sola no lo toca (la otra sigue pagada en su mes).
 * Marcar o desmarcar a mano termina siempre la selección del banco.
 */
export const cambiosDelPago = (
  pago: { jornada_paid?: boolean; propina_paid?: boolean },
  ahora: string,
): Record<string, unknown> => {
  const cambios: Record<string, unknown> = { selected_at: null };
  if (pago.jornada_paid !== undefined) cambios.jornada_paid = pago.jornada_paid;
  if (pago.propina_paid !== undefined) cambios.propina_paid = pago.propina_paid;
  if (pago.jornada_paid === true || pago.propina_paid === true) {
    cambios.paid_at = ahora;
  } else if (pago.jornada_paid === false && pago.propina_paid === false) {
    cambios.paid_at = null;
  }
  return cambios;
};
