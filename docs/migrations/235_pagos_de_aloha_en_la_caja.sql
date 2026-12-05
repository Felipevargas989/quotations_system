-- 235 · LOS PAGOS DE ALOHA EN LA CAJA DE RECEPCIÓN (doc 26 §6, 05-12-2026)
--
-- Felipe, 05-12-2026: la gente llega, paga la cabaña en recepción y el
-- pago se registra en Aloha; la caja de Eventia no lo veía y el cierre
-- quedaba con una «sobra» ($132.000 en tarjetas ese día). «Sí, prográmalo».
--
-- `pagos_de_aloha`: cada pago que Aloha avisa (`booking.payment_registered`,
-- su `transaction_id`), con su monto y su método tal como lo dice Aloha.
-- `medio` es lo que cuenta en la caja: 'efectivo' o 'tarjeta' (Aloha no
-- distingue débito de crédito); nulo = no pasa por la caja de recepción
-- (transferencia, pago web de Aloha). `turno_de_caja_id` es la caja de
-- recepción que estaba abierta cuando llegó el aviso; sin caja abierta,
-- nulo. `revertido_en`: Aloha avisó que se revirtió; deja de contar.

create table if not exists public.pagos_de_aloha (
  id bigserial primary key,
  company_id integer not null references public.companies(id),
  pago_id text not null,
  reserva_id text not null,
  codigo text,
  huesped text,
  cabana text,
  monto integer not null,
  metodo text not null,
  medio text check (medio is null or medio in ('efectivo', 'tarjeta')),
  registrado_en timestamptz not null,
  turno_de_caja_id bigint references public.turnos_de_caja(id),
  revertido_en timestamptz,
  created_at timestamptz not null default now(),
  constraint pagos_de_aloha_uno unique (company_id, pago_id)
);

create index if not exists pagos_de_aloha_del_turno
  on public.pagos_de_aloha (turno_de_caja_id)
  where turno_de_caja_id is not null;

comment on table public.pagos_de_aloha is
  'Cada pago que Aloha Hospitality avisa, con el turno de la caja de recepción abierta en ese momento (doc 26 §6).';

alter table public.pagos_de_aloha enable row level security;
revoke all on public.pagos_de_aloha from anon, authenticated;
grant select, insert, update on public.pagos_de_aloha to service_role;
grant usage, select on sequence public.pagos_de_aloha_id_seq to service_role;
revoke delete, truncate on public.pagos_de_aloha from service_role;

notify pgrst, 'reload schema';
