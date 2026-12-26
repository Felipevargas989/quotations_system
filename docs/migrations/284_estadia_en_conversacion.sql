-- ============================================================
-- 284 · LA ESTADÍA EN QUE QUEDÓ LA CONVERSACIÓN (doc 28 §85)
-- ============================================================
-- El recordatorio del día siguiente nombra la cabaña y sus fechas solo si
-- siguen libres. Para mirarlo en Aloha hay que saber cuáles eran.
--
-- `sugerencias_de_conversacion.estadia`: {llegada, salida, personas}, o vacío.
--
-- Idempotente. Va antes del motor.
-- ============================================================
alter table public.sugerencias_de_conversacion
  add column if not exists estadia jsonb;

notify pgrst, 'reload schema';
