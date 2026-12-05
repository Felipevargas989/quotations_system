-- ============================================================
-- 232 · LAS LECCIONES DEL SEMÁFORO (05-12-2026)
-- ============================================================
-- Decisión 161 del doc 17: los pasos 3 y 4 de la decisión 113, el ciclo de
-- aprendizaje del semáforo. Felipe, 29-10: «pongamos un ciclo de
-- aprendizaje en función de las licitaciones que voy descartando ... que
-- verde sea realmente lo que sea verde»; con el plan, «me parece perfecto»;
-- y el 05-12: «El 7 ya programémoslo».
--
-- `oportunidades_lecciones`: lo que la IA propone una vez por semana
-- mirando `oportunidades_decisiones` (migración 175). Cada lección es una
-- regla en palabras para la lectura del semáforo, con su porqué y los
-- casos que la sostienen. Nace «propuesta»; la empresa la aprueba o la
-- rechaza en Oportunidades → Semáforo. Solo las aprobadas cambian los
-- colores (se suman a las instrucciones de la lectura); una aprobada se
-- puede «retirar» y deja de valer.
--
-- `oportunidades_lecciones_corridas`: cada pasada semanal de la IA, una
-- por empresa y semana (el índice único es el candado: una pasada a la
-- semana, no por licitación), con lo que leyó y lo que costó.
--
-- La medición semanal (paso 4) no necesita tabla: sale de
-- `oportunidades_decisiones`.
--
-- Datos de cada empresa, con company_id: RLS sin políticas, nada para anon
-- ni authenticated; solo el motor (service_role), sin borrar.
-- Idempotente; primero en el laboratorio y después en producción.
-- ============================================================

create table if not exists public.oportunidades_lecciones (
  id bigint generated always as identity primary key,
  company_id bigint not null,
  -- El lunes (hora de Chile) de la semana en que se propuso.
  semana date not null,
  -- La regla, como la leerá la IA del semáforo.
  texto text not null,
  -- Por qué, con números de las decisiones.
  porque text not null,
  -- Los códigos de las oportunidades que la sostienen.
  casos jsonb not null default '[]'::jsonb,
  -- 'baja': pinta más bajo lo que la empresa descarta; 'sube': lo contrario.
  efecto text not null default 'baja' check (efecto in ('baja', 'sube')),
  estado text not null default 'propuesta'
    check (estado in ('propuesta', 'aprobada', 'rechazada', 'retirada')),
  corrida_id bigint,
  decidida_por uuid,
  decidida_en timestamptz,
  creado_en timestamptz not null default now()
);

create index if not exists idx_oportunidades_lecciones_empresa
  on public.oportunidades_lecciones (company_id, estado, creado_en desc);

create table if not exists public.oportunidades_lecciones_corridas (
  id bigint generated always as identity primary key,
  company_id bigint not null,
  semana date not null,
  origen text not null default 'reloj' check (origen in ('reloj', 'manual')),
  estado text not null default 'corriendo'
    check (estado in ('corriendo', 'lista', 'error')),
  -- Cuántas decisiones leyó y cuántas lecciones propuso.
  decisiones integer,
  propuestas integer,
  modelo text,
  tokens_entrada integer,
  tokens_salida integer,
  costo_usd numeric(10, 4),
  error text,
  creado_en timestamptz not null default now(),
  terminado_en timestamptz
);

create unique index if not exists oportunidades_lecciones_una_por_semana
  on public.oportunidades_lecciones_corridas (company_id, semana);

comment on table public.oportunidades_lecciones is
  'Decisión 161 (pasos 3 y 4 de la 113): lo que la IA propone cada semana para afinar el semáforo. Solo las aprobadas cambian los colores.';
comment on table public.oportunidades_lecciones_corridas is
  'Decisión 161: cada pasada semanal que propone lecciones, una por empresa y semana.';

alter table public.oportunidades_lecciones enable row level security;
alter table public.oportunidades_lecciones_corridas enable row level security;
revoke all on public.oportunidades_lecciones from anon, authenticated;
revoke all on public.oportunidades_lecciones_corridas from anon, authenticated;
grant select, insert, update on public.oportunidades_lecciones to service_role;
grant select, insert, update on public.oportunidades_lecciones_corridas
  to service_role;
revoke delete, truncate on public.oportunidades_lecciones from service_role;
revoke delete, truncate on public.oportunidades_lecciones_corridas
  from service_role;
notify pgrst, 'reload schema';
