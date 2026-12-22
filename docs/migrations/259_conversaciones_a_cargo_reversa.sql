-- Reversa de la 259. OJO: borra las notas internas y quién estaba a cargo.
drop table if exists public.notas_de_conversacion;
drop index if exists public.idx_conversaciones_a_cargo;
alter table public.conversaciones
  drop column if exists asignada_a,
  drop column if exists asignada_nombre;
