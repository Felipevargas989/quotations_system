-- Reversa de la 291. Primero se vuelve al motor anterior. Lo ya cruzado queda.
drop function if exists public.banco_cruzar_solos(integer, jsonb);
drop function if exists public.banco_lo_propio(integer);
notify pgrst, 'reload schema';
