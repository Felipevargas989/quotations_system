-- 264 · CONVERSACIONES: EL CANAL DE WHATSAPP (doc 28 §27, 23-12-2026)
-- Deja conectar un número de WhatsApp de la API oficial. `id_externo` es el
-- identificador del número en Meta. Idempotente. Primero en el laboratorio.
alter table public.canales_de_conversacion
  drop constraint if exists canales_de_conversacion_tipo_check;
alter table public.canales_de_conversacion
  add constraint canales_de_conversacion_tipo_check
  check (tipo in ('messenger', 'instagram', 'whatsapp', 'prueba'));
