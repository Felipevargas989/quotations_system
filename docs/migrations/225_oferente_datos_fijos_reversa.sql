-- Reversa de la 225: borra las columnas (y sus datos).
alter table public.oportunidades_oferente
  drop column if exists nombre_fantasia,
  drop column if exists coordinador_rut,
  drop column if exists facturacion_nombre,
  drop column if exists facturacion_cargo,
  drop column if exists facturacion_correo,
  drop column if exists facturacion_telefono,
  drop column if exists pagos_celular,
  drop column if exists vigencia_oferta,
  drop column if exists plazo_entrega;
