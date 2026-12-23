-- Reversa de la 261. OJO: borra el registro de lo que BelIA sugirió.
drop function if exists public.gasto_de_ia(bigint, text, timestamptz);
drop table if exists public.sugerencias_de_conversacion;
