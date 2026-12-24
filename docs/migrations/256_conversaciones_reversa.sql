-- Reversa de la 256. OJO: se pierden los chats guardados en Eventia (en
-- Messenger e Instagram siguen).
drop function if exists public.recibir_mensaje_de_conversacion(
  bigint, text, text, text, text, text, jsonb, text, timestamptz);
drop table if exists public.mensajes_de_conversacion;
drop table if exists public.conversaciones;
drop table if exists public.canales_de_conversacion;
update public.companies
   set modulos_propios = array_remove(modulos_propios, 'conversaciones')
 where id = 1;
