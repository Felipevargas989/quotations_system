-- ============================================================
-- 262 · LA RESERVA QUE PREPARA BELIA (22-12-2026)
-- ============================================================
-- Doc 28 §22 (sprint 8). BelIA deja lista la reserva de una cabaña con lo que
-- el cliente escribió en el chat; una persona la aprueba y Eventia la crea en
-- Aloha. Una fila por reserva preparada, con lo que pasó con ella.
--
-- `creando` se toma en un solo paso: dos personas que aprueban a la vez no
-- crean dos reservas. `por_revisar` es cuando Aloha no alcanzó a contestar y
-- no se sabe si quedó creada.
--
-- Idempotente. Va después de la 261 y antes del motor.
-- ============================================================

create table if not exists public.reservas_de_conversacion (
  id bigint generated always as identity primary key,
  company_id bigint not null references public.companies(id) on delete cascade,
  conversacion_id bigint not null
    references public.conversaciones(id) on delete cascade,
  mensaje_id bigint not null
    references public.mensajes_de_conversacion(id) on delete cascade,
  estado text not null default 'preparada' check (estado in
    ('preparada', 'creando', 'reservada', 'por_revisar', 'descartada', 'vencida')),
  unidad_id text not null,
  cabana text not null,
  tarifa_id text not null,
  tarifa text not null,
  llegada date not null,
  salida date not null,
  personas integer not null check (personas > 0),
  total numeric not null check (total > 0),
  nombre text not null,
  apellido text not null,
  telefono text not null,
  correo text not null,
  aloha_reserva_id text,
  vence_en timestamptz,
  resuelta_por uuid,
  resuelta_por_nombre text,
  resuelta_en timestamptz,
  created_at timestamptz not null default now(),
  unique (conversacion_id, mensaje_id)
);
create index if not exists idx_reservas_de_conversacion_empresa
  on public.reservas_de_conversacion (company_id, created_at);

comment on table public.reservas_de_conversacion is
  'La reserva de cabaña que BelIA deja lista en un chat y que aprueba una persona (doc 28 §22).';

alter table public.reservas_de_conversacion enable row level security;
revoke all on public.reservas_de_conversacion from anon, authenticated;
grant select, insert, update, delete on public.reservas_de_conversacion
  to service_role;
grant usage, select on sequence public.reservas_de_conversacion_id_seq
  to service_role;
