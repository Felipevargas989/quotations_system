-- 228: lo que gasta la IA donde hoy no queda anotado.
-- Medición de salud del 01-12-2026 (Felipe: «sí, medirlo»; y antes: «no
-- quiero poner tope, quiero que sea más eficiente»).
--
-- BelIA anota cada respuesta en `asistente_uso`, y Oportunidades en sus
-- tablas (análisis, generación, preguntas, lectura corta). Pero «✨ Crear
-- con IA», «✉ Generar seguimiento» y los correos que prepara BelIA (envío y
-- seguimiento) calculaban el costo y lo perdían: quedaba en el registro del
-- motor y en una nota de la bitácora, nada que se pueda sumar. Los US$120
-- del mes medidos el 01-12 no los incluían.
--
-- Una fila por cada vez que una de esas funciones le pregunta a la IA. No
-- guarda ni la pregunta ni la respuesta: solo quién, qué función, con qué
-- modelo y cuánto. Solo agrega: no cambia datos ni columnas. Sin backfill
-- (lo anterior no se puede reconstruir).

create table if not exists public.uso_de_ia (
  id bigint generated always as identity primary key,
  company_id bigint not null references public.companies(id) on delete cascade,
  -- 'crear_cotizacion', 'seguimiento', 'envio_belia', 'seguimiento_belia'.
  -- Sin check: una función nueva se anota sin migración.
  funcion text not null,
  modelo text not null,
  quotation_id uuid references public.quotations(id) on delete set null,
  tokens_entrada integer not null default 0,
  tokens_salida integer not null default 0,
  tokens_cache_escrita integer not null default 0,
  tokens_cache_leida integer not null default 0,
  -- null si el modelo no tiene precio en la tabla del motor.
  costo_usd numeric(10, 4),
  segundos integer,
  creado_en timestamptz not null default now()
);

create index if not exists idx_uso_de_ia_empresa_fecha
  on public.uso_de_ia (company_id, creado_en desc);

alter table public.uso_de_ia enable row level security;
revoke all on public.uso_de_ia from anon, authenticated;
grant select, insert, update, delete on public.uso_de_ia to service_role;
grant usage, select on sequence public.uso_de_ia_id_seq to service_role;
