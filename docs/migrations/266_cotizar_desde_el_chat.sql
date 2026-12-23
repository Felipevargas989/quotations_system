-- ============================================================
-- 266 · COTIZAR EVENTOS DESDE EL CHAT (doc 28 §32, 23-12-2026)
-- ============================================================
-- Felipe: «cotizar desde Eventia automático. Pidiendo los datos, rellenando
-- la ficha y enviando la cotización por el mismo chat».
--
-- 1. El canal guarda si BelIA manda la cotización sola (`cotiza_sola`).
--    Parte apagado: aplicarla no cambia nada.
-- 2. Los datos que juntó en un chat y la cotización que salió de ahí.
--
-- Idempotente. Va antes del motor.
-- ============================================================

alter table public.canales_de_conversacion
  add column if not exists cotiza_sola boolean not null default false;

create table if not exists public.cotizaciones_de_conversacion (
  id bigint generated always as identity primary key,
  company_id bigint not null references public.companies(id) on delete cascade,
  conversacion_id bigint not null
    references public.conversaciones(id) on delete cascade,
  mensaje_id bigint not null
    references public.mensajes_de_conversacion(id) on delete cascade,
  estado text not null default 'preparada' check (estado in
    ('preparada', 'armando', 'lista', 'enviando', 'enviada', 'descartada',
     'vencida')),
  tipo_evento text not null,
  fecha date not null,
  fecha_termino date,
  adultos integer not null check (adultos >= 0),
  ninos integer not null default 0 check (ninos >= 0),
  alojan boolean not null default false,
  pedido text not null,
  tipo_cliente text not null,
  -- El club o grupo, si lo dijo: ese es el cliente y `nombre`, el contacto.
  grupo text,
  nombre text not null,
  telefono text,
  correo text,
  cotizacion_id uuid references public.quotations(id) on delete set null,
  por_revisar text[] not null default '{}',
  resuelta_por uuid,
  resuelta_por_nombre text,
  resuelta_en timestamptz,
  created_at timestamptz not null default now(),
  unique (conversacion_id, mensaje_id)
);
create index if not exists idx_cotizaciones_de_conversacion_empresa
  on public.cotizaciones_de_conversacion (company_id, created_at);
create index if not exists idx_cotizaciones_de_conversacion_cotizacion
  on public.cotizaciones_de_conversacion (cotizacion_id)
  where cotizacion_id is not null;

comment on table public.cotizaciones_de_conversacion is
  'Los datos de un evento que juntó BelIA en un chat y la cotización que salió de ahí (doc 28 §32).';

alter table public.cotizaciones_de_conversacion enable row level security;
revoke all on public.cotizaciones_de_conversacion from anon, authenticated;
grant select, insert, update, delete on public.cotizaciones_de_conversacion
  to service_role;
grant usage, select on sequence public.cotizaciones_de_conversacion_id_seq
  to service_role;
