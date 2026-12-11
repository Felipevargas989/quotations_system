-- 244 · EL CANDADO DE LOS PAGOS DE UN EVENTO (doc 14 §Ordenar pagos, mejora 5
-- de la revisión del 11-12-2026; Felipe: «Sí, corrígelo»). EN EL LABORATORIO,
-- no en producción.
--
-- Dos envíos al mismo tiempo (dos pestañas o dos personas) de «Sí, ordenar»
-- de la varita o de «Registrar pago» con plata que sobra podían hacer nacer
-- dos reembolsos o dos adicionales por lo mismo: los dos leían el plan antes
-- de que el otro escribiera. Con este candado, la base deja a UNO solo por
-- evento: el motor inserta la fila del evento al empezar y la borra al
-- terminar; el segundo choca con la llave primaria (23505) y recibe 409
-- «otra persona está registrando un pago en este evento». Al volver a
-- intentarlo, la huella o el monto propuesto ya cambiaron y vuelve a
-- preguntar.
--
-- Un candado de más de 2 minutos se da por abandonado (el motor se cayó a
-- medio camino) y el siguiente lo reemplaza.
--
-- ORDEN: va ANTES del motor nuevo. Sin la tabla, el motor sigue sin candado
-- y lo avisa en su registro (como antes de esta migración).

create table if not exists public.candados_de_pagos (
  quotation_id uuid primary key
    references public.quotations(id) on delete cascade,
  company_id bigint not null references public.companies(id),
  -- Qué lo tomó: «ordenar» (la varita) o «registrar» (Registrar pago).
  que text not null,
  desde timestamptz not null default now()
);

comment on table public.candados_de_pagos is
  'Un solo envío a la vez por evento en «Sí, ordenar» y «Registrar pago» con sobrante (doc 14, mejora 5 del 11-12-2026).';

alter table public.candados_de_pagos enable row level security;
revoke all on public.candados_de_pagos from anon, authenticated;
grant select, insert, delete on public.candados_de_pagos to service_role;

notify pgrst, 'reload schema';
