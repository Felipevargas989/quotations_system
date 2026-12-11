-- 241 · LA VARITA Y LO QUE SOBRA: EL ADICIONAL COBRADO (doc 14 §Ordenar
-- pagos, Felipe 10-12-2026, caso 353). EN EL LABORATORIO, no en producción.
--
-- Cuando los comprobantes suman más que el total del evento, la varita
-- pregunta: «¿Se devuelve al cliente o se cobró un adicional?». Lo que se
-- devuelve es un reembolso (la tabla `refunds` de siempre, sin cambios).
-- Lo que se cobró como adicional (algo que se cobró y no está en Eventia)
-- queda anotado aquí, en la foto del orden que lo decidió, para que la
-- varita no lo vuelva a preguntar: lo que sobra por decidir es lo pagado
-- por sobre el total, menos los reembolsos, menos la suma de esta columna.
--
-- Solo se puede escribir ESTA columna: la foto sigue sin reescribirse.
--
-- ORDEN: va ANTES del motor nuevo. Sin la columna, la varita igual ordena
-- y propone el reembolso; solo «Se cobró un adicional» falla y lo dice.

alter table public.fotos_del_plan_de_pagos
  add column if not exists adicional_cobrado integer not null default 0
    check (adicional_cobrado >= 0);

comment on column public.fotos_del_plan_de_pagos.adicional_cobrado is
  'Lo que sobraba y se cobró como adicional, decidido en este orden de la varita (caso 353).';

grant update (adicional_cobrado) on public.fotos_del_plan_de_pagos
  to service_role;

notify pgrst, 'reload schema';
