-- ============================================================
-- 280 · LOS AVISOS AL EQUIPO, A MÁS DE UN TELÉFONO (doc 28 §81)
-- ============================================================
-- Felipe, 26-12-2026: que los avisos le lleguen también a Camila, y que cada
-- quien conteste su «ok».
--
-- El primero sigue en `avisos_al_equipo.telefono`; aquí van los demás. Cada
-- uno con su `escribio_en`: las 24 horas de WhatsApp son por teléfono.
--
-- Idempotente. Va antes del motor.
-- ============================================================

create table if not exists public.telefonos_de_avisos (
  id           bigint generated always as identity primary key,
  company_id   bigint not null references public.companies(id) on delete cascade,
  nombre       text not null check (length(btrim(nombre)) between 1 and 60),
  telefono     text not null check (telefono ~ '^[0-9]{8,15}$'),
  escribio_en  timestamptz,
  created_at   timestamptz not null default now(),
  unique (company_id, telefono)
);

alter table public.telefonos_de_avisos enable row level security;
revoke all on public.telefonos_de_avisos from anon, authenticated;
grant select, insert, update, delete on public.telefonos_de_avisos
  to service_role;
grant usage, select on sequence public.telefonos_de_avisos_id_seq
  to service_role;

notify pgrst, 'reload schema';
