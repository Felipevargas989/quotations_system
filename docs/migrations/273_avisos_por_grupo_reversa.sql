-- Reversa de la 273. Va después de volver atrás el motor.
alter table public.avisos_al_equipo
  drop column if exists restaurante,
  drop column if exists contingencias,
  drop column if exists hora_restaurante;

notify pgrst, 'reload schema';
