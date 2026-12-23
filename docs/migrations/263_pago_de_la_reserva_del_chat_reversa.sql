-- Reversa de la 263. OJO: se pierden los links y lo pagado que anotó Eventia;
-- en Aloha no cambia nada. Las confirmadas vuelven a «reservada», sin plazo
-- para que nadie las libere.
update public.reservas_de_conversacion
  set estado = 'reservada', vence_en = null where estado = 'confirmada';
update public.reservas_de_conversacion
  set estado = 'vencida' where estado = 'liberada';
alter table public.reservas_de_conversacion
  drop constraint if exists reservas_de_conversacion_estado_check;
alter table public.reservas_de_conversacion
  add constraint reservas_de_conversacion_estado_check check (estado in
    ('preparada', 'creando', 'reservada', 'por_revisar', 'descartada', 'vencida'));
alter table public.reservas_de_conversacion
  drop column if exists link_pago,
  drop column if exists link_monto,
  drop column if exists link_pedido_en,
  drop column if exists pagado;
