-- ============================================================
-- 260 · EL CLIENTE DEL CHAT, QUIÉN ESTÁ RESPONDIENDO Y EL MOTIVO AL CERRAR
--       (22-12-2026)
-- ============================================================
-- Doc 28 §16 (sprint 3b, segunda parte).
--
-- 1) `client_id`: el cliente de Eventia. Lo confirma una persona. Si se
--    borra el cliente, el chat queda sin reconocer.
-- 2) `escribe_*`: quién está escribiendo una respuesta y desde cuándo. Vale
--    unos segundos.
-- 3) `cierres_de_conversacion`: cada cierre con su motivo. Tabla propia: un
--    chat se reabre y se vuelve a cerrar, y cada vez cuenta.
--
-- Idempotente. Va después de la 259 y antes del motor.
-- ============================================================

alter table public.conversaciones
  add column if not exists client_id uuid
    references public.clients(id) on delete set null,
  add column if not exists escribe_id uuid,
  add column if not exists escribe_nombre text,
  add column if not exists escribe_en timestamptz;

create index if not exists idx_conversaciones_cliente
  on public.conversaciones (client_id) where client_id is not null;

create table if not exists public.cierres_de_conversacion (
  id bigint generated always as identity primary key,
  company_id bigint not null references public.companies(id) on delete cascade,
  conversacion_id bigint not null
    references public.conversaciones(id) on delete cascade,
  motivo text not null,
  autor_id uuid,
  autor_nombre text,
  created_at timestamptz not null default now()
);
create index if not exists idx_cierres_de_conversacion_chat
  on public.cierres_de_conversacion (conversacion_id, created_at desc);
create index if not exists idx_cierres_de_conversacion_empresa
  on public.cierres_de_conversacion (company_id, created_at);

alter table public.cierres_de_conversacion enable row level security;
revoke all on public.cierres_de_conversacion from anon, authenticated;
grant select, insert, update, delete on public.cierres_de_conversacion
  to service_role;
grant usage, select on sequence public.cierres_de_conversacion_id_seq
  to service_role;
