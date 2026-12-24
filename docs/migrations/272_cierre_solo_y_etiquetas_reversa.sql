-- Reversa de la 272. Va después de volver al motor anterior. Lo que ya se
-- cerró queda cerrado: se reabre cuando el cliente escriba.
drop view if exists public.bandeja_de_conversaciones;
alter table public.sugerencias_de_conversacion drop column if exists se_despide;
alter table public.conversaciones
  drop column if exists recordado_en,
  drop column if exists despedida_en;
alter table public.canales_de_conversacion drop column if exists cierra_sola;
notify pgrst, 'reload schema';
