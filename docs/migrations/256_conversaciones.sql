-- ============================================================
-- 256 · CONVERSACIONES: LA BANDEJA (doc 28 §5.1, 21-12-2026)
-- ============================================================
-- Felipe: «partamos con ese otro brief en laboratorio». Sprint 1: los
-- mensajes de Messenger e Instagram entran a Eventia y se responden a mano.
--
--  1. El módulo propio `conversaciones` para Valle del Sol: no lo da
--     ningún plan, como `facturacion` (184).
--  2. `canales_de_conversacion`: cada página o cuenta conectada, con su
--     llave cifrada por el motor. El tipo `prueba` no sale a ninguna parte:
--     sirve para ensayar la bandeja en el laboratorio.
--  3. `conversaciones`: una por persona de afuera y canal.
--  4. `mensajes_de_conversacion`: cada mensaje, hacia adentro o hacia afuera.
--  5. `recibir_mensaje_de_conversacion`: guarda un mensaje y pone al día su
--     conversación en un solo paso. Meta reintenta y no asegura el orden:
--     un mensaje repetido no se guarda ni se cuenta dos veces, y uno viejo
--     no pisa lo último.
--
-- `propuestas_de_conversacion` (doc 28 §5.1) nace con el sprint que la usa.
-- Cerradas a la llave pública: solo el motor, que filtra por company_id.
-- Idempotente. Primero en el laboratorio; en producción, antes del motor.
-- ============================================================

update public.companies
   set modulos_propios = array_append(modulos_propios, 'conversaciones')
 where id = 1
   and not ('conversaciones' = any (modulos_propios));

create table if not exists public.canales_de_conversacion (
  id bigint generated always as identity primary key,
  company_id bigint not null references public.companies(id) on delete cascade,
  tipo text not null check (tipo in ('messenger', 'instagram', 'prueba')),
  nombre text not null,
  -- El id con que Meta nombra a quien recibe: la página o la cuenta de
  -- Instagram. Una página pertenece a una sola empresa.
  id_externo text not null,
  -- La página por donde se responde (en Instagram, la página unida).
  pagina_id text,
  llave_cifrada text,
  activo boolean not null default true,
  ultimo_error text,
  conectado_por_nombre text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tipo, id_externo)
);
create index if not exists idx_canales_de_conversacion_empresa
  on public.canales_de_conversacion (company_id);

create table if not exists public.conversaciones (
  id bigint generated always as identity primary key,
  company_id bigint not null references public.companies(id) on delete cascade,
  canal_id bigint not null
    references public.canales_de_conversacion(id) on delete cascade,
  contacto_id_externo text not null,
  contacto_nombre text,
  -- Sin BelIA todavía (sprint 5), todo lo nuevo es para una persona.
  estado text not null default 'persona'
    check (estado in ('belia', 'persona', 'cerrada')),
  sin_leer integer not null default 0,
  ultimo_mensaje text,
  ultimo_mensaje_en timestamptz,
  ultimo_sentido text check (ultimo_sentido in ('entra', 'sale')),
  -- De aquí se cuentan las 24 horas de Meta.
  ultimo_del_cliente_en timestamptz,
  created_at timestamptz not null default now(),
  unique (canal_id, contacto_id_externo)
);
create index if not exists idx_conversaciones_bandeja
  on public.conversaciones (company_id, ultimo_mensaje_en desc);

create table if not exists public.mensajes_de_conversacion (
  id bigint generated always as identity primary key,
  company_id bigint not null references public.companies(id) on delete cascade,
  conversacion_id bigint not null
    references public.conversaciones(id) on delete cascade,
  -- El id del mensaje en Meta. Vacío mientras se envía o si falló.
  id_externo text,
  sentido text not null check (sentido in ('entra', 'sale')),
  -- `afuera`: lo escribió el equipo, pero desde Business Suite o Instagram.
  autor text not null check (autor in ('cliente', 'persona', 'belia', 'afuera')),
  -- El id de la SESIÓN (`user.id`, el de auth), sin llave, como en la 180.
  autor_id uuid,
  autor_nombre text,
  texto text,
  -- [{tipo, url}]. La url es de Meta y vence: el sprint 3 los copia al
  -- depósito privado.
  adjuntos jsonb not null default '[]'::jsonb,
  estado text not null
    check (estado in ('recibido', 'enviando', 'enviado', 'fallo', 'borrado')),
  error text,
  enviado_en timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create unique index if not exists mensajes_de_conversacion_una_vez
  on public.mensajes_de_conversacion (conversacion_id, id_externo)
  where id_externo is not null;
create index if not exists idx_mensajes_de_conversacion_chat
  on public.mensajes_de_conversacion (conversacion_id, enviado_en);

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
        then 'persona' else c.estado end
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

alter table public.canales_de_conversacion enable row level security;
alter table public.conversaciones enable row level security;
alter table public.mensajes_de_conversacion enable row level security;
revoke all on public.canales_de_conversacion, public.conversaciones,
  public.mensajes_de_conversacion from anon, authenticated;
grant select, insert, update, delete on public.canales_de_conversacion,
  public.conversaciones, public.mensajes_de_conversacion to service_role;
grant usage, select on sequence public.canales_de_conversacion_id_seq,
  public.conversaciones_id_seq, public.mensajes_de_conversacion_id_seq
  to service_role;
