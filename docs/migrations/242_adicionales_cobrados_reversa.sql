-- Reversa de la 242: borra la tabla y lo anotado en ella.
drop table if exists public.adicionales_cobrados;
notify pgrst, 'reload schema';
