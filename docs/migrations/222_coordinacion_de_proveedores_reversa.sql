-- 222 · deshacer: borra la marca «coordinado» del Dashboard operativo.
drop table if exists public.coordinacion_de_proveedores;
notify pgrst, 'reload schema';
