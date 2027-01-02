-- Reversa de la 292. Primero se vuelve al motor anterior. No se pierde ningún
-- dato: eran solo lecturas.
drop function if exists public.contabilidad_diario(integer, date, date, text, integer, integer);
drop function if exists public.contabilidad_asiento(integer, uuid);
drop function if exists public.contabilidad_mayor(integer, text, date, date, text, integer, integer);
drop function if exists public.contabilidad_calza(text, integer, text, text, text);
notify pgrst, 'reload schema';
