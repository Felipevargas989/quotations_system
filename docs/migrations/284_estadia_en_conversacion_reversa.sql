-- Reversa de la 284. Va después de volver atrás el motor.
alter table public.sugerencias_de_conversacion drop column if exists estadia;

notify pgrst, 'reload schema';
