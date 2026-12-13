-- 247 · deshacer: saca la cuenta de intentos de «Mis pagos» (doc 10 §27.1).
-- Antes hay que volver el motor atrás: el nuevo no muestra pagos sin ella.
drop function if exists public.gastar_intento_de_clave(bigint);
alter table public.enlaces_de_turnos
  drop column if exists clave_fallos,
  drop column if exists clave_bloqueada_hasta;
notify pgrst, 'reload schema';
