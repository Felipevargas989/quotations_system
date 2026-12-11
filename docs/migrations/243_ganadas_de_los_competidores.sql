-- 243 · Lo que ganó cada competidor, al día (decisión 164 del doc 17).
--
-- Felipe, 11-12-2026: «¿Por qué la sección competidores no ha actualizado
-- al Sol de Quillón sus últimas licitaciones que ha ganado? (…) La idea es
-- tenerlos monitoreados». La lista y la ficha leían solo las actas leídas
-- (`mp_ofertas`) y las licitaciones de la zona: las compras ágiles no
-- entraban y lo último de BPM Eventos era del 23-10.
--
-- Lo ganado ya está en `mercado_compras` (licitaciones y compras ágiles del
-- rubro, con `ganadores` armados y el RUT limpio). Falta poder preguntar
-- «qué ganó este RUT» sin recorrer la tabla: medido en producción, los 50
-- rivales de Valle del Sol suman 52 mil ofertas en los crudos, y el mayor,
-- 8 mil. Este índice tiene solo lo del rubro con ganador (unas 150 mil
-- filas, con un `ganadores` chico) y responde por el RUT del ganador.

create index if not exists idx_mercado_compras_ganadores_del_rubro
  on public.mercado_compras using gin (ganadores jsonb_path_ops)
  where del_rubro and ganadores is not null;

-- Las últimas N ganadas del rubro de cada RUT (licitaciones y compras
-- ágiles juntas), de la más nueva a la más vieja. La fecha es la del cierre
-- (si no la hay, la de publicación); el monto, lo que ganó ese RUT ahí, o
-- nulo si se adjudicó en UF, dólares u otra moneda (la capa no trae el monto
-- en pesos: así la pantalla dice «—» y no «$0»; los totales suman solo lo
-- que está en pesos). El
-- RUT va como lo guarda la capa: sin puntos, con guion y K mayúscula.
create or replace function public.mercado_ganadas_de(
  p_ruts text[],
  p_por_rut integer default 30
)
returns table (rut text, proveedor text, codigo text, tipo text,
  fecha date, nombre text, organismo_codigo text, organismo text,
  comuna text, region text, monto numeric, oferentes integer)
language sql stable
set search_path = public
as $$
  select r.rut,
    (select g->>'nombre' from jsonb_array_elements(c.ganadores) g
       where g->>'rut' = r.rut limit 1),
    c.codigo, c.tipo,
    coalesce(c.fecha_cierre, c.fecha_publicacion), c.nombre,
    c.organismo_codigo, c.organismo, c.comuna, c.region,
    (select sum((g->>'monto_unitario')::numeric
        * coalesce((g->>'cantidad')::numeric, 1))
       from jsonb_array_elements(c.ganadores) g
       where g->>'rut' = r.rut),
    c.oferentes
  from unnest(p_ruts) as r(rut)
  cross join lateral (
    select m.*
    from mercado_compras m
    where m.del_rubro and m.ganadores is not null
      and m.ganadores @> jsonb_build_array(jsonb_build_object('rut', r.rut))
    order by coalesce(m.fecha_cierre, m.fecha_publicacion) desc nulls last,
      m.codigo desc
    limit greatest(p_por_rut, 0)
  ) c
$$;

-- Cuánto ganó cada RUT en el rubro: desde una fecha (los 90 días de la
-- lista) y en todo lo que guarda la capa (3 años).
create or replace function public.mercado_ganadas_resumen(
  p_ruts text[],
  p_desde date
)
returns table (rut text, ganadas_desde bigint, monto_desde numeric,
  ganadas bigint, monto numeric)
language sql stable
set search_path = public
as $$
  select r.rut,
    count(*) filter (where x.fecha >= p_desde),
    coalesce(sum(x.monto) filter (where x.fecha >= p_desde), 0),
    count(x.codigo),
    coalesce(sum(x.monto), 0)
  from unnest(p_ruts) as r(rut)
  left join lateral (
    select m.codigo, coalesce(m.fecha_cierre, m.fecha_publicacion) as fecha,
      (select sum((g->>'monto_unitario')::numeric
          * coalesce((g->>'cantidad')::numeric, 1))
         from jsonb_array_elements(m.ganadores) g
         where g->>'rut' = r.rut) as monto
    from mercado_compras m
    where m.del_rubro and m.ganadores is not null
      and m.ganadores @> jsonb_build_array(jsonb_build_object('rut', r.rut))
  ) x on true
  group by r.rut
$$;

comment on function public.mercado_ganadas_de(text[], integer) is
  'Las últimas N ganadas del rubro de cada RUT (licitaciones y compras ágiles), de la más nueva a la más vieja (decisión 164).';
comment on function public.mercado_ganadas_resumen(text[], date) is
  'Cuántas ganó cada RUT en el rubro y por cuánto: desde una fecha y en total (decisión 164).';

revoke execute on function public.mercado_ganadas_de(text[], integer),
  public.mercado_ganadas_resumen(text[], date)
  from public, anon, authenticated;
grant execute on function public.mercado_ganadas_de(text[], integer),
  public.mercado_ganadas_resumen(text[], date)
  to service_role;

notify pgrst, 'reload schema';
