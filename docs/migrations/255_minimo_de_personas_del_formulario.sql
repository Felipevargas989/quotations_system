-- 255 · EL MÍNIMO DE PERSONAS DEL FORMULARIO PÚBLICO (Felipe, 19-12-2026)
--
-- «No entran cotizaciones de 3 personas (...) el piso es 10, de repente
-- entran eventos de 13 personas, pero menos de 10, nada.» Bajo el mínimo,
-- el formulario público no envía nada: muestra un aviso con dos botones,
-- reservar cabaña y ver la carta. Lo pone cada empresa en Mi empresa.
-- NULL = sin mínimo (como siempre). Los enlaces vacíos = ese botón no sale.
--
-- CORRER ANTES de publicar el motor: la puerta pública y el perfil leen
-- estas columnas.
alter table public.companies
  add column if not exists minimo_personas_formulario integer,
  add column if not exists enlace_reservas text,
  add column if not exists enlace_carta text;

alter table public.companies
  drop constraint if exists companies_minimo_personas_formulario_positivo;
alter table public.companies
  add constraint companies_minimo_personas_formulario_positivo
  check (minimo_personas_formulario is null or minimo_personas_formulario > 1);

comment on column public.companies.minimo_personas_formulario is
  'Bajo este total de personas (adultos + niños) el formulario público no envía: muestra el aviso de grupos chicos. NULL = sin mínimo. Migración 255.';
comment on column public.companies.enlace_reservas is
  'Botón «Reservar cabaña» del aviso de grupos chicos del formulario público. NULL = no sale. Migración 255.';
comment on column public.companies.enlace_carta is
  'Botón «Ver la carta» del aviso de grupos chicos del formulario público. NULL = no sale. Migración 255.';

notify pgrst, 'reload schema';
