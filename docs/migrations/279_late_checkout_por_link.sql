-- ============================================================
-- 279 · EL LATE CHECK-OUT SE PAGA POR LINK (doc 28 §79)
-- ============================================================
-- Felipe, 26-12-2026. El cliente lo pide en el chat, Recepción confirma que se
-- puede y Eventia suma el cargo a su reserva en Aloha y manda el link.
--
-- Una fila por pedido, colgada de la reserva del chat. `cobrando` se toma en un
-- solo paso: dos personas que aceptan a la vez no cobran dos veces.
-- `cargo_en` dice que el cargo ya está en Aloha: al reintentar va solo el link.
--
-- Idempotente. Va antes del motor.
-- ============================================================

create table if not exists public.late_checkouts_de_conversacion (
  id bigint generated always as identity primary key,
  company_id bigint not null references public.companies(id) on delete cascade,
  conversacion_id bigint not null
    references public.conversaciones(id) on delete cascade,
  reserva_id bigint not null
    references public.reservas_de_conversacion(id) on delete cascade,
  estado text not null default 'pedido' check (estado in
    ('pedido', 'cobrando', 'por_revisar', 'por_pagar', 'pagado', 'rechazado', 'anulado')),
  monto numeric not null check (monto > 0),
  cargo_en timestamptz,
  link_pago text,
  resuelto_por uuid,
  resuelto_por_nombre text,
  cambio_en timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- Uno vigente por reserva.
create unique index if not exists uq_late_checkout_vigente
  on public.late_checkouts_de_conversacion (reserva_id)
  where estado not in ('rechazado', 'anulado');
create index if not exists idx_late_checkouts_empresa
  on public.late_checkouts_de_conversacion (company_id, estado);

comment on table public.late_checkouts_de_conversacion is
  'El late check-out que un cliente pide en el chat, que confirma Recepción y se paga por link (doc 28 §79).';

alter table public.late_checkouts_de_conversacion enable row level security;
revoke all on public.late_checkouts_de_conversacion from anon, authenticated;
grant select, insert, update, delete on public.late_checkouts_de_conversacion
  to service_role;
grant usage, select on sequence public.late_checkouts_de_conversacion_id_seq
  to service_role;

notify pgrst, 'reload schema';
