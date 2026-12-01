-- 224 · CERRAR CABAÑAS EN ALOHA AL ACEPTAR UN EVENTO CON ALOJAMIENTO
-- (doc 26 §5.2 y §5.4, 30-11-2026)
--
-- Felipe aprobó la maqueta del modal «Cerrar cabañas en Aloha» (30-11,
-- «sí, al lab»). La API de Aloha no crea bloqueos: Eventia cierra cada
-- cabaña con una reserva a $0 en la tarifa «Eventia · grupos» (canal API),
-- sin correo de huésped, y la cancela si se deshace.
--
-- `cierres_de_cabanas`: una fila por cabaña cerrada (una reserva en
-- Aloha). Sirve para no cerrar dos veces y para poder deshacer. Nunca se
-- borra: al cancelar queda con su estado y la hora.

create table if not exists public.cierres_de_cabanas (
  id bigserial primary key,
  company_id integer not null references public.companies(id),
  quotation_id uuid not null references public.quotations(id),
  unit_id text not null,
  tipo text not null,
  llegada date not null,
  salida date not null,
  aloha_reserva_id text not null,
  codigo text,
  estado text not null default 'cerrada'
    check (estado in ('cerrada', 'cancelada')),
  creado_por uuid,
  creado_en timestamptz not null default now(),
  cancelado_en timestamptz,
  constraint cierres_de_cabanas_una_reserva unique (company_id, aloha_reserva_id)
);

create index if not exists cierres_de_cabanas_de_la_cotizacion
  on public.cierres_de_cabanas (company_id, quotation_id);

comment on table public.cierres_de_cabanas is
  'Cabañas cerradas en Aloha desde una cotización con alojamiento: una reserva a $0 por cabaña (doc 26 §5.4).';

alter table public.cierres_de_cabanas enable row level security;
revoke all on public.cierres_de_cabanas from anon, authenticated;
grant select, insert, update on public.cierres_de_cabanas to service_role;
grant usage, select on sequence public.cierres_de_cabanas_id_seq to service_role;
revoke delete, truncate on public.cierres_de_cabanas from service_role;
