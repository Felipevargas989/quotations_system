-- 253 · QUÉ SE COBRÓ EN EL PAGO DE UNA CABAÑA (doc 26 §7.3, 17-12-2026)
--
-- Felipe, 17-12-2026: *"¿cómo podemos identificar a qué corresponden esos 30?
-- ¿si son un vino, un tour o una tinaja?"*. La API de Aloha no trae los
-- cargos: lo dice recepción al registrar el pago, con el tarifario.
--
-- `conceptos`: lista de {nombre, cantidad, precio, tarifario_id, aparte} con
-- IVA (`aparte`: comprado en recepción, no está en Aloha),
-- copiada al registrar (cambiar el tarifario no cambia lo cobrado). Lo que no
-- suman, hasta el monto, es alojamiento. Nulo: todo alojamiento.
--
-- Se corre ANTES del motor que la usa. Idempotente. Sin datos que rellenar.

alter table public.pagos_de_aloha
  add column if not exists conceptos jsonb;
comment on column public.pagos_de_aloha.conceptos is
  'Los extras cobrados: [{nombre, cantidad, precio, tarifario_id}]. El resto del monto es alojamiento (doc 26 §7.3).';

notify pgrst, 'reload schema';
