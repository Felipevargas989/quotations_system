-- 252 · LA HOJA DE CONDICIONES DE LA RESERVA (Felipe, 16-12-2026)
--
-- "Cada vez que envíe una cotización venga con esta hoja de disclaimer
-- detrás (…) quedan muchas cosas abiertas, muchas cosas como no dichas."
-- El texto es de cada empresa y se edita en Configuración de empresa.
-- NULL o sin puntos = la hoja no sale (así quedan las demás empresas).
--
-- CORRER ANTES de publicar el motor: el perfil del usuario lee la columna.
alter table public.companies
  add column if not exists condiciones_reserva jsonb;

comment on column public.companies.condiciones_reserva is
  'Hoja «Condiciones de la reserva» al final de la cotización: {puntos:[{titulo,texto}], cierre:{titulo,texto}}. NULL = no sale. Migración 252.';

-- Lo que ya estaba aceptado cuando la empresa escribió sus condiciones: el
-- cliente aceptó sin ellas, así que su documento no cambia.
alter table public.quotations
  add column if not exists sin_condiciones boolean not null default false;

comment on column public.quotations.sin_condiciones is
  'true = aceptada antes de que la empresa tuviera condiciones de la reserva: su hoja sale sin ellas. Migración 252.';
