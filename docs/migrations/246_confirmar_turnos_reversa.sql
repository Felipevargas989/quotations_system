-- 246 · deshacer: borra los links y las respuestas (doc 10 §27). Las
-- jornadas confirmadas desde el link quedan confirmadas.
drop table if exists public.respuestas_de_turnos;
drop table if exists public.enlaces_de_turnos;
notify pgrst, 'reload schema';
