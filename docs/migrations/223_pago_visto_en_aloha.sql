-- 223 · LA BOLETA DE UNA CABAÑA APARECE AL PAGAR (doc 26 §5, 30-11-2026)
--
-- Felipe aprobó (30-11, «sí, al lab») que lo pagado en Aloha aparezca en
-- «Cabañas» apenas se registra el pago, aunque falten días para la
-- llegada (reemplaza A4, que esperaba el check-in). En los servicios el
-- IVA se devenga al percibir el pago (DL 825, art. 9 letra b).
--
-- `pago_visto_en`: cuándo vio Eventia por última vez que subió lo pagado
-- de la reserva. Con eso la fila va en ámbar al día siguiente del pago sin
-- boletear (A5). Se llena al guardar la reserva desde la API de Aloha.
-- Las reservas ya guardadas con algo pagado parten con su `leida_en`.

alter table public.reservas_de_aloha
  add column if not exists pago_visto_en timestamptz;

update public.reservas_de_aloha
   set pago_visto_en = leida_en
 where pago_visto_en is null and pagado > 0;

comment on column public.reservas_de_aloha.pago_visto_en is
  'Cuándo vio Eventia que subió lo pagado en Aloha (doc 26 §5): ámbar al día siguiente sin boletear.';
