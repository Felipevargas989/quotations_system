-- 282 · LA EXCLUSIVIDAD DEL EVENTO (Felipe, 26-12-2026)
--
-- El 26-12 el recinto era solo de Santo Tomás (481) y Bela invitó a tres
-- clientes a venir por el día: la exclusividad se había prometido por correo,
-- incluida sin costo, y no estaba en ninguna parte de la cotización. Con el
-- interruptor de la ficha se anota sin tocar los servicios ni el total.
--
-- CORRER ANTES de publicar el motor: lee la columna en cada respuesta de Bela.
alter table public.quotations
  add column if not exists exclusividad boolean not null default false;

comment on column public.quotations.exclusividad is
  'El recinto es solo de este evento: en sus días no se recibe público. No cambia el total. También cuenta como exclusiva la que trae el servicio «Exclusividad». Migración 282.';

notify pgrst, 'reload schema';
