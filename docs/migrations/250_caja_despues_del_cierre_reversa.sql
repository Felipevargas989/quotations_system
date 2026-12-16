-- Reversa de la 250. OJO: los ingresos con tarjeta o transferencia quedarían
-- contados como efectivo y lo quitado volvería a contar: por eso se borran
-- antes. Primero se vuelve al motor anterior.
delete from public.retiros_de_caja
  where medio <> 'efectivo' or anulado_en is not null;
revoke update on public.retiros_de_caja from service_role;
drop index if exists public.retiros_de_caja_un_pago_una_vez;
alter table public.retiros_de_caja
  drop constraint if exists retiros_de_caja_medio_check,
  drop column if exists medio,
  drop column if exists despues_del_cierre,
  drop column if exists pago_grupo,
  drop column if exists cambios,
  drop column if exists anulado_en,
  drop column if exists anulado_por,
  drop column if exists anulado_por_nombre;
