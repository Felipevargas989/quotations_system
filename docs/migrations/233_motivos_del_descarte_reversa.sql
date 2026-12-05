-- Reversa de la 233. Ojo: falla si ya hay descartes con los motivos nuevos.
alter table public.oportunidades_decisiones drop column if exists motivo_detalle;
alter table public.oportunidades_decisiones
  drop constraint if exists oportunidades_decisiones_motivo_check;
alter table public.oportunidades_decisiones
  add constraint oportunidades_decisiones_motivo_check
  check (motivo = any (array['muy_chica','muy_lejos','no_es_lo_mio','no_alcanzo','otro']::text[]));
notify pgrst, 'reload schema';
