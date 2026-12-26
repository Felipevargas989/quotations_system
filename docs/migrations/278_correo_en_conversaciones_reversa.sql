-- Reversa de la 278. Si ya hay un canal de correo, falla a propósito: borrarlo
-- se lleva sus chats, y eso se decide aparte.
alter table public.canales_de_conversacion
  drop constraint if exists canales_de_conversacion_tipo_check;
alter table public.canales_de_conversacion
  add constraint canales_de_conversacion_tipo_check
  check (tipo in ('messenger', 'instagram', 'whatsapp', 'prueba'));
drop table if exists public.correos_revisados;
drop view if exists public.bandeja_de_conversaciones;
alter table public.canales_de_conversacion
  drop column if exists leido_hasta,
  drop column if exists personal;
alter table public.conversaciones
  drop column if exists asunto,
  drop column if exists contacto_correo,
  drop column if exists copia,
  drop column if exists carpeta;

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
