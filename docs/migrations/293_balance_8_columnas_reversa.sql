-- Reversa de la 293. Primero se vuelve al motor anterior. Era solo lectura.
drop function if exists public.contabilidad_balance8(integer, date, date, boolean);
notify pgrst, 'reload schema';
