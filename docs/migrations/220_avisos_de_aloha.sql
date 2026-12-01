-- 220 · LOS AVISOS DE ALOHA (doc 26 §3, 30-11-2026)
--
-- Felipe: «cosa que llegue un huésped y me aparezca que le debo la
-- boleta». Primer paso: Aloha (el sistema de las cabañas) le avisa a
-- Eventia por webhook cada check-in y cada pago, y Eventia guarda el
-- aviso tal como llegó. Todavía nada lo usa: con los primeros avisos
-- reales se ve qué datos trae cada uno y recién ahí se arma «Por
-- boletear» (doc 26 §4).
--
-- `firma`: 'valida' (firmado con el secreto del webhook), 'invalida'
-- (se guarda para ver qué llegó, pero NADA debe usarlo nunca) o
-- 'sin_secreto' (llegó antes de cargar ALOHA_WEBHOOK_SECRET).
-- `aviso_id`: la cabecera X-Webhook-Id, igual en todos los reintentos de
-- la misma entrega. Aloha entrega cada aviso «al menos una vez», así
-- que un aviso válido repetido no se guarda dos veces.

create table if not exists public.avisos_de_aloha (
  id bigserial primary key,
  company_id integer not null references public.companies(id),
  aviso_id text,
  evento text,
  firma text not null,
  intento integer,
  cabeceras jsonb not null default '{}'::jsonb,
  cuerpo text not null,
  recibido_en timestamptz not null default now(),
  constraint avisos_de_aloha_firma_check
    check (firma in ('valida', 'invalida', 'sin_secreto'))
);

create unique index if not exists avisos_de_aloha_una_vez
  on public.avisos_de_aloha (company_id, aviso_id)
  where firma = 'valida' and aviso_id is not null;

create index if not exists avisos_de_aloha_por_empresa
  on public.avisos_de_aloha (company_id, recibido_en desc);

comment on table public.avisos_de_aloha is
  'Avisos (webhooks) de Aloha Hospitality tal como llegaron (doc 26). Solo los de firma valida se pueden usar.';

alter table public.avisos_de_aloha enable row level security;
revoke all on public.avisos_de_aloha from anon, authenticated;
grant select, insert on public.avisos_de_aloha to service_role;
grant usage, select on sequence public.avisos_de_aloha_id_seq to service_role;
-- Producción le da todo a service_role en cada tabla nueva: se le quita
-- explícito lo que no debe (un aviso guardado no se cambia ni se borra).
revoke update, delete, truncate on public.avisos_de_aloha from service_role;
