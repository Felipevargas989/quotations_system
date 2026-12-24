-- ============================================================
-- 265 · CÓMO ATIENDE BELIA EN CADA CANAL (doc 28 §31, 23-12-2026)
-- ============================================================
-- Felipe: «cada canal debería tener una configuración y poder yo habilitar
-- la respuesta automática».
--
-- 1. El canal guarda qué hace BelIA (`belia`), cuándo contesta sola
--    (`cuando`) y si reserva y cobra sin una persona (`reserva_sola`).
-- 2. Un chat nace `nueva`: nadie lo tomó y lo atiende quien diga su canal.
--    `persona` y `belia` son una decisión sobre ese chat.
-- 3. Lo que el equipo contesta desde afuera (el teléfono) deja el chat en
--    `persona`, para que BelIA no conteste encima.
--
-- Todo parte en «sugiere»: aplicarla no cambia quién contesta. Idempotente.
-- Va antes del motor.
-- ============================================================

alter table public.canales_de_conversacion
  add column if not exists belia text not null default 'sugiere'
    check (belia in ('apagada', 'sugiere', 'sola')),
  add column if not exists cuando text not null default 'siempre'
    check (cuando in ('siempre', 'noche')),
  add column if not exists reserva_sola boolean not null default false;

-- En los ensayos la reserva es simulada y ya se hacía sola (doc 28 §26).
update public.canales_de_conversacion set reserva_sola = true
 where tipo = 'prueba' and not reserva_sola;

alter table public.conversaciones
  drop constraint if exists conversaciones_estado_check;
alter table public.conversaciones
  add constraint conversaciones_estado_check
  check (estado in ('nueva', 'belia', 'persona', 'cerrada'));
alter table public.conversaciones alter column estado set default 'nueva';

-- Los que nadie ha tomado ni contestado quedan como nuevos.
update public.conversaciones c set estado = 'nueva'
 where c.estado = 'persona' and c.asignada_a is null
   and not exists (
     select 1 from public.mensajes_de_conversacion m
      where m.conversacion_id = c.id and m.sentido = 'sale');

create or replace function public.recibir_mensaje_de_conversacion(
  p_canal_id bigint,
  p_contacto text,
  p_id_externo text,
  p_sentido text,
  p_autor text,
  p_texto text,
  p_adjuntos jsonb,
  p_resumen text,
  p_enviado_en timestamptz
) returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_empresa bigint;
  v_conversacion bigint;
  v_nombre text;
  v_mensaje bigint;
begin
  select c.company_id into v_empresa
    from public.canales_de_conversacion c where c.id = p_canal_id;
  if v_empresa is null then
    raise exception 'canal % no existe', p_canal_id;
  end if;

  insert into public.conversaciones as c
    (company_id, canal_id, contacto_id_externo)
  values (v_empresa, p_canal_id, p_contacto)
  on conflict (canal_id, contacto_id_externo)
    do update set contacto_id_externo = excluded.contacto_id_externo
  returning c.id, c.contacto_nombre into v_conversacion, v_nombre;

  insert into public.mensajes_de_conversacion
    (company_id, conversacion_id, id_externo, sentido, autor, texto,
     adjuntos, estado, enviado_en)
  values
    (v_empresa, v_conversacion, p_id_externo, p_sentido, p_autor, p_texto,
     coalesce(p_adjuntos, '[]'::jsonb),
     case when p_sentido = 'entra' then 'recibido' else 'enviado' end,
     p_enviado_en)
  on conflict (conversacion_id, id_externo) where id_externo is not null
    do nothing
  returning id into v_mensaje;

  if v_mensaje is not null then
    update public.conversaciones c set
      ultimo_mensaje = case
        when c.ultimo_mensaje_en is null or p_enviado_en >= c.ultimo_mensaje_en
        then p_resumen else c.ultimo_mensaje end,
      ultimo_sentido = case
        when c.ultimo_mensaje_en is null or p_enviado_en >= c.ultimo_mensaje_en
        then p_sentido else c.ultimo_sentido end,
      ultimo_mensaje_en = greatest(c.ultimo_mensaje_en, p_enviado_en),
      ultimo_del_cliente_en = case when p_sentido = 'entra'
        then greatest(c.ultimo_del_cliente_en, p_enviado_en)
        else c.ultimo_del_cliente_en end,
      -- Lo que contesta el equipo desde afuera también deja el chat al día.
      sin_leer = case
        when p_sentido = 'entra' then c.sin_leer + 1
        when c.ultimo_mensaje_en is null or p_enviado_en >= c.ultimo_mensaje_en
        then 0 else c.sin_leer end,
      -- Un cliente que vuelve a escribir reabre el chat, y lo atiende quien
      -- diga su canal. Si el equipo contesta desde afuera, el chat es suyo.
      estado = case
        when p_sentido = 'entra' and c.estado = 'cerrada' then 'nueva'
        when p_sentido = 'sale' and c.estado in ('nueva', 'belia')
          and (c.ultimo_mensaje_en is null
               or p_enviado_en >= c.ultimo_mensaje_en) then 'persona'
        else c.estado end
    where c.id = v_conversacion;
  end if;

  return jsonb_build_object(
    'conversacion_id', v_conversacion,
    'nuevo', v_mensaje is not null,
    'sin_nombre', v_nombre is null
  );
end
$$;
