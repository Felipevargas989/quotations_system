-- 222 · EL DASHBOARD OPERATIVO: QUÉ PROVEEDOR YA ESTÁ COORDINADO (30-11-2026)
--
-- Felipe: «cuántos proveedores tengo que coordinar… arriendo de salón,
-- sillas, Somos Show, cabalgatas, caminatas, todos esos que de repente se
-- nos van y hay que coordinar con tiempo». Aprobó la maqueta ese día
-- («Sí, prográmala»).
--
-- Qué proveedor hace cada servicio fijo ya está en Eventia: la receta del
-- servicio (`fixed_service_cost_items`) apunta a un recurso, y el recurso
-- a su proveedor (`management_resources.supplier_id`). Lo que NO existía
-- es la marca «ya lo coordiné»: una fila por cotización y proveedor, con
-- quién y cuándo. Desmarcar borra la fila.
--
-- Sin relleno: hasta hoy nada estaba marcado. Idempotente; primero en el
-- laboratorio y, con el «a producción» de Felipe, en producción ANTES del
-- motor.

create table if not exists public.coordinacion_de_proveedores (
  id bigint generated always as identity primary key,
  company_id bigint not null references public.companies(id) on delete cascade,
  quotation_id uuid not null references public.quotations(id) on delete cascade,
  supplier_id bigint not null references public.suppliers(id) on delete cascade,
  -- El id de la SESIÓN (`user.id`, el de auth), sin llave, como en la 188,
  -- y el nombre como estaba ese día.
  coordinado_por uuid,
  coordinado_por_nombre text,
  coordinado_en timestamptz not null default now(),
  unique (quotation_id, supplier_id)
);

create index if not exists idx_coordinacion_de_proveedores_empresa
  on public.coordinacion_de_proveedores (company_id, quotation_id);

comment on table public.coordinacion_de_proveedores is
  'Dashboard operativo (30-11-2026): el proveedor de un evento ya coordinado. Una fila por cotización y proveedor; desmarcar la borra. El proveedor de cada servicio fijo sale de su receta (fixed_service_cost_items → management_resources.supplier_id).';

-- Solo el motor (sin el GRANT a service_role, el motor da 500: lección de
-- la 214 en el laboratorio).
alter table public.coordinacion_de_proveedores enable row level security;
revoke all on public.coordinacion_de_proveedores from anon, authenticated;
grant select, insert, delete on public.coordinacion_de_proveedores
  to service_role;

notify pgrst, 'reload schema';
