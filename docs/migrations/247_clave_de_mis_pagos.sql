-- 247 · LA CLAVE DE «MIS PAGOS» (doc 10 §27.1, 13-12-2026)
--
-- El link del trabajador (246) suma «Mis pagos», que se abre con los 4
-- últimos números del RUT, antes del guion. Cuatro números son pocos: los
-- intentos se cuentan POR LINK y en la base, no solo por IP ni en memoria.
--
--   · clave_fallos: intentos gastados desde el último acierto.
--   · clave_bloqueada_hasta: con 5 gastados, una hora sin poder probar.
--   · gastar_intento_de_clave: gasta UN intento y dice si quedaba. Va ANTES de
--     mirar la clave y en un solo UPDATE: muchos intentos a la vez no pasan
--     por el lado. El acierto deja la cuenta en cero (lo hace el motor).
--
-- La clave NO se guarda: se compara con el RUT de la ficha.
--
-- Sin relleno. Se corre a mano en Supabase, ANTES del motor y DESPUÉS de la
-- 246. Idempotente.

alter table public.enlaces_de_turnos
  add column if not exists clave_fallos integer not null default 0,
  add column if not exists clave_bloqueada_hasta timestamptz;

create or replace function public.gastar_intento_de_clave(p_enlace bigint)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  with gastado as (
    update public.enlaces_de_turnos e
       set clave_fallos = case
             when e.clave_bloqueada_hasta is null then e.clave_fallos + 1
             else 1 -- la hora ya pasó: cuenta nueva
           end,
           clave_bloqueada_hasta = case
             when e.clave_bloqueada_hasta is null and e.clave_fallos + 1 >= 5
               then now() + interval '1 hour'
           end
     where e.id = p_enlace
       and (e.clave_bloqueada_hasta is null or e.clave_bloqueada_hasta <= now())
    returning 1
  )
  select exists (select 1 from gastado);
$$;

comment on column public.enlaces_de_turnos.clave_fallos is
  'Intentos de la clave de «Mis pagos» gastados desde el último acierto (doc 10 §27.1).';
comment on function public.gastar_intento_de_clave(bigint) is
  'Gasta un intento de la clave de «Mis pagos» y dice si quedaba: 5 y se bloquea una hora (doc 10 §27.1).';

-- Solo el motor.
revoke all on function public.gastar_intento_de_clave(bigint) from public, anon, authenticated;
grant execute on function public.gastar_intento_de_clave(bigint) to service_role;

notify pgrst, 'reload schema';
