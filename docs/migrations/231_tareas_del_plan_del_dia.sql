-- 231 · LAS TAREAS DEL PLAN DEL DÍA (05-12-2026, doc 10 §21)
--
-- Felipe, 05-12-2026: «lo que me generaba choque era que estuviesen en el
-- lugar donde se confirma el horario de la persona. Es otra etapa del
-- proceso. Una vez que está confirmada toda la gente, abajo se empiezan a
-- asignar las tareas. La mejor parte donde ponerlo es ahí donde aparece el
-- detalle del día».
--
-- Dos cosas, las dos fuera de `event_staff` a propósito (no son la
-- jornada, que lleva horario y monto, ni pasan por el candado de lo
-- liquidado: no tocan plata):
--   · tareas_de_la_persona: Tarea AM y Tarea PM de UNA persona UN día.
--     Si la persona hace dos turnos ese día, es la misma fila.
--   · tareas_generales_del_dia: el recuadro «Tareas generales del día»,
--     uno por empresa y día.
-- Vaciar todas las casillas borra la fila (el motor lo hace).
--
-- Reemplaza la idea de la 218 retirada (`event_staff.tareas_am/pm`, que
-- quedaron vacías solo en el laboratorio y no se usan).
-- Sin relleno: hasta hoy no había tareas guardadas. Idempotente; primero
-- en el laboratorio y, con el «a producción» de Felipe, en producción
-- ANTES del motor.

create table if not exists public.tareas_de_la_persona (
  id bigint generated always as identity primary key,
  company_id bigint not null references public.companies(id) on delete cascade,
  fecha date not null,
  person_id bigint not null references public.people(id) on delete cascade,
  tareas_am text,
  tareas_pm text,
  -- El id de la SESIÓN (`user.id`), sin llave, como en la 222.
  actualizado_por uuid,
  actualizado_en timestamptz not null default now(),
  unique (company_id, fecha, person_id)
);

create table if not exists public.tareas_generales_del_dia (
  company_id bigint not null references public.companies(id) on delete cascade,
  fecha date not null,
  texto text not null,
  actualizado_por uuid,
  actualizado_en timestamptz not null default now(),
  primary key (company_id, fecha)
);

comment on table public.tareas_de_la_persona is
  'Plan del día (doc 10 §21): Tarea AM y Tarea PM de una persona un día. Salen escritas en la hoja impresa.';
comment on table public.tareas_generales_del_dia is
  'Plan del día (doc 10 §21): el recuadro «Tareas generales del día», uno por empresa y día.';

-- Solo el motor (sin el GRANT a service_role, el motor da 500).
alter table public.tareas_de_la_persona enable row level security;
alter table public.tareas_generales_del_dia enable row level security;
revoke all on public.tareas_de_la_persona from anon, authenticated;
revoke all on public.tareas_generales_del_dia from anon, authenticated;
grant select, insert, update, delete on public.tareas_de_la_persona to service_role;
grant select, insert, update, delete on public.tareas_generales_del_dia to service_role;

notify pgrst, 'reload schema';
