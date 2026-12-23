-- ============================================================
-- 263 · EL PAGO DE LA RESERVA DEL CHAT (22-12-2026)
-- ============================================================
-- Doc 28 §23. La reserva hecha desde un chat lleva su link de pago, queda
-- `confirmada` cuando Aloha registra el pago (o alguien la confirma allá) y
-- `liberada` cuando se cancela: a las 48 horas sin pago, o a mano en Aloha.
--
-- `link_pedido_en` se toma en un solo paso: dos personas a la vez no crean
-- dos links.
--
-- Idempotente. Va después de la 262 y antes del motor.
-- ============================================================

alter table public.reservas_de_conversacion
  add column if not exists link_pago text,
  add column if not exists link_monto numeric,
  add column if not exists link_pedido_en timestamptz,
  add column if not exists pagado numeric;

alter table public.reservas_de_conversacion
  drop constraint if exists reservas_de_conversacion_estado_check;
alter table public.reservas_de_conversacion
  add constraint reservas_de_conversacion_estado_check check (estado in
    ('preparada', 'creando', 'reservada', 'por_revisar', 'descartada',
     'vencida', 'confirmada', 'liberada'));
