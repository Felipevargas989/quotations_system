-- Reversa de la 243: el motor sigue sin candado (lo avisa en su registro).
drop table if exists public.candados_de_pagos;
notify pgrst, 'reload schema';
