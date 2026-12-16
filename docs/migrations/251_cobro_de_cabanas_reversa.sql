-- Reversa de la 251. Los pagos registrados en Eventia se pierden de la caja:
-- antes, respaldar `pagos_de_aloha` donde origen = 'eventia'.
drop table if exists public.conexion_con_aloha;
drop table if exists public.cobro_por_canal;
alter table public.reservas_de_aloha
  drop column if exists canal,
  drop column if exists canal_fuente,
  drop column if exists pagado_antes,
  drop column if exists cobro_cerrado_en,
  drop column if exists cobro_cerrado_por;
delete from public.pagos_de_aloha where origen = 'eventia';
alter table public.pagos_de_aloha drop constraint if exists pagos_de_aloha_medio_check;
alter table public.pagos_de_aloha add constraint pagos_de_aloha_medio_check
  check (medio is null or medio in ('efectivo', 'tarjeta'));
alter table public.pagos_de_aloha
  drop column if exists origen,
  drop column if exists registrado_por,
  drop column if exists registrado_por_nombre,
  drop column if exists revertido_por_nombre;
notify pgrst, 'reload schema';
