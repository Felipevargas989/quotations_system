-- ============================================================
-- 268 · RESPUESTAS GUARDADAS CON SU PDF, Y QUE BELIA LAS USE (doc 28 §41)
-- ============================================================
-- Felipe, 24-12-2026: «no es la idea que cada vez que alguien consulte
-- quiera una cotización nueva, sino responder cosas tipo» y «tenéis que
-- adjuntar el PDF».
--
-- 1. `respuestas_guardadas.pdf`: {nombre, ruta} en el depósito privado.
-- 2. `respuestas_guardadas.belia` y `cuando`: si BelIA la puede usar, y en
--    qué caso. Las de hoy quedan apagadas.
-- 3. `sugerencias_de_conversacion.respuesta_id`: la que BelIA eligió; su PDF
--    sale con el mensaje.
--
-- Idempotente. Va antes del motor.
-- ============================================================

alter table public.respuestas_guardadas
  add column if not exists pdf jsonb,
  add column if not exists belia boolean not null default false,
  add column if not exists cuando text;

alter table public.sugerencias_de_conversacion
  add column if not exists respuesta_id bigint
    references public.respuestas_guardadas(id) on delete set null;

create index if not exists sugerencias_de_conversacion_respuesta
  on public.sugerencias_de_conversacion (respuesta_id)
  where respuesta_id is not null;

notify pgrst, 'reload schema';
