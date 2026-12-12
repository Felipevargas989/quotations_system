-- 246 · EL LINK PARA CONFIRMAR TURNOS (doc 10 §27, 12-12-2026)
--
-- Felipe, 12-12: *"crear en Eventia como un link para enviarle a la gente y
-- que la gente pueda entrar y confirmar sus horarios y su monto. No puede
-- editar ni los horarios ni el monto, solamente confirmar su asistencia"*.
--
--   · enlaces_de_turnos: UN link por persona. Mientras no vence, sirve el
--     mismo aunque se agreguen días; vencido, el próximo nace con otro código.
--   · respuestas_de_turnos: lo que respondió por cada jornada, con la foto de
--     lo que vio (día, horario, monto, evento). Si la jornada cambia después,
--     la foto deja de calzar y hay que volver a confirmar.
--
-- El código se guarda tal cual (no su huella): hay que poder volver a mandar
-- EL MISMO link al recordar. La tabla es solo del motor y el link vence.
--
-- Sin relleno. Se corre a mano en Supabase, ANTES del motor. Idempotente.
-- NUNCA «ALL TABLES IN SCHEMA».

create table if not exists public.enlaces_de_turnos (
  id bigint generated always as identity primary key,
  company_id bigint not null references public.companies(id) on delete cascade,
  person_id bigint not null references public.people(id) on delete cascade,
  codigo text not null unique check (codigo ~ '^[a-z2-9]{10}$'),
  desde date not null,
  hasta date not null check (hasta >= desde),
  -- El id de la SESIÓN (`user.id`), sin llave, como en la 222.
  creado_por uuid,
  creado_en timestamptz not null default now(),
  enviado_en timestamptz,
  abierto_en timestamptz,
  unique (company_id, person_id)
);

create table if not exists public.respuestas_de_turnos (
  id bigint generated always as identity primary key,
  company_id bigint not null references public.companies(id) on delete cascade,
  event_staff_id bigint not null references public.event_staff(id) on delete cascade,
  person_id bigint not null references public.people(id) on delete cascade,
  respuesta text not null check (respuesta in ('si', 'no')),
  firma text not null,
  foto jsonb not null,
  respondido_en timestamptz not null default now(),
  unique (event_staff_id, person_id)
);

create index if not exists respuestas_de_turnos_persona_idx
  on public.respuestas_de_turnos (company_id, person_id);

comment on table public.enlaces_de_turnos is
  'El link personal para confirmar turnos (doc 10 §27): uno por persona; sirve hasta el día «hasta», incluido.';
comment on table public.respuestas_de_turnos is
  'Lo que la persona respondió por cada jornada desde su link, con la foto de lo que vio (doc 10 §27).';

-- Solo el motor (sin el GRANT a service_role, el motor da 500).
alter table public.enlaces_de_turnos enable row level security;
alter table public.respuestas_de_turnos enable row level security;
revoke all on public.enlaces_de_turnos from anon, authenticated;
revoke all on public.respuestas_de_turnos from anon, authenticated;
grant select, insert, update on public.enlaces_de_turnos to service_role;
grant select, insert, update, delete on public.respuestas_de_turnos to service_role;
revoke delete, truncate on public.enlaces_de_turnos from service_role;
revoke truncate on public.respuestas_de_turnos from service_role;

notify pgrst, 'reload schema';
