-- ============================================================
-- 272 · LOS CHATS SE CIERRAN SOLOS, Y SUS ETIQUETAS (doc 28 §51)
-- ============================================================
-- Felipe, 24-12-2026: «¿cuánto tiempo le damos antes que se cierre solo? (…)
-- que esto no sea como una carga administrativa» y «un estado que diga
-- reservó cabañas, como para filtrarlo».
--
-- 1. `canales_de_conversacion.cierra_sola`: el interruptor. Nace apagado.
-- 2. `conversaciones.recordado_en` y `despedida_en`: cuándo BelIA le recordó
--    y cuándo el cliente se despidió. Valen si son posteriores a su último
--    mensaje: si vuelve a escribir, dejan de contar sin borrarlos.
-- 3. `sugerencias_de_conversacion.se_despide`: lo que entendió BelIA.
-- 4. La vista `bandeja_de_conversaciones`: cada chat con sus etiquetas, que
--    salen de su reserva y sus cotizaciones. Nadie las marca a mano.
--    OJO: una columna nueva de `conversaciones` no aparece sola en la vista.
--
-- Idempotente. Va antes del motor. Ningún chat cambia.
-- ============================================================

alter table public.canales_de_conversacion
  add column if not exists cierra_sola boolean not null default false;

alter table public.conversaciones
  add column if not exists recordado_en timestamptz,
  add column if not exists despedida_en timestamptz;

alter table public.sugerencias_de_conversacion
  add column if not exists se_despide boolean not null default false;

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
