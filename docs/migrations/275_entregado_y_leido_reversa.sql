-- Reversa de la 275. Va después de volver atrás el motor.
alter table public.mensajes_de_conversacion
  drop column if exists entregado_en,
  drop column if exists leido_en;

notify pgrst, 'reload schema';
