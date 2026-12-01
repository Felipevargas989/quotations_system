-- Reversa de la 228: quita la tabla `uso_de_ia` (se pierde lo anotado; el
-- motor sigue funcionando: si no puede anotar, avisa en su registro y nada
-- más).
drop table if exists public.uso_de_ia;
