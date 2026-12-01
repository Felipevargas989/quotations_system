-- 225: los datos fijos del oferente, a la vista y editables en la ficha
-- (Configuración de Oportunidades). Doc 17, decisión 141 (01-12-2026).
-- Felipe: lo que la IA usa siempre igual se ve y se corrige en la pantalla,
-- no en archivos de código. El banco y el correo de pagos siguen en
-- Configuración de empresa (companies.bank_details): no se duplican.
-- Sin backfill: Felipe o la sesión principal cargan los valores a mano.

alter table public.oportunidades_oferente
  add column if not exists nombre_fantasia text,
  add column if not exists coordinador_rut text,
  add column if not exists facturacion_nombre text,
  add column if not exists facturacion_cargo text,
  add column if not exists facturacion_correo text,
  add column if not exists facturacion_telefono text,
  add column if not exists pagos_celular text,
  add column if not exists vigencia_oferta text,
  add column if not exists plazo_entrega text;

comment on column public.oportunidades_oferente.coordinador_rut is
  'RUT de la coordinadora de la licitación (decisión 141).';
comment on column public.oportunidades_oferente.pagos_celular is
  'Celular para el comprobante de pago; el correo y el banco están en companies.bank_details.';
comment on column public.oportunidades_oferente.vigencia_oferta is
  'Vigencia de la oferta por defecto, como se escribe en el formulario (p. ej. «30 días»).';
comment on column public.oportunidades_oferente.plazo_entrega is
  'Plazo de entrega por defecto cuando el formulario lo pide en días hábiles (p. ej. «30 días hábiles»).';
