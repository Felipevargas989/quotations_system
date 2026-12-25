-- Reversa de la 274. Va después de volver atrás el motor.
alter table public.canales_de_conversacion
  drop column if exists escribe_primero;

notify pgrst, 'reload schema';
