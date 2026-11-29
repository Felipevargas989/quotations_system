-- 218 · Las tareas de la jornada, mañana y tarde (Felipe, 28-11-2026).
--
-- La hoja impresa del día lleva dos columnas, «Tareas AM» y «Tareas PM».
-- Si se escriben en la casilla de la planificación, salen impresas; si
-- quedan vacías, el espacio sale en blanco para escribirlas a mano.
-- Texto libre por jornada (una fila de event_staff = una persona un día).
-- Sin relleno: lo que existe queda sin tareas, que es lo de hoy.

alter table public.event_staff
  add column if not exists tareas_am text,
  add column if not exists tareas_pm text;

comment on column public.event_staff.tareas_am is
  'Tareas de la mañana de esa jornada; se imprimen en la hoja del día (doc 10 §16).';
comment on column public.event_staff.tareas_pm is
  'Tareas de la tarde de esa jornada; se imprimen en la hoja del día (doc 10 §16).';
