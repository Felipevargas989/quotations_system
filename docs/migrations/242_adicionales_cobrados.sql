-- 242 · EL ADICIONAL COBRADO AL REGISTRAR UN PAGO (doc 14 §Ordenar pagos,
-- «Pagaron de más», sprint 2; Felipe 11-12-2026). EN EL LABORATORIO, no en
-- producción.
--
-- Desde el sprint 2, «Registrar pago» (a mano o con lo que leyó BelIA)
-- deja anotar lo que llegó al banco aunque pase el saldo, también con el
-- evento ya pagado completo. Lo que sobra se decide con la misma pregunta
-- de la varita: «¿Se devuelve al cliente o se cobró un adicional?». Lo que
-- se devuelve es un reembolso (la tabla `refunds` de siempre). Lo que se
-- cobró como adicional queda aquí, porque al registrar no hay foto de la
-- varita donde anotarlo (la columna de la 241 sigue para la varita).
--
-- Lo que sobra por decidir = lo pagado por sobre el total, menos los
-- reembolsos, menos la 241, menos esta tabla. Solo se inserta y se lee.
--
-- ORDEN: va ANTES del motor nuevo y DESPUÉS de la 241. Sin la tabla,
-- registrar con «Se cobró un adicional» falla y lo dice; lo demás sigue.

create table if not exists public.adicionales_cobrados (
  id bigserial primary key,
  company_id bigint not null references public.companies(id),
  quotation_id uuid not null
    references public.quotations(id) on delete cascade,
  monto integer not null check (monto > 0),
  -- De dónde salió: hoy solo «registro» (Registrar pago).
  origen text not null default 'registro',
  creado_por uuid,
  creado_en timestamptz not null default now()
);

create index if not exists adicionales_cobrados_de_la_cotizacion
  on public.adicionales_cobrados (company_id, quotation_id);

comment on table public.adicionales_cobrados is
  'Lo que sobraba al registrar un pago y se cobró como adicional (doc 14, caso 353, sprint 2).';

alter table public.adicionales_cobrados enable row level security;
revoke all on public.adicionales_cobrados from anon, authenticated;
grant select, insert on public.adicionales_cobrados to service_role;
grant usage, select on sequence public.adicionales_cobrados_id_seq
  to service_role;

notify pgrst, 'reload schema';
