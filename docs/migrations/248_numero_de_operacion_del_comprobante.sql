-- 248 · EL NÚMERO DE OPERACIÓN DEL COMPROBANTE (doc 14 §Ordenar pagos, caso
-- 486, Felipe 14-12-2026). Aplicada en las dos
-- bases; en producción el 14-12-2026 (PR #514).
--
-- La varita tomaba por repetidos dos pagos del mismo monto y el mismo día.
-- lecturas_de_comprobantes guarda además el número de operación (en un
-- voucher, el código de aprobación) y la hora, que los distinguen.
--
-- `operacion` nula = leída antes de esta migración: la varita vuelve a leer
-- solo los que calzan en monto y día con otro. Vacía = no se lee en el
-- comprobante. Sin relleno.
--
-- ORDEN: va ANTES del motor nuevo. El motor viejo no nombra las columnas.

alter table public.lecturas_de_comprobantes
  add column if not exists operacion text,
  add column if not exists hora text;

notify pgrst, 'reload schema';
