-- Reversa de la 271. Va después de volver al motor anterior.
drop table if exists public.avisos_enviados;
drop table if exists public.avisos_al_equipo;
notify pgrst, 'reload schema';
