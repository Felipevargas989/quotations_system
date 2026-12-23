-- Reversa de la 260. OJO: borra los motivos de cierre y a qué cliente
-- corresponde cada chat.
drop table if exists public.cierres_de_conversacion;
drop index if exists public.idx_conversaciones_cliente;
alter table public.conversaciones
  drop column if exists client_id,
  drop column if exists escribe_id,
  drop column if exists escribe_nombre,
  drop column if exists escribe_en;
