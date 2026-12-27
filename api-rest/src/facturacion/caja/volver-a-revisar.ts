import type { User } from 'src/users/entities/user.entity';
import type { CajaRepository, TurnoDeCaja } from './caja.repository';
import { nombreDelPerfil } from './caja.service';

/** §9.89: lo aprobado que se ajusta vuelve a «Por revisar»: la aprobación
 *  era de otros números. La decisión anterior queda en el historial. */
export const volverARevisar = async (
  repo: Pick<CajaRepository, 'cambiarTurno'>,
  user: User,
  turno: TurnoDeCaja,
) => {
  if (!turno.revisado_en) return;
  const antes = turno.revisiones ?? [];
  await repo.cambiarTurno(user.company_id, turno.id, {
    resultado_revision: null,
    revisado_por: null,
    revisado_por_nombre: null,
    revisado_en: null,
    revisiones: [
      ...antes,
      // La de antes del §9.89 no se había anotado en el historial.
      ...(antes.length
        ? []
        : [
            {
              resultado: 'revisada' as const,
              nota: turno.nota_revision,
              por: turno.revisado_por_nombre,
              en: turno.revisado_en,
            },
          ]),
      {
        resultado: 'reabierta' as const,
        nota: null,
        por: nombreDelPerfil(user),
        en: new Date().toISOString(),
      },
    ],
  });
};
