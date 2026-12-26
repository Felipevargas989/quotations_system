-- ============================================================
-- 278 · EL CORREO ES UN CANAL MÁS DE CONVERSACIONES (doc 28 §78)
-- ============================================================
-- Felipe, 26-12-2026: la pregunta por una cabaña es la misma por correo que
-- por WhatsApp, y la contesta la misma inteligencia.
--
-- 1. El tipo de canal `correo`. `id_externo` es la dirección del buzón.
-- 2. Cada hilo es un chat: `contacto_id_externo` es el id del hilo. El correo
--    de quien escribe y el asunto van aparte.
-- 3. `leido_hasta`: hasta dónde se leyó el buzón.
-- 4. `correos_revisados`: qué hizo el filtro con cada correo que llegó. Lo que
--    no entra a Conversaciones se queda en el buzón y aquí se ve por qué.
-- 5. La vista de la bandeja se rehace: una columna nueva de `conversaciones`
--    no aparece sola en ella.
--
-- 6. `personal`: el buzón de una persona. Lo ve ella y nadie más, tampoco el
--    súper administrador, y no se abre por cargo.
--
-- 7. `copia`: los de afuera que van en copia al contestar. `carpeta`: dónde
--    quedó el correo al cerrar el chat; vacía, se quedó en la bandeja.
--
-- Idempotente. Va antes del motor. Ningún chat cambia.
-- ============================================================

alter table public.canales_de_conversacion
  drop constraint if exists canales_de_conversacion_tipo_check;
alter table public.canales_de_conversacion
  add constraint canales_de_conversacion_tipo_check
  check (tipo in ('messenger', 'instagram', 'whatsapp', 'correo', 'prueba'));
alter table public.canales_de_conversacion
  add column if not exists leido_hasta timestamptz,
  add column if not exists personal boolean not null default false;

alter table public.conversaciones
  add column if not exists asunto text,
  add column if not exists contacto_correo text,
  add column if not exists copia text[],
  add column if not exists carpeta text;

create table if not exists public.correos_revisados (
  id bigint generated always as identity primary key,
  company_id bigint not null references public.companies(id) on delete cascade,
  canal_id bigint not null
    references public.canales_de_conversacion(id) on delete cascade,
  id_externo text not null,
  de text not null,
  asunto text,
  clase text not null
    check (clase in ('cliente', 'aviso', 'publicidad', 'duda', 'rebote')),
  motivo text not null,
  recibido_en timestamptz not null,
  created_at timestamptz not null default now(),
  unique (canal_id, id_externo)
);
create index if not exists idx_correos_revisados_clase
  on public.correos_revisados (canal_id, clase, recibido_en desc);
alter table public.correos_revisados enable row level security;
revoke all on public.correos_revisados from anon, authenticated;
grant select, insert, update, delete on public.correos_revisados
  to service_role;
grant usage, select on sequence public.correos_revisados_id_seq
  to service_role;

drop view if exists public.bandeja_de_conversaciones;
create view public.bandeja_de_conversaciones
with (security_invoker = true) as
select
  c.*,
  array_remove(array[
    case when r.confirmada then 'reservo_cabana' end,
    case when r.por_pagar then 'por_pagar' end,
    case when q.aceptada then 'evento_confirmado' end,
    case when q.enviada then 'cotizacion_enviada' end
  ], null) as etiquetas,
  -- Una reserva o una cotización a medio camino: ese chat no se cierra solo.
  coalesce(r.pendiente, false) or coalesce(k.pendiente, false)
    as algo_pendiente
from public.conversaciones c
left join lateral (
  select
    bool_or(x.estado = 'confirmada') as confirmada,
    bool_or(x.estado = 'reservada') as por_pagar,
    bool_or(x.estado in ('preparada', 'creando', 'reservada', 'por_revisar'))
      as pendiente
  from public.reservas_de_conversacion x
  where x.conversacion_id = c.id and x.company_id = c.company_id
) r on true
left join lateral (
  select bool_or(x.estado in ('preparada', 'armando', 'lista', 'enviando'))
    as pendiente
  from public.cotizaciones_de_conversacion x
  where x.conversacion_id = c.id and x.company_id = c.company_id
) k on true
left join lateral (
  -- Las del cliente vinculado y la que nació en este chat.
  select
    bool_or(x.quotation_status = 'aceptada') as aceptada,
    bool_or(x.quotation_status = 'enviada') as enviada
  from public.quotations x
  where x.company_id = c.company_id
    and (
      x.client_id = c.client_id
      or x.id in (
        select y.cotizacion_id from public.cotizaciones_de_conversacion y
        where y.conversacion_id = c.id and y.company_id = c.company_id)
    )
) q on true;

revoke all on public.bandeja_de_conversaciones from anon, authenticated;
grant select on public.bandeja_de_conversaciones to service_role;

notify pgrst, 'reload schema';
