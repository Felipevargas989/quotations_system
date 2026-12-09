-- 239 · EL ORIGEN PUESTO A MANO EN CADA DOCUMENTO (doc 19 §9.73, 09-12-2026)
--
-- Las pestañas de Facturación (Eventos · Cabañas · Recepción · Todo) sacan
-- el origen de lo que ya se guarda: la cotización, la reserva de Aloha o
-- los ítems de la caja. Los traídos de facturacion.cl no tienen nada de eso
-- y quedaban «sin origen». Felipe, 09-12: *"son todos eventos menos la
-- boleta de lavado, menos la boleta de late harvest"*.
--
-- La columna es opcional: vacía, sigue la regla de siempre. Puesta, manda.
-- Sin «restaurante»: Felipe no lo necesitó.
--
-- ORDEN OBLIGADO: esta migración va ANTES del motor nuevo, que pide la
-- columna en la lista de Facturación. Con el motor arriba y sin la
-- columna, la lista se cae. El motor viejo no la nombra: correrla antes
-- no rompe nada.

alter table public.documentos_tributarios
  add column if not exists origen text null;

alter table public.documentos_tributarios
  drop constraint if exists documentos_tributarios_origen_check;
alter table public.documentos_tributarios
  add constraint documentos_tributarios_origen_check
  check (origen is null or origen in ('eventos', 'cabanas', 'recepcion'));

comment on column public.documentos_tributarios.origen is
  'Doc 19 §9.73: el origen puesto a mano (eventos, cabanas, recepcion). Vacío: lo dice la cotización, Aloha o la caja.';
