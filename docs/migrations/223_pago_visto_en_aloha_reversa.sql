-- Reversa de la 223: saca la marca de cuándo se vio el pago.
alter table public.reservas_de_aloha drop column if exists pago_visto_en;
