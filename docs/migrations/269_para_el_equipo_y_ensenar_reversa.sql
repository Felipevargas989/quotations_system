-- Reversa de la 269. Va después de volver al motor anterior. Lo enseñado
-- para los clientes queda olvidado, no borrado: el motor de antes no lo lee.
update public.cerebro_lecciones
   set estado = 'olvidada', tarea = 'conversar', decidida_at = now()
 where tarea = 'atender';
alter table public.cerebro_lecciones
  drop constraint if exists cerebro_lecciones_tarea_check;
alter table public.cerebro_lecciones
  add constraint cerebro_lecciones_tarea_check
  check (tarea in ('todas', 'armar', 'escribir', 'conversar'));
alter table public.sugerencias_de_conversacion drop column if exists no_supo_visto_en;
alter table public.conversaciones drop column if exists espera_equipo_en;
notify pgrst, 'reload schema';
