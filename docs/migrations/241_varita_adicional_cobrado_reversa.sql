-- 241 · reversa. Se pierde lo anotado como adicional cobrado: la varita
-- volvería a preguntar por esa plata. Primero bajar el motor que la usa.
revoke update (adicional_cobrado) on public.fotos_del_plan_de_pagos
  from service_role;
alter table public.fotos_del_plan_de_pagos drop column if exists adicional_cobrado;
notify pgrst, 'reload schema';
