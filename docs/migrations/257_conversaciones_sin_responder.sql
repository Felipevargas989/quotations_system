-- ============================================================
-- 257 · CONVERSACIONES: QUE NADIE QUEDE SIN RESPUESTA (doc 28 §13, 21-12-2026)
-- ============================================================
-- Felipe: «sí, constrúyelas». Sprint 3a, lo que hacen ManyChat, respond.io
-- y Chatwoot:
--
--  1. `conversaciones.pospuesta_hasta`: el chat sale de «Abiertas» hasta esa
--     hora. Vuelve antes si el cliente escribe.
--  2. `respuestas_guardadas`: textos del equipo que se insertan con «/».
--  3. `recibir_mensaje_de_conversacion`, igual que en la 256 y además quita
--     la postergación.
--
-- Idempotente. Va después de la 256; en producción, antes del motor.
-- ============================================================

alter table public.conversaciones
  add column if not exists pospuesta_hasta timestamptz;

create table if not exists public.respuestas_guardadas (
  id bigint generated always as identity primary key,
  company_id bigint not null references public.companies(id) on delete cascade,
  atajo text not null,
  texto text not null,
  creada_por_nombre text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists respuestas_guardadas_un_atajo
  on public.respuestas_guardadas (company_id, lower(atajo));

alter table public.respuestas_guardadas enable row level security;
revoke all on public.respuestas_guardadas from anon, authenticated;
grant select, insert, update, delete on public.respuestas_guardadas
  to service_role;
grant usage, select on sequence public.respuestas_guardadas_id_seq
  to service_role;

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
      -- Un cliente que vuelve a escribir reabre el chat.
      estado = case when p_sentido = 'entra' and c.estado = 'cerrada'
        then 'persona' else c.estado end,
      -- Si el cliente escribe, o el equipo contesta desde afuera, el chat
      -- pospuesto vuelve.
      pospuesta_hasta = case
        when p_sentido = 'entra'
          or c.ultimo_mensaje_en is null
          or p_enviado_en >= c.ultimo_mensaje_en
        then null else c.pospuesta_hasta end
    where c.id = v_conversacion;
  end if;

  return jsonb_build_object(
    'conversacion_id', v_conversacion,
    'nuevo', v_mensaje is not null,
    'sin_nombre', v_nombre is null
  );
end
$$;

revoke all on function public.recibir_mensaje_de_conversacion(
  bigint, text, text, text, text, text, jsonb, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.recibir_mensaje_de_conversacion(
  bigint, text, text, text, text, text, jsonb, text, timestamptz)
  to service_role;
