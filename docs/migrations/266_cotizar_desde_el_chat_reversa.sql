-- Reversa de la 266. Va después de volver al motor anterior. Las cotizaciones
-- creadas desde un chat quedan en Eventia.
drop table if exists public.cotizaciones_de_conversacion;
alter table public.canales_de_conversacion drop column if exists cotiza_sola;
