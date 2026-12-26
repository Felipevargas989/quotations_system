-- Reversa de la 283. Va después de volver atrás el motor.
alter table public.canales_de_conversacion drop column if exists pasa_a;

notify pgrst, 'reload schema';
