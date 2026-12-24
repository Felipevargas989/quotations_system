-- Reversa de la 267. Va después de volver al motor anterior.
alter table public.sugerencias_de_conversacion drop column if exists puede_seguir;
alter table public.conversaciones drop column if exists vuelve_a;
