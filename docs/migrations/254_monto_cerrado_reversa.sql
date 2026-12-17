-- Reversa de la 254. OJO: antes, publicar el motor y la vitrina sin monto
-- cerrado. Los totales guardados quedan como estaban, pero una cotización con
-- monto cerrado ya no calza con sus servicios: hay que volver a guardarla.
alter table public.quotations
  drop constraint if exists quotations_monto_cerrado_positivo;
alter table public.quotations drop column if exists monto_cerrado;
notify pgrst, 'reload schema';
