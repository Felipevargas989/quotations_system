-- Reversa de la 258. OJO: los canales privados vuelven a verse por cargo.
drop function if exists
  public.canal_privado_cambiar(bigint, bigint, uuid[], uuid, text);
alter table public.canales_de_conversacion drop column if exists solo_para;
