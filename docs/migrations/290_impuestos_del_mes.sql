-- 290 · LOS IMPUESTOS DE CADA MES (doc 29 §9). Lo que se necesita para calcular
-- el F29: el resumen del registro de compras y ventas del SII, los anticipos,
-- las boletas de honorarios, la UTM, y lo que se declaró y pagó. No guarda el
-- resultado: se calcula al leer. Nada se presenta ni se paga.
create table if not exists public.impuestos_meses (
  company_id integer not null references public.companies(id) on delete cascade,
  mes text not null check (mes ~ '^20\d{2}-(0[1-9]|1[0-2])$'),
  ventas jsonb not null default '[]'::jsonb,
  compras jsonb not null default '[]'::jsonb,
  sin_aceptar jsonb not null default '[]'::jsonb,
  anticipos jsonb not null default '[]'::jsonb,
  honorarios jsonb not null default '[]'::jsonb,
  utm integer,
  utm_siguiente integer,
  -- Los códigos del F29 presentado; nulo si no se tiene su detalle.
  declarado jsonb,
  pagado jsonb,
  registro_al date,
  -- Lo escribe una persona: nulo mientras nadie lo confirme.
  impuesto_unico integer check (impuesto_unico >= 0),
  impuesto_unico_por text,
  leido_en timestamptz not null default now(),
  primary key (company_id, mes)
);
alter table public.impuestos_meses enable row level security;
revoke all on public.impuestos_meses from anon, authenticated;
grant select, insert, update, delete on public.impuestos_meses to service_role;
notify pgrst, 'reload schema';
