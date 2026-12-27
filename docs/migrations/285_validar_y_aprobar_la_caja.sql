-- 285 · VALIDAR Y APROBAR LA CAJA (doc 19 §9.89)
--
-- Felipe, 27-12-2026: recepción cierra; administración valida, puede ajustar
-- y *"se tiene que ver reflejado"* para saber que la caja quedó cuadrada.
-- Caso medido (26-12): el medio de una cabaña se corrigió en su boleta, pero
-- la caja cuenta el pago; y una transferencia que no se informó no tenía
-- dónde anotarse.
--
-- En `turnos_de_caja`:
-- - `validaciones`: cada corrección de lo informado en débito, crédito o
--   transferencia: medio, monto (nulo: vuelve a lo informado), motivo, quién
--   y cuándo. Manda la última de cada medio. Lo informado (`declarado_*`) no
--   se toca nunca. El efectivo contado no se valida: se explica con
--   movimientos.
-- - `resultado_revision`: aprobada, con_diferencia u observada. Nulo: sin
--   decidir, o revisada antes de esta migración.
-- - `revisiones`: cada decisión, con su nota, quién y cuándo.
--
-- - `ventas_divididas` (§9.90): las ventas pagadas con dos medios, con lo que
--   decían antes, quién y cuándo. Manda la última de cada venta.
--
-- En `pagos_de_aloha`:
-- - `partes`: el pago de una cabaña dividido en varios medios. Nulo: entero
--   con `medio`. Suman siempre el monto del pago.
-- - `cambios`: cada corrección, con lo que decía antes, quién y cuándo.
--
-- Se corre en el laboratorio y en producción ANTES del motor que la lee. El
-- motor de antes sigue andando. Idempotente. No cambia ningún dato.

alter table public.turnos_de_caja
  add column if not exists validaciones jsonb not null default '[]'::jsonb,
  add column if not exists resultado_revision text,
  add column if not exists revisiones jsonb not null default '[]'::jsonb,
  add column if not exists ventas_divididas jsonb not null default '[]'::jsonb;

alter table public.turnos_de_caja
  drop constraint if exists turnos_de_caja_resultado_check;
alter table public.turnos_de_caja
  add constraint turnos_de_caja_resultado_check check (
    resultado_revision is null
    or resultado_revision in ('aprobada', 'con_diferencia', 'observada')
  );

alter table public.pagos_de_aloha
  add column if not exists partes jsonb,
  add column if not exists cambios jsonb not null default '[]'::jsonb;

comment on column public.turnos_de_caja.validaciones is
  'Lo que quien revisa validó sobre lo informado, por medio; manda la última (doc 19 §9.89).';
comment on column public.turnos_de_caja.revisiones is
  'Cada decisión de la revisión, con quién y cuándo (doc 19 §9.89).';
comment on column public.turnos_de_caja.ventas_divididas is
  'Las ventas del turno pagadas con dos medios; manda la última de cada una (doc 19 §9.90).';
comment on column public.pagos_de_aloha.partes is
  'El pago dividido en varios medios; nulo, entero con `medio` (doc 19 §9.89).';

notify pgrst, 'reload schema';
