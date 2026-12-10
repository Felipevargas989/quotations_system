-- 240 · reversa. Se pierden las fotos del plan (el plan acordado) y la
-- caché de lecturas. Primero bajar el motor que las usa.
drop table if exists public.lecturas_de_comprobantes;
drop table if exists public.fotos_del_plan_de_pagos;
notify pgrst, 'reload schema';
