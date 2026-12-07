-- Reversa de la 238: vuelve la columna, en false para todas. Las marcadas
-- se devuelven desde el respaldo JSON de 02_RESPALDOS/cambios_de_datos
-- (update ... set requires_invoice = true where id in (...)).
alter table public.quotations
  add column if not exists requires_invoice boolean default false;
