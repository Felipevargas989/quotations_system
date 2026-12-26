const HORA = 3_600_000;

/** Hecha en un ensayo (doc 28 §26): no existe en Aloha. Una de verdad tiene
 *  su número desde que queda `reservada`. */
export const esSimulada = (r: {
  estado: string;
  aloha_reserva_id: string | null;
}): boolean =>
  !r.aloha_reserva_id &&
  ['reservada', 'confirmada', 'liberada'].includes(r.estado);

/** Los links de pago de Aloha (doc 28 §23). */
export interface LinkDePago {
  url: string | null;
  estado: string;
  monto: number | null;
}

const registro = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
const lista = (v: unknown) => (Array.isArray(v) ? (v as unknown[]) : []);

const direccion = (v: unknown): string | null =>
  typeof v === 'string' && /^https:\/\/\S+$/.test(v) ? v : null;

/** Lo que trae `get_payment_links` de una reserva. Si la reserva no viene,
 *  lanza: «no la vi» no es «no tiene links». */
export const linksDe = (visto: unknown, reserva: string): LinkDePago[] => {
  const suya = lista(registro(visto).items)
    .map(registro)
    .find((i) => registro(i.booking).id === reserva);
  if (!suya || !Array.isArray(suya.links))
    throw new Error('Aloha no trajo los links de la reserva');
  return lista(suya.links).map((x) => {
    const l = registro(x);
    const estado = registro(l.status).value ?? l.status;
    const monto = Number(registro(l.amount).amount ?? l.amount);
    return {
      url: direccion(l.checkout_url),
      estado: typeof estado === 'string' ? estado : '',
      monto: Number.isFinite(monto) && monto > 0 ? Math.round(monto) : null,
    };
  });
};

/** La dirección que trae la confirmación, si viene. */
export const linkCreado = (r: unknown): string | null => {
  const x = registro(r);
  const res = registro(x.result);
  return (
    [res, registro(res.payment_link), registro(res.link), x]
      .map((v) => direccion(v.checkout_url))
      .find(Boolean) ?? null
  );
};

/** Hasta cuándo se guarda sin pago (doc 28 §35). Con BelIA el cliente está en
 *  el chat: 1 hora. Si la aprueba una persona puede no estar mirando: 3. Por
 *  correo contesta cuando lo lee: 24, salvo que llegue en menos de dos días. */
export const plazoDePago = (
  quien: { id: string | null },
  ahora = Date.now(),
  correo?: { llegada: string },
): string => {
  const conTiempo =
    correo && Date.parse(correo.llegada) - ahora > 2 * 24 * HORA;
  const horas = conTiempo ? 24 : quien.id === null && !correo ? 1 : 3;
  return new Date(ahora + horas * HORA).toISOString();
};

/** Se reserva pagando una noche (COMO_SE_ATIENDE.md). */
export const unaNoche = (r: {
  total: number | string;
  llegada: string;
  salida: string;
}): number => {
  const noches = Math.max(
    1,
    Math.round((Date.parse(r.salida) - Date.parse(r.llegada)) / 86_400_000),
  );
  return Math.ceil(Number(r.total) / noches);
};
