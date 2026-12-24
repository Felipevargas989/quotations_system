-- Reversa de la 268. Va después de volver al motor anterior.
alter table public.sugerencias_de_conversacion drop column if exists respuesta_id;
alter table public.respuestas_guardadas
  drop column if exists cuando,
  drop column if exists belia,
  drop column if exists pdf;
notify pgrst, 'reload schema';
