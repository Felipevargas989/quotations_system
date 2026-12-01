-- 226: índice para encontrar la oportunidad de una cotización.
-- Medición de salud del 01-12-2026 (Felipe: «sí, etapa 1»).
-- Cada vez que se abre una cotización, el motor pregunta si nació de una
-- oportunidad (QuotationsRepository, .from('oportunidades') por company_id
-- y quotation_id). Sin índice esa pregunta barría la tabla entera: 72.194
-- veces desde julio, 23.713 filas cada vez, 6 ms por vuelta. Solo 4 filas
-- tienen cotización, así que el índice es parcial y pesa casi nada.
-- Solo agrega: no cambia datos ni columnas. Sin backfill.

create index if not exists idx_oportunidades_cotizacion
  on public.oportunidades (company_id, quotation_id)
  where quotation_id is not null;
