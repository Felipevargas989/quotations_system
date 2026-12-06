-- Reversa de la 236: el Plan del día deja de estar en vivo (la pantalla
-- sigue funcionando: guarda igual por el motor, solo sin avisos al otro).
drop policy if exists plan_del_dia_en_vivo_hablar on realtime.messages;
drop policy if exists plan_del_dia_en_vivo_escuchar on realtime.messages;
drop function if exists public.empresa_de_la_sesion();
