-- 242 · reversa. No se pierde ningún dato: solo el índice y las dos
-- preguntas. Primero bajar el motor que las usa.
drop function if exists public.mercado_ganadas_resumen(text[], date);
drop function if exists public.mercado_ganadas_de(text[], integer);
drop index if exists public.idx_mercado_compras_ganadores_del_rubro;
notify pgrst, 'reload schema';
