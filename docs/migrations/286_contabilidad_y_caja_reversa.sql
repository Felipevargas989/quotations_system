-- Reversa de la 286. OJO: se pierden los libros cargados en Eventia (mientras
-- el origen sea Clay, se vuelven a cargar desde ahí). Primero se vuelve al
-- motor anterior.
update public.companies
   set modulos_propios = array_remove(modulos_propios, 'contabilidad')
 where id = 1;

drop function if exists public.contabilidad_cargar(integer, text, jsonb);
drop function if exists public.contabilidad_detalle(integer, text, text);
drop function if exists public.contabilidad_panel(integer);
drop function if exists public.contabilidad_caja_detalle(integer);
drop table if exists public.contabilidad_cargas;
drop table if exists public.contabilidad_proyeccion;
drop table if exists public.contabilidad_movimientos_banco;
drop table if exists public.contabilidad_lineas;
drop table if exists public.contabilidad_asientos;
drop table if exists public.contabilidad_cuentas;
notify pgrst, 'reload schema';
