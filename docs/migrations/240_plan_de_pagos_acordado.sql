-- 240 · LA VARITA «ORDENAR PAGOS» Y EL PLAN ACORDADO (doc 14 §Ordenar
-- pagos, Felipe 10-12-2026). EN EL LABORATORIO, no en producción.
--
-- 1. fotos_del_plan_de_pagos: antes de ordenar, la varita guarda una foto
--    del plan (las cuotas y las piezas de pago, tal como estaban). Si la
--    foto no se guarda, no se ordena. Una fila por cada ordenamiento; el
--    «plan acordado» con el cliente es la foto MÁS ANTIGUA de la
--    cotización (la línea «Plan acordado: 3 cuotas · ver» de Post-Venta).
--    Solo se inserta y se lee: la historia no se reescribe.
--
-- 2. lecturas_de_comprobantes: lo que BelIA leyó de un comprobante (monto,
--    fecha y medio), por ruta del archivo en el balde privado. Es una caché
--    compartida: cada comprobante se lee con IA una sola vez.
--
-- Las dos cuelgan de la cotización (se van con ella) y llevan company_id;
-- el motor filtra siempre por empresa. Sin «ALL TABLES IN SCHEMA»: los
-- permisos van tabla por tabla y solo a service_role, como la 235.
--
-- ORDEN: va ANTES del motor nuevo (la varita escribe la foto primero; sin
-- la tabla, la varita no ordena y lo dice). El motor viejo no las nombra.

create table if not exists public.fotos_del_plan_de_pagos (
  id bigserial primary key,
  company_id bigint not null references public.companies(id),
  quotation_id uuid not null
    references public.quotations(id) on delete cascade,
  -- [{id, payment_number, amount, due_date, status, payment_type, notes,
  --   paid_date}] tal como estaban.
  cuotas jsonb not null,
  -- [{id, payment_id, amount, pago_grupo, transaction_date, created_at,
  --   payment_method, notes, receipt_photo_url}] tal como estaban.
  pagos jsonb not null,
  ordenado_por uuid,
  ordenado_por_nombre text,
  creado_en timestamptz not null default now()
);

create index if not exists fotos_del_plan_de_pagos_de_la_cotizacion
  on public.fotos_del_plan_de_pagos (company_id, quotation_id, creado_en);

comment on table public.fotos_del_plan_de_pagos is
  'La foto del plan de pagos antes de cada «Ordenar pagos»; la más antigua es el plan acordado (doc 14).';

alter table public.fotos_del_plan_de_pagos enable row level security;
revoke all on public.fotos_del_plan_de_pagos from anon, authenticated;
grant select, insert on public.fotos_del_plan_de_pagos to service_role;
grant usage, select on sequence public.fotos_del_plan_de_pagos_id_seq
  to service_role;

create table if not exists public.lecturas_de_comprobantes (
  id bigserial primary key,
  company_id bigint not null references public.companies(id),
  quotation_id uuid not null
    references public.quotations(id) on delete cascade,
  ruta text not null,
  -- false: el archivo no parece un comprobante de pago.
  es_comprobante boolean not null,
  monto integer,
  fecha date,
  medio text,
  leido_en timestamptz not null default now(),
  constraint lecturas_de_comprobantes_una unique (company_id, ruta)
);

comment on table public.lecturas_de_comprobantes is
  'Lo que BelIA leyó de cada comprobante de pago (caché por ruta; doc 14 y doc 20).';

alter table public.lecturas_de_comprobantes enable row level security;
revoke all on public.lecturas_de_comprobantes from anon, authenticated;
grant select, insert, update on public.lecturas_de_comprobantes
  to service_role;
grant usage, select on sequence public.lecturas_de_comprobantes_id_seq
  to service_role;

notify pgrst, 'reload schema';
