/**
 * DE DÓNDE VIENE UNA RESERVA Y QUIÉN LA COBRA (doc 26 §7, 16-12-2026). Puro.
 * Los códigos son los del conector de Aloha (`channel.value`).
 */
export const CANALES: Record<string, string> = {
  direct: 'Directa',
  booking_com: 'Booking',
  expedia: 'Expedia',
  airbnb: 'Airbnb',
  despegar: 'Despegar',
  agoda: 'Agoda',
  trip_com: 'Trip.com',
  google: 'Google',
  roombeast: 'RoomBeast',
  pricetravel: 'PriceTravel',
  hotelbeds: 'Hotelbeds',
};

/** El nombre del canal; uno nuevo de Aloha se muestra como venga. */
export const nombreDelCanal = (canal: string) =>
  CANALES[canal] ?? canal.replace(/_/g, ' ');

export const QUIEN_COBRA = ['recepcion', 'canal', 'tarjeta_virtual'] as const;
export type QuienCobra = (typeof QUIEN_COBRA)[number];

/** Un código de canal válido (también los que Aloha agregue). */
export const esCanal = (v: unknown): v is string =>
  typeof v === 'string' && /^[a-z0-9_]{2,40}$/.test(v);

/** Booking y Expedia le ponen al huésped un correo suyo (medido el 16-12 en
 *  las reservas de Valle del Sol). */
export const canalDelCorreo = (
  correo: string | null | undefined,
): string | null => {
  const dominio = (correo ?? '').trim().toLowerCase().split('@')[1] ?? '';
  if (dominio === 'guest.booking.com') return 'booking_com';
  if (/(^|\.)expediapartnercentral\.com$/.test(dominio)) return 'expedia';
  return null;
};

/** Las reservas traídas del Aloha antiguo dicen «direct» y el canal de
 *  verdad va en la nota: «Reserva proveniente de OTA: Despegar». */
export const canalDeLaNota = (nota: string | null | undefined) => {
  const dicho = /proveniente de OTA:\s*([\w.]+)/i.exec(nota ?? '')?.[1];
  if (!dicho) return null;
  const limpio = dicho.toLowerCase().replace(/\W/g, '');
  return (
    Object.keys(CANALES).find((c) => c.replace(/_/g, '') === limpio) ??
    (limpio === 'booking' ? 'booking_com' : null)
  );
};
