-- 233 · SELECCIONADA EN EL BANCO (05-12-2026, doc 10 §22)
--
-- Felipe paga la nómina en Santander Office Banking: primero carga las
-- transferencias como pendientes, después recorre «Pagar una a una»
-- SELECCIONANDO cada una en el banco, y al final aprueba hasta 20 por vez
-- con Santander Pass. Hasta hoy «Ya la pagué» daba a la persona por
-- pagada en el momento de seleccionarla, y cuando el banco se caía a
-- mitad de camino quedaba gente pagada en Eventia que no había recibido
-- nada (Nómina 05-12-2026, 7 personas, arreglado a mano por SQL).
--
-- Un tercer estado por persona, entre pendiente y pagada:
--   · pendiente    = sin marcas y sin `selected_at`
--   · seleccionada = `selected_at` puesto y sin marcas de pagado
--   · pagada       = `jornada_paid` y `propina_paid` (con `paid_at` =
--                    la hora en que se apretó «Aprobé en el banco»)
--
-- Una sola columna nula. El estado de la nómina sigue deducido (no se
-- agrega nada a `payrolls`): «En el banco» hasta que todas quedan pagadas.
-- Sin relleno: lo ya pagado queda pagado y nadie está seleccionado hoy.
-- Idempotente; primero en el laboratorio y, con el «a producción» de
-- Felipe, en producción ANTES del motor.

alter table public.payroll_people
  add column if not exists selected_at timestamptz;

comment on column public.payroll_people.selected_at is
  'Seleccionada en el banco (doc 10 §22): la hora en que se marcó en Office Banking, todavía sin aprobar. Nula = pendiente o pagada.';

notify pgrst, 'reload schema';
