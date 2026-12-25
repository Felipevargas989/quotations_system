-- ============================================================
-- 273 · UN AVISO PARA CADA GRUPO (doc 28 §56)
-- ============================================================
-- Felipe, 24-12-2026: los desayunos y almuerzos van en un mensaje aparte, a
-- las 18:00, para reenviarlo al restaurante; y las contingencias (visitas,
-- devoluciones, clientes molestos) en otro, para recepción.
--
-- Idempotente. Va antes del motor.
-- ============================================================

alter table public.avisos_al_equipo
  add column if not exists restaurante boolean not null default true,
  add column if not exists contingencias boolean not null default true,
  add column if not exists hora_restaurante smallint not null default 18
    check (hora_restaurante between 15 and 21);

notify pgrst, 'reload schema';
