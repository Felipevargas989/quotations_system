-- 245 · EL VOUCHER CON PROPINA (doc 20 §27.2, Felipe 11-12-2026).
-- Aplicada en las dos bases; en producción el 14-12-2026 (PR #513).
--
-- lecturas_de_comprobantes (migración 240) guarda además lo que BelIA leyó
-- de un voucher de tarjeta: la propina, el total cobrado y si fue débito o
-- crédito. `monto` sigue siendo lo que la varita compara con lo cargado: en
-- un voucher, el CONSUMO sin la propina. La propina no es un pago, ni
-- sobrante, ni reembolso: esta caché es lo único que la recuerda.
--
-- Una lectura de «Tarjeta» con `propina` vacía es de antes de esta
-- migración (su monto pudo ser el total con propina): la varita la vuelve
-- a leer. Las demás lecturas no cambian. Sin relleno.
--
-- ORDEN: va ANTES del motor nuevo (el motor lee y escribe estas columnas).
-- El motor viejo no las nombra.

alter table public.lecturas_de_comprobantes
  add column if not exists propina integer,
  add column if not exists total integer,
  add column if not exists tarjeta text;

notify pgrst, 'reload schema';
