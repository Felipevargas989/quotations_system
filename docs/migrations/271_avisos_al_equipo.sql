-- ============================================================
-- 271 · LOS AVISOS AL EQUIPO POR WHATSAPP (doc 28 §46)
-- ============================================================
-- Felipe, 24-12-2026: «que escriba solamente al WhatsApp de recepción y que
-- de este WhatsApp lo reenviemos nosotros a las comunidades».
--
-- 1. `avisos_al_equipo`: a qué teléfono, por qué canal, a qué hora y cuáles.
--    `escribio_en`: la última vez que ese teléfono escribió. WhatsApp deja
--    mandar texto libre solo dentro de las 24 horas siguientes.
-- 2. `avisos_enviados`: qué salió. `clave` impide mandar dos veces lo mismo.
--
-- Idempotente. Va antes del motor.
-- ============================================================

create table if not exists public.avisos_al_equipo (
  company_id   bigint primary key references public.companies(id) on delete cascade,
  canal_id     bigint not null references public.canales_de_conversacion(id) on delete cascade,
  telefono     text not null check (telefono ~ '^[0-9]{8,15}$'),
  hora         smallint not null default 8 check (hora between 6 and 12),
  activo       boolean not null default false,
  dia          boolean not null default true,
  pendientes   boolean not null default true,
  chats        boolean not null default true,
  escribio_en  timestamptz,
  updated_at   timestamptz not null default now()
);

create table if not exists public.avisos_enviados (
  id          bigint generated always as identity primary key,
  company_id  bigint not null references public.companies(id) on delete cascade,
  clave       text not null,
  id_externo  text,
  error       text,
  created_at  timestamptz not null default now(),
  unique (company_id, clave)
);
create index if not exists avisos_enviados_externo_idx
  on public.avisos_enviados (company_id, id_externo);

alter table public.avisos_al_equipo enable row level security;
alter table public.avisos_enviados enable row level security;
revoke all on public.avisos_al_equipo, public.avisos_enviados
  from anon, authenticated;
grant select, insert, update, delete
  on public.avisos_al_equipo, public.avisos_enviados to service_role;

notify pgrst, 'reload schema';
