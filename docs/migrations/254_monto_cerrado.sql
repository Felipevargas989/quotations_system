-- 254 · EL MONTO CERRADO (Felipe, 17-12-2026)
--
-- Una licitación trae cosas particulares y el precio ya está adjudicado:
-- "no puedo estar creando y sacando productos cada vez para cada licitación"
-- (caso 883: 160 personas bajan a 100 y se sigue cobrando $11.890.000).
-- Con un monto aquí, el total es ese monto, sin importar los servicios ni las
-- personas; la diferencia con el precio de lista es el «Ajuste por monto
-- cerrado», que no se guarda: es monto_cerrado − subtotal_amount. NULL = como
-- siempre. Es con IVA y sin la propina.
--
-- CORRER ANTES de publicar el motor: guarda y lee la columna.
alter table public.quotations
  add column if not exists monto_cerrado numeric;

alter table public.quotations
  drop constraint if exists quotations_monto_cerrado_positivo;
alter table public.quotations
  add constraint quotations_monto_cerrado_positivo
  check (monto_cerrado is null or monto_cerrado > 0);

comment on column public.quotations.monto_cerrado is
  'Lo que se cobra, con IVA y sin propina, aunque cambien los servicios o las personas (licitaciones). NULL = el total sale de los servicios. Migración 254.';

notify pgrst, 'reload schema';
