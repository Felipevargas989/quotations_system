-- 232 · deshacer: borra las lecciones del semáforo (doc 17, decisión 161).
drop table if exists public.oportunidades_lecciones;
drop table if exists public.oportunidades_lecciones_corridas;
notify pgrst, 'reload schema';
