-- Reversa de la 235: la caja vuelve a contar solo lo de Eventia.
drop table if exists public.pagos_de_aloha;
notify pgrst, 'reload schema';
