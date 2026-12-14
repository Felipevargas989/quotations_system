-- Reversa de la 249: las reservas en dólares vuelven a leerse como pesos.
alter table public.reservas_de_aloha
  drop column if exists pagado_en_moneda,
  drop column if exists moneda;
