-- ============================================================
-- 267 · BELIA RETOMA SOLA EL CHAT QUE PASÓ (doc 28 §33, 23-12-2026)
-- ============================================================
-- Felipe: «sigue sin responder sola». BelIA pasaba un chat porque le faltaba
-- un dato y quedaba callada para siempre, aunque nadie lo tomara.
--
-- 1. `vuelve_a`: el estado que tenía el chat cuando ella lo pasó. Null si lo
--    tiene que ver una persona.
-- 2. `puede_seguir`: al pasar, si puede contestar lo que siga.
--
-- Los chats de hoy quedan como están. Idempotente. Va antes del motor.
-- ============================================================

alter table public.conversaciones
  add column if not exists vuelve_a text
    check (vuelve_a in ('nueva', 'belia'));

alter table public.sugerencias_de_conversacion
  add column if not exists puede_seguir boolean not null default false;
