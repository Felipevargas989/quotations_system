-- Reversa de la 280. Va después de volver atrás el motor. Los avisos siguen
-- saliendo al primer teléfono.
drop table if exists public.telefonos_de_avisos;
notify pgrst, 'reload schema';
