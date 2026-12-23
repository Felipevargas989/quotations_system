-- ============================================================
-- 259 · QUIÉN ESTÁ A CARGO DE UN CHAT Y NOTAS INTERNAS (22-12-2026)
-- ============================================================
-- Doc 28 §15 (sprint 3b, primera parte).
--
-- 1) `asignada_a`: la persona a cargo (su user_id) y su nombre de ese día.
--    Quien responde primero un chat libre queda a cargo.
-- 2) `notas_de_conversacion`: lo que el equipo se deja escrito. Va en su
--    propia tabla, y no entre los mensajes, para que ninguna salida hacia
--    el cliente la pueda leer.
--
-- Idempotente. Va después de la 256 y antes del motor.
-- ============================================================

alter table public.conversaciones
  add column if not exists asignada_a uuid,
  add column if not exists asignada_nombre text;

create index if not exists idx_conversaciones_a_cargo
  on public.conversaciones (company_id, asignada_a);

create table if not exists public.notas_de_conversacion (
  id bigint generated always as identity primary key,
  company_id bigint not null references public.companies(id) on delete cascade,
  conversacion_id bigint not null
    references public.conversaciones(id) on delete cascade,
  texto text not null,
  autor_id uuid,
  autor_nombre text,
  created_at timestamptz not null default now()
);
create index if not exists idx_notas_de_conversacion_chat
  on public.notas_de_conversacion (conversacion_id, created_at);

comment on table public.notas_de_conversacion is
  'Notas internas de un chat (doc 28 §15). El cliente nunca las ve: ninguna salida lee esta tabla.';

alter table public.notas_de_conversacion enable row level security;
revoke all on public.notas_de_conversacion from anon, authenticated;
grant select, insert, update, delete on public.notas_de_conversacion
  to service_role;
grant usage, select on sequence public.notas_de_conversacion_id_seq
  to service_role;
