-- 231 · deshacer: borra las tareas del Plan del día (doc 10 §21).
drop table if exists public.tareas_de_la_persona;
drop table if exists public.tareas_generales_del_dia;
notify pgrst, 'reload schema';
