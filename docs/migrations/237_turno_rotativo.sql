-- 237 · EL TURNO ROTATIVO (06-12-2026, doc 10 §24)
--
-- Felipe, 06-12-2026: «los recepcionistas van a estar 4x4 hasta febrero…
-- como que se va corriendo, no es fijo». Hasta hoy la planta solo tenía
-- días fijos de la semana (`days_off`), y Camila armaba el 4x4 a mano,
-- día por día, con «trabaja» y «descansa». Aprobó la maqueta: «Sí, en el
-- lab».
--
-- `turno_rotativo` (null = días fijos de la semana, como siempre):
--   { "trabaja": 4, "descansa": 4, "desde": "2026-12-09", "hasta": "2027-02-28" }
-- Dentro de desde..hasta (hasta puede ser null = sin fin) el día libre lo
-- decide el ciclo, contado desde «desde» (el primer día trabaja). Fuera
-- de esa ventana rigen sus días fijos (`days_off`). Los días cambiados a
-- mano (`ajuste`) siguen mandando: la proyección los pasa de largo.
-- Idempotente. Primero en el laboratorio.

alter table public.people
  add column if not exists turno_rotativo jsonb;

alter table public.people
  drop constraint if exists people_turno_rotativo_forma;
alter table public.people
  add constraint people_turno_rotativo_forma check (
    turno_rotativo is null or (
      jsonb_typeof(turno_rotativo) = 'object'
      and (turno_rotativo->>'trabaja') ~ '^[0-9]+$'
      and (turno_rotativo->>'descansa') ~ '^[0-9]+$'
      and (turno_rotativo->>'trabaja')::int between 1 and 14
      and (turno_rotativo->>'descansa')::int between 1 and 14
      and (turno_rotativo->>'desde') ~ '^\d{4}-\d{2}-\d{2}$'
      and (
        turno_rotativo->'hasta' is null
        or jsonb_typeof(turno_rotativo->'hasta') = 'null'
        or (
          (turno_rotativo->>'hasta') ~ '^\d{4}-\d{2}-\d{2}$'
          and (turno_rotativo->>'hasta') >= (turno_rotativo->>'desde')
        )
      )
    )
  );

comment on column public.people.turno_rotativo is
  'Turno rotativo (doc 10 §24): {trabaja, descansa, desde, hasta}. Null = días fijos (days_off).';
