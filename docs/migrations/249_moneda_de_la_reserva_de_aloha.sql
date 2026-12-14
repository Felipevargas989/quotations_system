-- 249 · LA MONEDA DE LA RESERVA DE ALOHA (doc 26 §4.3, Felipe 14-12-2026)
--
-- Booking manda las reservas en dólares y Eventia guardaba ese número como
-- pesos: la VDSQ-000994 (US$126,36 pagados) salía por boletear en $126. Se
-- guarda la moneda que trae la API (`currency`) y lo pagado en ella, con
-- decimales. En otra moneda, los pesos los escribe quien emite.
-- Solo agrega. Las filas de antes quedan en CLP hasta que Aloha mande otro
-- aviso o se intente emitir (ahí se vuelven a leer).

alter table public.reservas_de_aloha
  add column if not exists moneda text not null default 'CLP',
  add column if not exists pagado_en_moneda numeric(14, 2);

comment on column public.reservas_de_aloha.moneda is
  'Moneda de la reserva en Aloha (ISO: CLP, USD…). Si no es CLP, total, pagado y saldo NO son pesos (doc 26 §4.3).';
comment on column public.reservas_de_aloha.pagado_en_moneda is
  'Lo pagado en la moneda de la reserva, con decimales; nulo en pesos.';
