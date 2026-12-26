-- Reversa de la 279. OJO: borra el registro de los late check-out; los cargos y
-- links de Aloha no se tocan. Va después de volver atrás el motor.
drop table if exists public.late_checkouts_de_conversacion;
notify pgrst, 'reload schema';
