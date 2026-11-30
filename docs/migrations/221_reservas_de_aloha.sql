-- 221 · LAS RESERVAS DE ALOHA Y SU BOLETA (doc 26 §4, 30-11-2026)
--
-- Felipe aprobó «Por boletear» desde Aloha: lo pagado en Aloha menos lo
-- ya boleteado, por cualquier canal, cuando la reserva hizo check-in.
--
-- `reservas_de_aloha`: lo que Aloha dice de cada reserva, leído de su API
-- cada vez que llega un aviso válido (migración 220). Una fila por
-- reserva, que se pisa con lo último.
--
-- `aloha_reserva_id` en `solicitudes_de_documento` y en
-- `documentos_tributarios`: a qué reserva va cada boleta. Lo boleteado de
-- una reserva es lo que suman sus solicitudes no rechazadas más sus
-- boletas emitidas directo (las de una solicitud aprobada no se cuentan
-- dos veces: no llevan la marca, la lleva su solicitud).
--
-- Los dos índices únicos son el candado: una sola solicitud viva y una
-- sola boleta enviándose por reserva a la vez, para que dos clics no
-- boleteen lo mismo dos veces.

create table if not exists public.reservas_de_aloha (
  id bigserial primary key,
  company_id integer not null references public.companies(id),
  reserva_id text not null,
  codigo text,
  estado text,
  cabana text,
  numero text,
  huesped text,
  correo text,
  llegada date,
  salida date,
  noches integer,
  adultos integer,
  total integer not null default 0,
  pagado integer not null default 0,
  saldo integer not null default 0,
  leida_en timestamptz not null default now(),
  constraint reservas_de_aloha_una unique (company_id, reserva_id)
);

comment on table public.reservas_de_aloha is
  'Lo que Aloha Hospitality dice de cada reserva, leído de su API al llegar un aviso válido (doc 26 §4).';

alter table public.reservas_de_aloha enable row level security;
revoke all on public.reservas_de_aloha from anon, authenticated;
grant select, insert, update on public.reservas_de_aloha to service_role;
grant usage, select on sequence public.reservas_de_aloha_id_seq to service_role;
revoke delete, truncate on public.reservas_de_aloha from service_role;

alter table public.solicitudes_de_documento
  add column if not exists aloha_reserva_id text;
alter table public.documentos_tributarios
  add column if not exists aloha_reserva_id text;

create unique index if not exists solicitudes_una_viva_por_reserva_de_aloha
  on public.solicitudes_de_documento (company_id, aloha_reserva_id)
  where aloha_reserva_id is not null and estado in ('pendiente', 'emitiendo');

create unique index if not exists documentos_uno_enviando_por_reserva_de_aloha
  on public.documentos_tributarios (company_id, aloha_reserva_id)
  where aloha_reserva_id is not null and estado = 'enviando';
