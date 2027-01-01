import { cuando } from './avisos';
import { lateParaBelia } from './late-checkout';
import { esSimulada, unaNoche } from './links';
import type { ReservaDelChat } from './reservas.repository';

/** Lo que BelIA sabe de la reserva de ese chat (doc 28 §24). */
export interface ReservaParaBelia {
  /** Lo que lee ella: va como dato en la conversación. */
  datos: Record<string, unknown>;
  /** Los montos y el link que puede repetir sin que salte el aviso. */
  montos: number[];
  enlaces: string[];
  /** Ya hay una hecha: no prepara otra encima. */
  hecha: boolean;
}

/** Desde cuándo vale lo que se sabe: una sugerencia anterior ya no sirve. */
export const cambioDeLaReserva = (r: ReservaDelChat | null): number =>
  Math.max(
    Date.parse(r?.resuelta_en ?? '') || 0,
    (r?.link_pago && Date.parse(r.link_pedido_en ?? '')) || 0,
    // El pedido lo escribe ella misma: no la hace pensar de nuevo.
    (r?.late && r.late.estado !== 'pedido' && Date.parse(r.late.cambio_en)) ||
      0,
  );

/** `segura` es que Aloha acaba de contestar. Sin eso no se afirma nada. */
export const reservaParaBelia = (
  r: ReservaDelChat,
  segura: boolean,
  hoy: string,
): ReservaParaBelia | null => {
  // Una estadía que ya pasó no es de lo que está preguntando.
  if (r.salida < hoy) return null;
  const total = Number(r.total);
  const pagado = Number(r.pagado ?? 0);
  const noche = Number(r.link_monto ?? unaNoche(r));
  const estadia = {
    cabana: r.cabana,
    incluye: r.tarifa,
    llegada: r.llegada,
    salida: r.salida,
    personas: r.personas,
    total,
  };
  const lista = (
    situacion: string,
    mas: object = {},
    montos: number[] = [],
    enlaces: string[] = [],
    hecha = true,
  ) => ({
    datos: { situacion, ...estadia, ...mas },
    montos: [total, ...montos],
    enlaces,
    hecha,
  });

  if (r.estado === 'preparada')
    return lista(
      'Con sus datos listos, todavía sin reservar. Si la sigue queriendo, usa preparar_reserva de nuevo.',
      {},
      [],
      [],
      false,
    );
  if (!segura || r.estado === 'creando' || r.estado === 'por_revisar')
    return lista(
      'Recepción la está revisando. No digas en qué está: pasa el chat.',
    );
  if (r.estado === 'confirmada') {
    const late = lateParaBelia(r.late);
    // En Aloha el late check-out se paga en la misma reserva: no es abono.
    const abonado =
      r.late?.estado === 'pagado' && !esSimulada(r)
        ? Math.max(0, pagado - Number(r.late.monto))
        : pagado;
    const falta = Math.max(0, total - abonado);
    return abonado > 0
      ? lista(
          'Confirmada, con el pago registrado.',
          { pagado: abonado, falta_pagar: falta, ...late.datos },
          [abonado, falta, ...late.montos],
          late.enlaces,
        )
      : lista(
          'Confirmada por recepción, sin un pago registrado.',
          late.datos,
          late.montos,
          late.enlaces,
        );
  }
  if (r.estado === 'liberada')
    return lista(
      'Cancelada: la cabaña ya no está tomada para el cliente. Si todavía la quiere, consulta de nuevo la disponibilidad.',
      {},
      [],
      [],
      false,
    );
  if (r.vence_en && Date.parse(r.vence_en) <= Date.now())
    return lista(
      'Se cumplió el plazo y el pago no aparece registrado. No digas que la perdió ni que sigue guardada: pasa el chat.',
    );
  return lista(
    'Tomada a nombre del cliente. Se confirma pagando una noche, y ese pago todavía no aparece registrado.',
    {
      para_confirmar: noche,
      ...(r.vence_en ? { plazo_para_pagar: cuando(r.vence_en) } : {}),
      como_pagar: r.link_pago ?? 'Recepción le va a mandar el link de pago.',
      ...(r.link_pago && {
        si_ya_pago:
          'Si dice que pagó o manda una foto después del link: dale las gracias, dile que su pago se está confirmando, que puede demorar hasta 30 minutos y que le avisamos por aquí apenas esté listo. No digas que ya está recibido. Pasa el chat.',
      }),
    },
    [noche],
    r.link_pago ? [r.link_pago] : [],
  );
};
