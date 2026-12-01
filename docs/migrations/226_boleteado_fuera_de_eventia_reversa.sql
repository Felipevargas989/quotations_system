-- Reversa de la 226: las marcadas vuelven a aparecer en «Cabañas».
alter table public.reservas_de_aloha
  drop column if exists boleteado_fuera_en,
  drop column if exists boleteado_fuera_por,
  drop column if exists boleteado_fuera;
