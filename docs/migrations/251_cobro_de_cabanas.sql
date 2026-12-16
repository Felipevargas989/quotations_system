-- 251 · EL COBRO DE LAS CABAÑAS EN RECEPCIÓN (doc 26 §7, 16-12-2026)
--
-- Felipe, 16-12-2026: *"debe ser registrar pago… un modal que se abra. Y en
-- ese modal identificar desde qué OTA viene… dependiendo de la OTA se cobra
-- o no se cobra"*. La API de Aloha no trae los pagos: `pagos_de_aloha` quedó
-- vacía y la caja no veía la plata de las cabañas. Ahora lo registra
-- recepción en Eventia.
--
-- - `pagos_de_aloha.origen`: 'eventia' = lo registró una persona con la caja
--   abierta (lo único que cuenta la caja); 'aloha' = llegó en un aviso.
-- - `reservas_de_aloha.canal`: de dónde viene (Directa, Booking…), y
--   `canal_fuente`: por el correo del huésped, leído en Aloha o a mano.
-- - `reservas_de_aloha.pagado_antes`: lo pagado en Aloha antes del día de
--   llegada (web, transferencia o el canal): no se cobra en recepción.
-- - `reservas_de_aloha.cobro_cerrado_en`: no queda nada por cobrar.
-- - `cobro_por_canal`: quién cobra cada canal (lista editable).
-- - `conexion_con_aloha`: la autorización del conector de Aloha, para leer
--   el canal. Los permisos van cifrados y solo los lee el motor.
--
-- Se corre ANTES del motor que la usa. Idempotente.

alter table public.pagos_de_aloha
  add column if not exists origen text not null default 'aloha',
  add column if not exists registrado_por uuid,
  add column if not exists registrado_por_nombre text,
  add column if not exists revertido_por_nombre text;
alter table public.pagos_de_aloha drop constraint if exists pagos_de_aloha_medio_check;
alter table public.pagos_de_aloha add constraint pagos_de_aloha_medio_check check (
  medio is null
  or medio in ('efectivo', 'tarjeta', 'debito', 'credito', 'transferencia')
);
alter table public.pagos_de_aloha drop constraint if exists pagos_de_aloha_origen_check;
alter table public.pagos_de_aloha add constraint pagos_de_aloha_origen_check
  check (origen in ('aloha', 'eventia'));
create index if not exists pagos_de_aloha_de_la_reserva
  on public.pagos_de_aloha (company_id, reserva_id);

alter table public.reservas_de_aloha
  add column if not exists canal text,
  add column if not exists canal_fuente text,
  add column if not exists pagado_antes integer not null default 0,
  add column if not exists cobro_cerrado_en timestamptz,
  add column if not exists cobro_cerrado_por text;
alter table public.reservas_de_aloha drop constraint if exists reservas_de_aloha_canal_fuente_check;
alter table public.reservas_de_aloha add constraint reservas_de_aloha_canal_fuente_check
  check (canal_fuente is null or canal_fuente in ('correo', 'aloha', 'manual'));

-- Lo que ya se sabe de las reservas guardadas.
update public.reservas_de_aloha
   set pagado_antes = pagado
 where pagado_antes = 0 and pagado > 0 and llegada is not null
   and (
     (now() at time zone 'America/Santiago')::date < llegada
     or (pago_visto_en at time zone 'America/Santiago')::date < llegada
   );
update public.reservas_de_aloha
   set canal = case
         when correo like '%@guest.booking.com' then 'booking_com'
         else 'expedia' end,
       canal_fuente = 'correo'
 where canal is null
   and (correo like '%@guest.booking.com' or correo like '%expediapartnercentral.com');

create table if not exists public.cobro_por_canal (
  company_id integer not null references public.companies(id),
  canal text not null,
  quien text not null check (quien in ('recepcion', 'canal', 'tarjeta_virtual')),
  cambiado_por_nombre text,
  cambiado_en timestamptz not null default now(),
  primary key (company_id, canal)
);
comment on table public.cobro_por_canal is
  'Quién cobra las cabañas de cada canal (doc 26 §7). Sin fila: sin definir.';
alter table public.cobro_por_canal enable row level security;
revoke all on public.cobro_por_canal from anon, authenticated;
grant select, insert, update, delete on public.cobro_por_canal to service_role;

-- Lo dicho por Felipe el 16-12: Expedia la cobra recepción; la directa, obvio.
insert into public.cobro_por_canal (company_id, canal, quien, cambiado_por_nombre)
select c.id, v.canal, 'recepcion', 'Felipe Vargas'
  from public.companies c
 cross join (values ('direct'), ('expedia')) as v(canal)
 where c.id = 1
on conflict (company_id, canal) do nothing;

create table if not exists public.conexion_con_aloha (
  company_id integer primary key references public.companies(id),
  cliente_id text not null,
  vuelta text not null,
  permiso_cifrado text,
  renovacion_cifrada text,
  vence_en timestamptz,
  estado text unique,
  verificador_cifrado text,
  estado_vence_en timestamptz,
  conectado_por_nombre text,
  conectado_en timestamptz,
  ultimo_error text
);
comment on table public.conexion_con_aloha is
  'La autorización del conector de Aloha, cifrada (doc 26 §7). Solo el motor.';
alter table public.conexion_con_aloha enable row level security;
revoke all on public.conexion_con_aloha from anon, authenticated;
grant select, insert, update on public.conexion_con_aloha to service_role;

notify pgrst, 'reload schema';
