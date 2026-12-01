-- 226 · «YA ESTÁ BOLETEADA» EN CABAÑAS (doc 26 §4.2, Felipe 01-12-2026)
--
-- Las reservas de Aloha pagadas que ya se boletearon fuera de Eventia
-- (las 23 traídas del Aloha antiguo, o las de $1 de un grupo que se cobra
-- en el evento) salen de «Cabañas» sin emitir nada. Se guarda cuánto se
-- dio por boleteado fuera: si después pagan más, aparece solo la
-- diferencia. Lo marcan operaciones y el administrador, nunca recepción.

alter table public.reservas_de_aloha
  add column if not exists boleteado_fuera integer not null default 0,
  add column if not exists boleteado_fuera_por text,
  add column if not exists boleteado_fuera_en timestamptz;

comment on column public.reservas_de_aloha.boleteado_fuera is
  'Pesos dados por boleteados fuera de Eventia («Ya está boleteada», doc 26 §4.2): se suman a lo boleteado.';
