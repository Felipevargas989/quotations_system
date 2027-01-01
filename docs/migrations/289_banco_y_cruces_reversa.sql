-- Reversa de la 289. Primero se vuelve al motor anterior. OJO: se pierden los
-- movimientos y sus cruces; las facturas recibidas no se tocan.
drop function if exists public.banco_cargar(integer, text, jsonb);
drop function if exists public.banco_cruzar(integer, bigint, bigint[], text, text, text);
drop function if exists public.banco_cruzados(integer, text);
drop function if exists public.banco_por_pagar(integer);
drop function if exists public.banco_pendientes(integer);
drop table if exists public.banco_cruces;
drop table if exists public.banco_movimientos;
drop table if exists public.banco_cuentas;
notify pgrst, 'reload schema';
