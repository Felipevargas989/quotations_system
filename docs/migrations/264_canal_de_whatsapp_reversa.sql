-- Reversa de la 264. Si ya hay un canal de WhatsApp, falla a propósito:
-- borrarlo se lleva sus chats, y eso se decide aparte.
alter table public.canales_de_conversacion
  drop constraint if exists canales_de_conversacion_tipo_check;
alter table public.canales_de_conversacion
  add constraint canales_de_conversacion_tipo_check
  check (tipo in ('messenger', 'instagram', 'prueba'));
