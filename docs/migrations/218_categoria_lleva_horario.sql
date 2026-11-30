-- 218 · La categoría que no lleva horario (Felipe, 29-11-2026).
--
-- «Los servicios de ingreso nunca llevan horario: son tickets diarios,
-- entrada. Para la cocina sobran.» Un interruptor por categoría en el
-- Catálogo: apagado, sus servicios no aparecen en la lista de horarios de
-- la Ficha de Cocina ni en el resumen del día de Personal. De fábrica,
-- prendido: todo queda como hoy. No toca precios, servicios ni
-- cotizaciones.

alter table public.service_categories
  add column if not exists lleva_horario boolean not null default true;

comment on column public.service_categories.lleva_horario is
  'Falso = sus servicios no piden hora ni aparecen en la Ficha de Cocina ni en el resumen del día (29-11-2026).';
