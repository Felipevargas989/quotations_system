-- ============================================================
-- 274 · DESDE QUÉ NÚMEROS SE ESCRIBE PRIMERO (doc 28 §63)
-- ============================================================
-- Felipe, 25-12-2026: la tarjeta va solo en el 8585; el 5424 sale de «Nuevo
-- chat» y sigue recibiendo y contestando. Sin tarjeta en Meta, una plantilla
-- no sale. El interruptor nace apagado; el 8585 queda prendido.
--
-- Idempotente. Va antes del motor.
-- ============================================================

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'canales_de_conversacion'
      and column_name = 'escribe_primero'
  ) then
    alter table public.canales_de_conversacion
      add column escribe_primero boolean not null default false;
    -- Solo al crearla: repetirla no pisa lo que se elija en la pantalla.
    update public.canales_de_conversacion set escribe_primero = true
    where tipo = 'whatsapp' and id_externo = '586499567891351';
  end if;
end $$;

notify pgrst, 'reload schema';
