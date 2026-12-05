-- 233 · Los motivos del descarte, reformulados (decisión 162 del doc 17,
-- 05-12-2026). Felipe: «los motivos de por qué descarto puede ser fecha no
-- disponible, (...) que no me es rentable o no lo veo atractivo».
--
-- Dos motivos nuevos: «no_me_conviene» (no es rentable o no se ve
-- atractiva) y «fecha_ocupada» (ya hay otro evento ese día). Y
-- `motivo_detalle`: la línea opcional que se escribe con «Otro».
-- Lo ya marcado no cambia.

alter table public.oportunidades_decisiones
  drop constraint if exists oportunidades_decisiones_motivo_check;

alter table public.oportunidades_decisiones
  add constraint oportunidades_decisiones_motivo_check
  check (motivo = any (array[
    'muy_chica', 'muy_lejos', 'no_es_lo_mio', 'no_alcanzo', 'otro',
    'no_me_conviene', 'fecha_ocupada'
  ]::text[]));

alter table public.oportunidades_decisiones
  add column if not exists motivo_detalle text
  check (motivo_detalle is null or char_length(motivo_detalle) <= 200);

notify pgrst, 'reload schema';
