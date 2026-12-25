-- ============================================================
-- 275 · ENTREGADO Y LEÍDO (doc 28 §68)
-- ============================================================
-- Felipe, 25-12-2026: ver si el cliente ya leyó el mensaje, como en
-- WhatsApp. Dos fechas en cada mensaje que sale. Los anteriores quedan
-- vacíos: Meta avisa una sola vez, en el momento.
--
-- Idempotente. Va antes del motor.
-- ============================================================

alter table public.mensajes_de_conversacion
  add column if not exists entregado_en timestamptz,
  add column if not exists leido_en timestamptz;

notify pgrst, 'reload schema';
