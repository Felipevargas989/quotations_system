-- Reversa de la 282. OJO: antes, publicar el motor y la vitrina sin el
-- interruptor. Se pierde qué eventos estaban marcados.
alter table public.quotations drop column if exists exclusividad;
notify pgrst, 'reload schema';
