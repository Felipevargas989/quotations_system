-- Reversa de la 287. Primero se vuelve al motor anterior. OJO: se pierden las
-- reglas de la empresa; la proyección que quedó guardada no se toca.
drop function if exists public.contabilidad_mes_de_pago(integer, text, text);
drop function if exists public.contabilidad_guardar_forecast(integer, jsonb, jsonb);
drop function if exists public.contabilidad_para_el_forecast(integer);
drop table if exists public.contabilidad_forecast;
notify pgrst, 'reload schema';
