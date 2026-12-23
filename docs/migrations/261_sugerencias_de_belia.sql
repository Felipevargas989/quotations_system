-- ============================================================
-- 261 · LA RESPUESTA QUE SUGIERE BELIA (22-12-2026)
-- ============================================================
-- Doc 28 §18 (sprint 5). Una fila por cada respuesta que BelIA propone en un
-- chat y qué hizo el equipo con ella: de ahí sale la racha de la escalera de
-- la autonomía (§5.6).
--
-- 1) Una sola por mensaje del cliente: si dos personas abren el chat a la
--    vez, vale la primera.
-- 2) `gasto_de_ia`: suma en la base. Leer las filas desde el motor se corta
--    en 1.000 y el cupo no se cumpliría.
--
-- Idempotente. Va después de la 260 y antes del motor.
-- ============================================================

create table if not exists public.sugerencias_de_conversacion (
  id bigint generated always as identity primary key,
  company_id bigint not null references public.companies(id) on delete cascade,
  conversacion_id bigint not null
    references public.conversaciones(id) on delete cascade,
  mensaje_id bigint not null
    references public.mensajes_de_conversacion(id) on delete cascade,
  accion text not null check (accion in ('responder', 'pasar')),
  texto text not null,
  nota text,
  no_supo text,
  se_apoya_en text,
  avisos text[] not null default '{}',
  estado text not null default 'propuesta' check (estado in
    ('propuesta', 'tal_cual', 'corregida', 'no_usada', 'descartada', 'vencida')),
  texto_enviado text,
  resuelta_por uuid,
  resuelta_en timestamptz,
  modelo text not null,
  created_at timestamptz not null default now(),
  unique (conversacion_id, mensaje_id)
);
create index if not exists idx_sugerencias_de_conversacion_empresa
  on public.sugerencias_de_conversacion (company_id, created_at);

comment on table public.sugerencias_de_conversacion is
  'Lo que BelIA sugirió responder en un chat y qué se hizo con eso (doc 28 §18). No sale al cliente.';

alter table public.sugerencias_de_conversacion enable row level security;
revoke all on public.sugerencias_de_conversacion from anon, authenticated;
grant select, insert, update, delete on public.sugerencias_de_conversacion
  to service_role;
grant usage, select on sequence public.sugerencias_de_conversacion_id_seq
  to service_role;

create or replace function public.gasto_de_ia(
  p_company_id bigint, p_funcion text, p_desde timestamptz
) returns numeric
language sql stable
set search_path = ''
as $$
  select coalesce(sum(costo_usd), 0)
  from public.uso_de_ia
  where company_id = p_company_id
    and funcion = p_funcion
    and creado_en >= p_desde;
$$;
revoke all on function public.gasto_de_ia(bigint, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.gasto_de_ia(bigint, text, timestamptz)
  to service_role;
