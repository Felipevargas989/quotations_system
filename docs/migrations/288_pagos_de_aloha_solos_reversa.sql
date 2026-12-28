-- Vuelve atrás la 288. Con el motor de antes ya arriba.
drop index if exists public.pagos_de_aloha_por_decidir;
alter table public.pagos_de_aloha
  drop constraint if exists pagos_de_aloha_entrada_check,
  drop constraint if exists pagos_de_aloha_anulacion_check,
  drop column if exists pagado_el,
  drop column if exists entrada,
  drop column if exists motivo,
  drop column if exists anulacion;
notify pgrst, 'reload schema';
