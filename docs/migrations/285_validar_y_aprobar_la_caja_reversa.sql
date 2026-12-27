-- Reversa de la 285. OJO: se pierden las validaciones, las decisiones y los
-- pagos y las ventas divididas vuelven a contar enteros con su medio principal. Primero se
-- vuelve al motor anterior.
alter table public.turnos_de_caja
  drop constraint if exists turnos_de_caja_resultado_check,
  drop column if exists validaciones,
  drop column if exists resultado_revision,
  drop column if exists revisiones,
  drop column if exists ventas_divididas;
alter table public.pagos_de_aloha
  drop column if exists partes,
  drop column if exists cambios;
notify pgrst, 'reload schema';
