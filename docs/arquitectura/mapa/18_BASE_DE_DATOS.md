# Mapa: Base de datos

> **Estado: verificado una vez contra el código** (commit bd6a0e1, 11-09-2026), actualizado el 11-09-2026 con las migraciones 107-109 y el estado del sprint 1, y el 14-09-2026 con las migraciones 111 y 112 (secciones 12 y 13), y el 16-10-2026 con la 122 (sección 15, sin aplicar), y el 18-10-2026 con la 141 (sección 22, en las dos bases), y el 27-10-2026 con la 167 (`user_profiles.personaje` y `.color`, en la tabla de §2), y el 04-11-2026 con la 182 (sección 27, en las dos bases) y la 184 (sección 29, facturación electrónica, solo en el laboratorio), y el 16-11-2026 con la 208 (sección 38, sin aplicar). Falta la etapa de completar lo que no quedó escrito. Parte del atlas de docs/arquitectura/mapa; el índice es 00_MAPA_DEL_SISTEMA.md. Actualizado el 17-11-2026 con la 209 (sección 39, sin aplicar) y la 210 (sección 40, el historial de tipo de una persona, sin aplicar). Y el 10-12-2026 con la 240 (`fotos_del_plan_de_pagos` y `lecturas_de_comprobantes`, la varita «Ordenar pagos»; EN EL LABORATORIO, sin aplicar). Y el 10-12-2026 con la 241 (`fotos_del_plan_de_pagos.adicional_cobrado`, la varita y lo que sobra, caso 353; EN EL LABORATORIO).

## 1. Qué es y cómo se aplican los cambios

Una sola base Postgres en Supabase guarda todo el sistema y a todas las empresas. La comparten el motor y la app, pero **solo el motor conversa con las tablas**:

- **El motor** (`api-rest/`) entra con la llave de servicio a través de `SupabaseService` (`api-rest/src/supabase/`). Esa llave se salta la seguridad de fila (RLS), así que la base no separa a las empresas: lo hace cada consulta con su filtro `company_id` (`CLAUDE.md`, "Backend architecture").
- **La app** (`frontend/`) usa Supabase solo para la sesión (`frontend/src/lib/supabase.ts`, `AuthContext`). Un grep de `.from(`, `.rpc(` y `.storage` en `frontend/src` da 17 coincidencias, todas `Array.from(...)` sin relación con Supabase: ninguna llamada real. Desde las migraciones 40 y 41 (28-07-2026) se borraron las políticas de `authenticated` y `anon` y se revocaron sus permisos. La 41 lo resume así: "La base solo conversa con el backend".
- **Archivos**: Supabase Storage, con cuatro baldes (sección 5).

**Cómo se cambia la base.** No hay ejecutor automático. Cada cambio es un archivo SQL en `docs/migrations/` que alguien pega a mano en el editor SQL de Supabase, **primero en el laboratorio y después en producción**. Lo dicen la cabecera de `68_personas.sql` ("NO LA CORRE EL SISTEMA. Hay que aplicarla a mano en Supabase, primero en el laboratorio y después en producción") y la de `104_modulo_consultas.sql` ("CORRER EN LAB Y EN PRODUCCIÓN"). El repo no registra qué migración está aplicada en cuál base: algunas cabeceras lo anotan a mano y quedaron desactualizadas (sección 9).

Qué hay en `docs/migrations/` (144 archivos, contadas el 11-09-2026 tras sumar la 107, la 108 y la 109):

| Tipo | Cantidad | Nota |
|---|---|---|
| Migraciones hacia adelante | 109: numeradas del 1 al 109 (**no existe la 43**) más `68b_produccion_nombres_repetidos_antes_de_la_69.sql` | `68b` "Se corre SOLO en producción, entre la 68 y la 69"; las tres últimas son `107_cerrar_tablas_abiertas.sql`, `108_cerrar_el_grifo.sql` y `109_candado_get_backup_tables.sql` (sección 5, "Permisos, RLS y políticas") |
| Foto del esquema | 1: `0_initial_models.sql`, 12 tablas anteriores a la migración 1 | Su cabecera dice "for context only and is not meant to be run" |
| Reversas | 32, para las migraciones 38 a 66, la 68, la 102, la 107, la 108 y la 109 | Tres formas de nombre: `_reversa.sql`, `.reversa.sql` y `.revertir.sql`. De la 69 en adelante tienen reversa solo la 102, la 107, la 108 y la 109 |
| Rellenos en archivo aparte | 2: `67_...backfill.sql` y `68_personas.backfill.sql` | Los demás rellenos van dentro de su migración: 35, 37, 47, 48, 50, 51, 52, 56, 81, 84, 85 y 86 |

Fuera de esa carpeta también hay SQL vivo en la base: `db_functions_analytics_23_07.sql`, en la raíz del repo, con las 9 funciones del Dashboard. `CLAUDE.md` nombra además `frontend/databaseSchema/database_schema.sql` como foto del esquema, pero esa carpeta se borró el 15-07-2026 (commit `d12d17e`, "remove unused db files in frontend").

**Receta para la próxima migración** (sale de las lecciones escritas en las propias migraciones):

1. Número siguiente: `110_<nombre>.sql`. Conviene escribir también su reversa.
2. Tabla nueva: `company_id bigint NOT NULL REFERENCES public.companies(id)`, y los permisos en el mismo archivo: `GRANT ALL ... TO service_role`, `GRANT USAGE, SELECT` sobre la secuencia y `ENABLE ROW LEVEL SECURITY` sin políticas. Sin eso el motor recibe `42501 permission denied` y la pantalla queda cargando para siempre (comentarios de las migraciones 49, 53, 59, 68, 71, 77, 78, 91, 104 y 105).
3. Si la tabla apunta a `quotations`: `ON DELETE CASCADE`, o sumarla a la guardia `QuotationsRepository.assertDeletable` (migración 79 y el comentario de esa función).
4. Orden frente al despliegue: si el código nuevo escribe la columna, primero el SQL y después el código (37, 38). Si el SQL quita algo que el código viejo usa, primero el código (39).
5. Actualizar entidades y DTO del motor y los tipos de la app (`CLAUDE.md`), y avisarle a Felipe que la debe correr en los dos ambientes.

## 2. Tablas por área

Hay 58 tablas vigentes: 57 salen de las migraciones y `client_types` la usa el código sin tener migración. El motor las usa todas; `company_quotation_counters`, solo a través de su función. `job_roles` nació en la 68 y se borró en la 69 (sección 8). Los números de "módulo dueño" son los mapas del atlas. Con la migración 122 (Oportunidades, sin aplicar todavía) se suman 5.

### Empresa, usuarios y acceso

| Tabla | Qué guarda | Módulo dueño | Migración que la crea |
|---|---|---|---|
| `companies` | La empresa: `name`, `logo_url`, `colors`, `notifications`, `currency`, `is_active`, `is_premium`; subtítulo y datos de cobro (`tagline`, `bank_details`); umbral de alto valor (`high_value_threshold`); % de abono para reservar la fecha (`abono_reserva_pct`; las condiciones de la reserva en `condiciones_reserva`, jsonb, migración 252, migración 160); canales de marca para los correos (`whatsapp`, `instagram`, `facebook`, `sitio_web`, `banner_url`); módulos propios (`modulos_propios`); plan y estado (`plan`, `estado_plan`, `prueba_vence`, `plan_cambiado_en`); de dónde llegó el registro (`origen`, `origen_detalle`, mapa 15 §5.5 punto 6); el súper administrador de la empresa (`dueno_user_id`, migración 227, doc 22 §10) | 15 | `0_initial_models.sql` (foto); columnas en 46, 60, 95, 96, 111, 112 y 116 (secciones 12 y 13); la 130 solo suma `cotizar_con_ia` a los módulos propios de la empresa 1 (mapa 01 §5.7) |
| `user_profiles` | Perfil del usuario: `user_id` → `auth.users`, `email`, `full_name`, `role` (CHECK con los 4 cargos), `company_id`; `personaje` y `color` (el que cada uno elige en Mi cuenta, NULL = sin elegir; CHECK de forma en los dos) | 15 | `0_initial_models.sql`; `167_personaje_y_color.sql` |
| `leads` | Prospectos de Eventia desde la landing: nombre, teléfono, correo, empresa, tamaño, ventas; de dónde llegó (`origen`, `origen_detalle`, 116). **No tiene `company_id`** | 15 (super-admin) | `0_initial_models.sql`; la 39 cierra la inserción anónima; la 116 agrega el origen |

### Clientes

| Tabla | Qué guarda | Módulo dueño | Migración que la crea |
|---|---|---|---|
| `clients` | El cliente: `name`, `client_type` (el nombre del tipo, como texto), `notes`. Espejo heredado: `contact_person`, `email`, `phone`; `address` es un dato muerto. | 09 | `0_initial_models.sql` |
| `client_contacts` | Las personas del cliente: `name`, `email`, `phone`, `is_primary`, `portal_token` | 09 | 34; columnas en 35, 36 y 48 |
| `client_types` | Catálogo de tipos de cliente por empresa (`name`, `sort_order`, deducidas del código) | 09 | **ninguna** |
| `razones_sociales` | A quién se le factura, varias por cliente: `rut` (limpio, con CHECK), `razon_social`, `giro`, `direccion`, `comuna`, `ciudad`, `correo_facturacion` (uno o varios, con coma), `referencias_exigidas` (`text[]`, los códigos del SII que exige) y `origen`. `UNIQUE (client_id, rut)`; se va con su cliente (`cascade`) | 09 | 184 |
| `convenio_plantillas` | El convenio de beneficios de cada empresa (una por empresa): texto con `{{variables}}`, beneficios, vigencia y correo de contacto. Sin fila, la empresa no ofrece convenio. RLS sin políticas; `service_role` solo lee | 09 | 211 |
| `convenios` | El convenio de cada cliente (enviado o firmado, en línea o en papel) con la constancia de quién aceptó; el enlace se guarda solo como huella (`token_hash`). Uno vigente por cliente (índice único parcial). `service_role` sin borrar | 09 | 211 |
| `client_documents` | Documentos que cuelgan del cliente (el convenio firmado llega solo). `service_role` lee, agrega y borra, sin editar | 09 | 211 |

## 40. Migración 210: el historial de tipo de una persona (17-11-2026)

**Qué hace.** Crea `historial_de_tipo`: cada cambio de planta a freelance (o al revés) de una persona, con `kind` (el tipo nuevo), `anterior` (el que regía justo antes; CHECK `kind <> anterior`), `desde` (`date`, pasado o futuro), quién lo registró (`registrado_por` uuid, `registrado_por_nombre` de 1 a 120) y cuándo (`registrado_en`). `company_id` y `person_id` con cascada; índice por `(company_id, person_id, desde)`. RLS encendida, cerrada a `anon` y `authenticated`; `service_role` solo `SELECT` e `INSERT` (lo registrado no se reescribe). Idempotente.

**Por qué.** Felipe, 17-11-2026: *"la ventana desde desarrollemos en el laboratorio"*. Sofía pasó a planta el 01-11 y se registró después; el cambio de tipo regía desde el día en que se guardaba. Doc 10 §12; mapa 07 §5.7.

**Cómo se lee.** El tipo de un día se deriva de la tabla (el último cambio con `desde` <= ese día; antes del primero, su `anterior`). `people.default_kind` queda como el tipo de hoy: el motor lo deriva al leer a una persona y lo pone al día en la base al abrir la sábana (`ponerAlDia`). Sin reloj.

**Ojo con el orden del motor:** se aplica antes de subir el motor que la escribe. El motor nuevo **aguanta** que la tabla todavía no exista: lee el historial como vacío (`PeopleRepository.historialDeTipo`, códigos `42P01` y `PGRST205`) y todo sigue como antes; lo único que falla sin ella es registrar un cambio.

**Estado.** Escrita el 17-11-2026 en la rama `feature/personas-desde`. Sin aplicar.

## 39. Migración 209: los gastos de la caja de recepción (17-11-2026)

**Qué hace.** Cambia el check de `retiros_de_caja.tipo` para admitir también `gasto` (plata que sale de la caja para pagar algo, como un taxi; el motivo dice en qué se gastó). Borra el check de la 208 y lo vuelve a crear con los tres valores. RLS y permisos sin cambios. Idempotente.

**Por qué.** Felipe, 17-11-2026: *"en movimientos de turno, anotar movimiento debería poder ingresarse algún gasto … ejemplo pago taxi"*. Doc 19 §9.56.

**Ojo con el orden del motor:** se aplica antes de subir el motor que anota gastos (si no, el insert choca con el check). El motor de antes sigue andando: lee como retiro todo lo que no es ingreso.

**Estado.** Escrita el 17-11-2026 en la rama `feature/caja-gastos`. Sin aplicar.

## 38. Migración 208: los ingresos de la caja de recepción (16-11-2026)

**Qué hace.** `retiros_de_caja.tipo` (`retiro` o `ingreso`, `not null default 'retiro'`: lo ya anotado queda como retiro) y `retiros_de_caja.creado_por_nombre` (el nombre del perfil de quien lo anotó, desde ahora y para los dos tipos; nulo en las filas de antes, de 1 a 60). La tabla no se renombra. RLS y permisos sin cambios (el motor solo lee e inserta). Idempotente.

**Por qué.** Felipe, 16-11-2026: *"esto debería ser retiros y abonos, en caso que mande dinero, o sencillo"*; los ingresos, *"solo lo que yo o camila mandamos"*. Un ingreso no es venta: solo suma al efectivo esperado del cierre. Doc 19 §9.51.

**Ojo con el orden del motor:** se aplica antes de subir el motor (el motor nuevo lee y escribe las dos columnas). El motor de antes sigue andando con ellas, pero lee todas las filas como retiros: si se vuelve a él después de anotar un ingreso, ese ingreso se restaría.

**Estado.** Escrita el 16-11-2026 en la rama `feature/caja-movimientos`. Sin aplicar.

## 37. Migración 207: las pulseras de recepción (16-11-2026)

**Qué hace.** `tarifario_de_boletas.usa_pulsera` (el interruptor «Usa pulsera», prendido la primera vez en los ítems cuyo nombre dice «ticket», solo si la empresa no tenía ninguno prendido), la tabla `entregas_de_pulseras` (`company_id` con cascada, `cantidad` de 1 a 100.000, `para` = `recepcion`, quién y cuándo; cerrada a `anon` y `authenticated`, el motor solo lee e inserta) y `turnos_de_caja.pulseras_contadas` (nulo en los cierres de antes y en las empresas sin pulseras: nulo no es cero).

**Por qué.** Felipe, 16-11-2026: *"llevar un control de stock para saber que lo que se ha vendido es lo que se ha cobrado"*. Doc 19 §9.49.

**Ojo con el orden del motor:** el tarifario del motor pide `usa_pulsera`: se aplica antes de subir el motor.

**Estado.** Escrita el 16-11-2026 en la rama `feature/pulseras`. Sin aplicar.

### Facturación electrónica (migraciones 184, 187 y 191; en producción desde el 07-11-2026)

| Tabla | Qué guarda | Módulo dueño | Migración que la crea |
|---|---|---|---|
| `ordenes_de_compra` | Las OC de cada evento: `numero` (hasta 18, lo que admite la referencia del SII), `fecha`, a nombre de quién viene (`rut` y `razon_social`, como los imprime la OC: la factura va a ese RUT), `comprador` (`jsonb`: giro, dirección, comuna y ciudad como los leyó BelIA, para la primera factura a un RUT nuevo), `descripcion`, `neto`, `iva`, `total`, `origen` (`manual`, `mercado_publico` o `pdf`), el PDF de Documentos (`documento_id`, `set null`) y quién la creó. Única por empresa, cotización y N°. Se va con su cotización (`cascade`) | doc 19 | 184 |
| `tarifario_de_boletas` | Lo que recepción boletea suelto: cabañas, ticket diario, tinaja… (`nombre` hasta 60, `precio` con IVA, `unidad`, `activo`, `orden`; desde la 207, `usa_pulsera`, doc 19 §9.49). Aparte del catálogo del cotizador (D3, Felipe 04-11: *"tarifario aparte puede ser cabañas, ticket diario, otros"*) | doc 19 | 187 |
| `entregas_de_pulseras` | Las pulseras que se le pasan a recepción (`cantidad`, `para` = `recepcion`, `entregada_por`, `entregada_por_nombre`, `created_at`); con `turnos_de_caja.pulseras_contadas`, la cuenta de las pulseras | doc 19 §9.49 | 207 |
| `retiros_de_caja` | Los movimientos de efectivo de un turno de la caja de recepción (`turno_id`, `monto` > 0, `motivo` de 1 a 120, `creado_por`, `created_at`); desde la 208, `tipo` (`retiro` o `ingreso`, la plata que mandan el dueño o la administradora; desde la 209, también `gasto`) y `creado_por_nombre`; desde la 250 (doc 19 §9.86), `medio` (de un ingreso), `despues_del_cierre`, `pago_grupo` (el pago de un evento, una sola vez), `cambios` y `anulado_en` con quién (lo quitado conserva su fila) | doc 19 §9.43, §9.51 y §9.56 | 199 |
| `cobros_por_boletear` | El total que deja el administrador para boletear (`descripcion` hasta 55, `total` con IVA), desde un evento (`quotation_id`, cascada) o suelto, con quién lo dejó (`creado_por`, `creado_por_nombre`) | doc 19 | 187 |
| `cobros_por_boletear_lineas` | Cómo lo reparte recepción: una por cabaña (`cabana` hasta 22, la escribe ella), `monto`, `correo` del huésped y `documento_id`, su boleta (sin cascada; única) | doc 19 | 187 |
| `cobros_por_boletear_cambios` | E3: quién cambió qué (`que`, `antes`, `despues`, `usuario`, `nombre`). `service_role` solo `SELECT` e `INSERT`: lo anotado no se reescribe | doc 19 | 187 |
| `documentos_tributarios` | Cada boleta, factura y nota: `tipo` (33, 34, 39, 41, 56, 61), `ambiente` (`simulado`, `prueba`, `produccion`), `folio`, `estado` (`borrador`, `enviando`, `emitido`, `por_confirmar`, `rechazado`), `clave_emision` única, el receptor, el detalle y las referencias como se mandaron, los montos, la cotización y la OC, el `porcentaje`, la cadena (`modifica_id` y `codigo_referencia`), el archivo enviado y la respuesta, el PDF y quién lo emitió. **No se borra**: sin cascada y sin `DELETE` para el motor | doc 19 | 184 |
| `eventos_facturados_fuera` | Los eventos marcados con «Ya está facturado» en «Por facturar» (`quotation_id` llave y cascada, `company_id`, quién lo marcó: `marcado_por` y `marcado_por_nombre`, `created_at`): se facturaron fuera de Eventia y salen de la lista y de la masiva. «Devolver» borra la fila | doc 19 §9.24 | 191 |

### Cotizaciones y negocio

| Tabla | Qué guarda | Módulo dueño | Migración que la crea |
|---|---|---|---|
| `quotations` | Cada requerimiento, cotización y evento: cliente y mandante, fecha y rango, personas y niños, `items` (la foto de los servicios), totales, descuento, propina, estado, sellos de envío, encuesta, provisión, pérdida, cosecha | 01 y 02 | `0_initial_models.sql`; columnas y candados en 6, 15, 17, 26, 27, 32, 33, 37, 38, 47 (borrada en 58), 48, 51, 61, 62, 63, 64, 66 y 128 (`comentario_interno`, las notas del equipo que nunca salen al cliente; mapa 01, regla 31) |
| `company_quotation_counters` | Último número de cotización entregado, por empresa | 01 | 38 |
| `quotation_followups` | Bitácora comercial: nota, autor con nombre congelado, `tipo`, próximo contacto y cuándo se cumplió | 02 | 59; 65 |
| `choques_de_fecha` | La revisión de cada tope de calendario entre una cotización viva y una aceptada (`puede_seguir`; `gestionar` quedó solo de la prueba del laboratorio), las fechas de las dos al decidir, la línea de la bitácora y quién (id de la sesión, sin llave). El choque se calcula; solo se guarda lo decidido | 02 | 143 |
| `seguimientos_con_ia` | Cada borrador que dejó «✉ Generar seguimiento»: buzón, modo, identificador inmutable de Outlook, hilo, enlace, ángulo, estado (borrador, enviado, descartado), cuándo salió, cuándo se miró por última vez, quién (id de la sesión, sin llave) y cuándo | 01 | 141; 142 |
| `asistente_uso` | Cada respuesta de Evia (doc 20): el mes en Chile (AAAA-MM), el modelo, los tokens con la caché aparte, lo que costó, los segundos, las herramientas que usó, la ruta de la pantalla y si falló. No guarda la pregunta. De ahí sale el tope mensual. Quién (id de la sesión, sin llave) | 20 (doc) | 180 |
| `uso_de_ia` | Lo que gasta la IA donde antes no quedaba anotado (01-12-2026; Felipe: *"sí, medirlo"*): una fila por cada vez que «✨ Crear con IA» (`crear_cotizacion`), «✉ Generar seguimiento» (`seguimiento`) o los correos que prepara BelIA (`envio_belia`, `seguimiento_belia`) le preguntan a la IA, y desde el 10-12-2026 (EN EL LABORATORIO) BelIA cuando lee un comprobante de pago (`leer_comprobante`) y, desde el 22-12-2026 (EN EL LABORATORIO), cuando sugiere la respuesta a un cliente (`atender_cliente`, con cupo propio que suma la función `gasto_de_ia`, 261). La función, el modelo, la cotización, los tokens con la caché aparte, el costo en US$ y los segundos; no guarda ni la pregunta ni la respuesta. La escribe `UsoDeIaService.anotar` (`api-rest/src/uso-de-ia/`, módulo global, los servicios lo piden con `@Optional`), sin esperar y sin lanzar: si la tabla no está, avisa en el registro. BelIA conversando sigue en `asistente_uso` y Oportunidades en sus tablas. Cerrada a la llave pública. Una función de IA nueva que no tenga dónde anotar su costo, lo anota aquí | 0 | 228 |
| `canales_de_conversacion` | Cada página de Facebook o cuenta de Instagram conectada, con su llave cifrada por el motor (doc 28). El tipo `prueba` no sale a ninguna parte. `solo_para`: las personas que lo ven si es privado. EN EL LABORATORIO | 0 | 256; 258 |
| `conversaciones` | Un chat por persona de afuera y canal: estado, sin leer, lo último y desde cuándo corren las 24 horas de Meta y hasta cuándo está pospuesto. `asignada_a` y `asignada_nombre`: quién está a cargo. `client_id`: el cliente que confirmó una persona. `escribe_*`: quién está respondiendo, por unos segundos. EN EL LABORATORIO | 0 | 256; 257; 259; 260 |
| `mensajes_de_conversacion` | Cada mensaje, con quién lo escribió y si salió o falló. Entra por la función `recibir_mensaje_de_conversacion`, que no repite. EN EL LABORATORIO | 0 | 256 |
| `notas_de_conversacion` | Las notas internas de un chat: texto, quién y cuándo. El cliente nunca las ve: ninguna salida lee esta tabla. EN EL LABORATORIO | 0 | 259 |
| `cierres_de_conversacion` | Cada cierre de un chat con su motivo, quién y cuándo. EN EL LABORATORIO | 0 | 260 |
| `sugerencias_de_conversacion` | Lo que BelIA sugirió responder en un chat, una por mensaje del cliente, y qué hizo el equipo: tal cual, corregida, sin usar, descartada o vencida (doc 28 §18). EN EL LABORATORIO | 0 | 261 |
| `respuestas_guardadas` | Los textos que el equipo inserta con «/» en Conversaciones: atajo (único por empresa, sin distinguir mayúsculas) y texto. EN EL LABORATORIO | 0 | 257 |
| `asistente_propuestas` | Las propuestas de BelIA (doc 20, fase 2): quién la pidió, el resumen, el `antes` (la foto y la plata, el respaldo para deshacer), el `despues` (el parche ya calculado o la nota), la huella de la cotización al proponer y al aplicar, el estado (`pendiente`, `aplicando`, `aplicada`, `deshaciendo`, `deshecha`, `descartada`, `vencida`) y el vencimiento (2 horas). Lo aprobado NO se escribe acá: va por `QuotationsService.update` | 25 | 181 |
| `asistente_conversaciones` | La conversación de cada persona con BelIA (doc 20 §13): una fila por persona y empresa (`company_id` y `usuario_id`, la llave), el cargo con que se conversó, los turnos como los muestra la ventanilla (`turnos`, jsonb, los 30 más nuevos con sus tarjetas) y `updated_at`. Cerrada a la llave pública: solo el motor, con la sesión. Si el cargo no calza o lleva 90 días sin uso, el motor la borra | 25 | 182 (en las dos bases) |
| `event_documents` | Documentos del evento (contratos, órdenes de compra, facturas, otros) con su URL. **No tiene `company_id`** | 02 y 04 | 8 |

### Pagos, reembolsos y portal

| Tabla | Qué guarda | Módulo dueño | Migración que la crea |
|---|---|---|---|
| `payments` | Cuotas del plan de pagos: número, monto, vencimiento, `status` (CHECK: pendiente, pagado, vencido). Sin `company_id` | 03 | `0_initial_models.sql` |
| `payment_transactions` | Abonos reales: monto, medio, fecha, comprobante (`receipt_photo_url`), `created_by` → `auth.users`, `pago_grupo` (uuid: las piezas de un mismo pago repartido en varias cuotas lo comparten; default `gen_random_uuid()`). Sin `company_id` | 03, doc 14 | `0_initial_models.sql`; medios unificados en 102; `pago_grupo` en `118_un_pago_repartido_en_cuotas_es_uno_solo.sql` (lab 07-10-2026; producción 08-10-2026) |
| `refunds` | Reembolsos: monto, pagado, fecha, medio, comprobante y notas (158). Sin `company_id` | 03 | `0_initial_models.sql`; 7; 158 |
| `portal_receipts` | Comprobantes que sube el cliente desde el portal, pendientes hasta que el equipo los confirma | 03 | 49 |
| `fotos_del_plan_de_pagos` | La foto del plan de pagos (cuotas y piezas, jsonb) antes de cada «Ordenar pagos», con quién y cuándo; la más antigua es el plan acordado (doc 14). Solo `select` e `insert` para `service_role`, más `update` de la columna `adicional_cobrado` (241: lo que sobraba y se cobró como adicional, caso 353). EN EL LABORATORIO, no en producción | 03 | 240 y 241 |
| `adicionales_cobrados` | Lo que sobraba al registrar un pago a mano o con BelIA y se cobró como adicional (doc 14, caso 353, sprint 2); la varita lo descuenta. RLS prendido, solo `select` e `insert` para `service_role`. EN EL LABORATORIO, no en producción | 03 | 242 |
| `lecturas_de_comprobantes` | Lo que BelIA leyó de cada comprobante de pago, única por empresa y ruta: la caché de la varita (doc 14, doc 20 §27). EN EL LABORATORIO, no en producción | 03 | 240 |

### Catálogo de servicios

| Tabla | Qué guarda | Módulo dueño | Migración que la crea |
|---|---|---|---|
| `variable_services` | Servicios por persona: código, nombre, precio, `is_active`, `no_cost`; `category` es texto heredado | 05 | `0_initial_models.sql`; 4, 57 |
| `fixed_services` | Servicios fijos: precio, `calculation_type`, costos cacheados `cost_fixed`/`cost_per_person`, `section_id`, `sort_order`, `no_cost` | 05 | `0_initial_models.sql`; 4, 12, 53, 57 |
| `service_categories` | Categorías de los servicios variables, con activo y orden | 05 | 4; 5 |
| `variable_service_categories` | Vínculo servicio ↔ categoría (multicategoría), con orden y sección | 05 | 5; 24 |
| `category_sections` | Secciones de una categoría; a lo más una fija (`is_default`) | 05 | 24; 25 |
| `fixed_service_sections` | Secciones de los servicios fijos | 05 | 53 |
| `service_groups` | Menús guardados | 05 | 1; 2; 119 |
| `service_group_items` | Servicios de un menú, con cantidad | 05 | 1 |
| `service_group_collections` | Paquetes | 05 | 3 |
| `package_groups` | Grupos de paquetes (Full day, Alojamiento…; 12-10-2026) | 05 | 120 |
| `menu_groups` | Grupos de menús guardados por categoría (Nivel 1, Nivel 2…; 12-10-2026) | 05 | 121 |
| `service_group_collection_items` | Menús de un paquete | 05 | 3 |
| `service_group_collection_services` | Servicios variables sueltos de un paquete, con cantidad | 05 | 67 |
| `service_group_collection_fixed_services` | Servicios fijos de un paquete, con cantidad | 05 | 100 |

### Logística, compras e inventario

| Tabla | Qué guarda | Módulo dueño | Migración que la crea |
|---|---|---|---|
| `suppliers` | Proveedores, con persona de contacto | 06 | 10; 29 |
| `supplies` | Insumos: familia de unidad, precio por unidad base, proveedor, merma y formato de compra | 06 | 10; 31 |
| `management_resources` | Recursos de tipo `personal` (desde la 69 son **los cargos**) o `arriendo` (arriendos y servicios externos), con proveedor y precios de lista de referencia | 06 y 07 | 10; 13, 14, 69, 72 |
| `furniture_items` | Mobiliario e inventario: categoría, stock, foto, costo unitario; `preassembled` no tiene migración | 06 | 11; 20, 73 |
| `service_recipe_items` | Receta de un servicio: insumo o mobiliario por persona | 06 | 11 |
| `fixed_service_cost_items` | Costo de un fijo como lista de recursos con cantidad | 06 | 13 |
| `event_supply_provisions` | Compra de cada insumo por evento, con foto de cantidad, costo y proveedor | 06 | 16; 30 |
| `event_resources` | Arriendos y servicios externos de un evento, por día (el personal salió en la 84) | 06 | 17; 18, 70 |
| `event_service_times` | Horario de cada servicio del evento | 06 | 22 |
| `event_kitchen_notes` | Notas de cocina, por día | 06 | 22; 28 |
| `event_day_prints` | Primera impresión de la ficha de cocina de cada día | 06 | 28 |
| `kitchen_checklist_marks` | Checks del retiro de bodega en la app móvil: qué, quién y cuándo | 06 y 16 | 44 |

### Personas

| Tabla | Qué guarda | Módulo dueño | Migración que la crea |
|---|---|---|---|
| `people` | La ficha: RUT, datos bancarios, cargo y planta/freelance por defecto, estado, horario habitual, días libres | 07 | 68; 69, 75, 76, 80 |
| `event_staff` | Una fila por persona y día: de un evento o del restaurante (`quotation_id` NULL), silla vacía (`person_id` NULL), horario, monto, propina y marcas de nómina | 07 y 08 | 71; 74, 77, 82, 84, 88, 89, 90 |
| `historial_de_tipo` | Cada cambio de planta a freelance (o al revés) con el día desde el que rige (`kind`, `anterior`, `desde`), quién y cuándo. El tipo de un día se deriva de acá; solo `SELECT` e `INSERT` | 07 (doc 10 §12) | 210 |
| `staff_sheets` | Ciclo de la ficha de personal del evento: armando → confirmado → trabajado → cerrada | 08 | 77; 79, 86 |
| `tip_pools` | Pozos de propina de un evento o de un día de restaurante | 08 | 77; 79, 83, 87 |
| `person_reviews` | Estrellas y nota por persona y evento | 07 y 08 | 77; 79 |
| `payrolls` | Nóminas (las reabiertas quedan, con `reabierta_at`: migración 268) | 08 | 77 |
| `payroll_people` | Pago de jornada y de propina por persona dentro de una nómina | 08 | 77 |
| `day_notes` | Recados del día, del día completo o de un evento | 07 | 78; 79 |

### Marketing

| Tabla | Qué guarda | Módulo dueño | Migración que la crea |
|---|---|---|---|
| `marketing_contacts` | Contactos importados, etiquetados por audiencia | 10 | 91; 94 |
| `marketing_suppressions` | Bajas y rebotes por empresa, con la campaña de origen | 10 | 91; 94, 98 |
| `marketing_campaigns` | Campañas: contenido, audiencias, estado, programación, banner y WhatsApp propios, sellos | 10 | 91; 92, 93, 99, 101, 103 |
| `marketing_sends` | Un envío por destinatario y campaña, con aperturas, clics, rebotes y reenvío | 10 | 91; 92, 97 |
| `marketing_audiences` | Audiencias guardadas: un filtro con nombre | 10 | 93 |

### Oportunidades (migraciones 122 a 127 y 129, en las dos bases desde el 17-10-2026)

Las `mp_*` son datos públicos de Mercado Público, iguales para todas las empresas: **sin `company_id`, a propósito**. Las `oportunidades*` son de cada empresa.

| Tabla | Qué guarda | Módulo dueño | Migración que la crea |
|---|---|---|---|
| `mp_procesos` | Una fila por licitación (de todo Chile) o compra ágil (de las regiones configuradas): datos, fechas en UTC, productos, adjudicación y el detalle crudo de la API | 24 | 122 |
| `mp_cambios` | Historial: cierre movido y reapertura, con el antes y el después | 24 | 122 |
| `mp_radar_corridas` | Bitácora del radar; su índice único parcial es el candado | 24 | 122 |
| `oportunidades` | La lectura de la IA para cada empresa y lo que la empresa decide; única por empresa y código | 24 | 122 |
| `oportunidades_config` | Por empresa: regiones, comunas cercanas y perfil para la IA | 24 | 122 |
| `mp_historia` | Un día por fila (3 años): qué días de historia ya se revisaron | 24 | 123 (en el laboratorio) |
| `oportunidad_adjuntos` | Las bases y anexos que sube la empresa: de qué oportunidad, nombre original, ruta en el balde privado, tipo, peso, quién y cuándo | 24 | 124 (en el laboratorio) |
| `oportunidad_analisis` | Cada análisis de bases con IA: estado, resultado, archivos leídos y no leídos, modelo, tokens, costo, error, quién y cuándo; uno a la vez por oportunidad | 24 | 125 (en el laboratorio) |
| `oportunidades_oferente` | La empresa como oferente: razón social, RUT, giro, domicilio, representante legal, experiencia, instalaciones y la ruta de la foto de la firma; una fila por empresa | 24 | 126 (sin aplicar) |
| `oportunidades_documentos` | La carpeta de documentos de la empresa con su vencimiento | 24 | 126 (sin aplicar) |
| `oportunidad_validacion` | Cada validación de documentos con IA (misma forma que `oportunidad_analisis`, más el análisis que revisó); una a la vez por oportunidad | 24 | 127 (sin aplicar) |

### Consultas y formularios públicos

| Tabla | Qué guarda | Módulo dueño | Migración que la crea |
|---|---|---|---|
| `consultas` | Consultas del embudo: la persona, tipo de evento, estado, si salió el correo, la hora citada y el cliente al convertir | 11 | 104; 106 |
| `consulta_config` | Texto y brochures del correo automático, por tipo de evento | 11 | 104 |
| `event_types` | Tipos de evento administrables, con su entrada (`cotizacion` o `consulta`) y activo | 11 | 105 |

### Encuestas

| Tabla | Qué guarda | Módulo dueño | Migración que la crea |
|---|---|---|---|
| `customer_satisfaction_survey_templates` | Las preguntas de la encuesta, una fila por empresa | 14 | `0_initial_models.sql` |
| `customer_satisfaction_survey_responses` | Las respuestas, una por cotización (`quotation_id` UNIQUE en la foto). Sin `company_id` | 14 | `0_initial_models.sql` |

### App móvil y avisos

| Tabla | Qué guarda | Módulo dueño | Migración que la crea |
|---|---|---|---|
| `push_devices` | Teléfonos suscritos a Web Push, por usuario | 16 | 45 |
| `notifications` | Registro de avisos ya empujados; `dedupe_key` único evita repetirlos | 12 y 16 | 45 |

## 3. Relaciones principales

El centro es `quotations`. Casi todo lo operativo cuelga de ella, y lo que cuelga sin CASCADE frena el borrado:

```
companies ──< clients ──< client_contacts            (CASCADE al borrar el cliente)
    │            │              ▲
    │            ▼              │ client_contact_id (SET NULL)
    ├──────< quotations ────────┘
    │            │
    │            ├──< payments ──< payment_transactions      NO ACTION: frena el borrado
    │            ├──< refunds, customer_satisfaction_survey_responses   NO ACTION
    │            ├──< portal_receipts, quotation_followups, event_documents        CASCADE
    │            ├──< event_resources, event_supply_provisions, event_service_times,
    │            │    event_kitchen_notes, event_day_prints                         CASCADE
    │            └──< event_staff, staff_sheets, tip_pools, person_reviews, day_notes CASCADE
    └──< user_profiles ── auth.users
```

**Llaves foráneas, por área** (entre paréntesis, qué pasa al borrar el padre):

- **Cotización**: `client_id` → `clients` (sin acción: la base no deja borrar un cliente con cotizaciones); `client_contact_id` → `client_contacts` (SET NULL, 48); `user_id` → `auth.users`. Los cuatro hijos NO ACTION (`payments`, `payment_transactions`, `refunds`, `customer_satisfaction_survey_responses`) los traduce a mensajes `QuotationsRepository.assertDeletable`. Además, `QuotationsService.remove` frena el borrado de un evento `realizada`.
- **Pagos**: `payment_transactions.payment_id` → `payments` (sin acción); `portal_receipts.payment_id` → `payments` (SET NULL); `portal_receipts.client_contact_id` → `client_contacts` (SET NULL).
- **Encuestas**: `customer_satisfaction_survey_responses.template_id` → `customer_satisfaction_survey_templates`.
- **Catálogo**: `variable_service_categories` → `variable_services` y → `service_categories` (CASCADE las dos), `section_id` → `category_sections` (SET NULL); `category_sections.category_id` → `service_categories` (CASCADE); `fixed_services.section_id` → `fixed_service_sections` (SET NULL); `service_group_items` → `service_groups` y → `variable_services` (CASCADE); `service_group_collection_items` → paquete y → `service_groups` (CASCADE); `service_group_collection_services` → paquete y → `variable_services` (CASCADE); `service_group_collection_fixed_services` → paquete y → `fixed_services` (CASCADE).
- **Logística**: `supplies.supplier_id` y `management_resources.supplier_id` → `suppliers` (SET NULL); `service_recipe_items.supply_id` → `supplies` y `furniture_id` → `furniture_items` (CASCADE); `fixed_service_cost_items` → `fixed_services` y → `management_resources` (CASCADE); `event_supply_provisions.supply_id` → `supplies` (CASCADE) y `supplier_id` → `suppliers` (SET NULL); `event_resources.resource_id` → `management_resources` (CASCADE) y `origin_fixed_service_id` → `fixed_services` (SET NULL).
- **Personas**: el cargo es un `management_resources` de tipo `personal` (migración 69). `people.default_role_id` → `management_resources` (SET NULL); `event_staff.person_id` → `people` (**RESTRICT**); `event_staff.role_id` → `management_resources` (SET NULL); `event_staff.tip_pool_id` → `tip_pools`, y `payroll_id` y `tip_payroll_id` → `payrolls` (sin acción las tres); `person_reviews.person_id` y `payroll_people.person_id` → `people`; `payroll_people.payroll_id` → `payrolls` (sin acción).
- **Marketing**: `marketing_sends.campaign_id` → `marketing_campaigns` (CASCADE); `marketing_campaigns.audiencia_id` → `marketing_audiences` (SET NULL).

**Vínculos sin llave foránea** (la base no los protege):

- Por **texto**: `quotations.event_type` ↔ `event_types.name`; `clients.client_type` ↔ `client_types.name`; `consultas.event_type` y `consultas.client_type`; `consulta_config.event_type`; `marketing_campaigns.tipos_cliente` (arreglo de texto).
- Por **código dentro del jsonb**: `quotations.items` guarda el `codigo` del servicio, no su id ("la foto guarda el CÓDIGO, no el id", migración 54).
- Por **id sin llave**: `seguimientos_con_ia.creado_por` (142, como `quotation_followups.author_user_id`); `service_recipe_items.service_id` (apunta a `variable_services` o `fixed_services` según `service_type`); `kitchen_checklist_marks.quotation_id`; `consultas.client_id`; `marketing_suppressions.campaign_id`; `quotations.recontacted_by` (la 62 lo dice); `quotation_followups.author_user_id`; `push_devices.user_id`.
- **`company_id` sin llave** a `companies`: `event_supply_provisions`, `event_resources`, `event_service_times`, `event_kitchen_notes`, `event_day_prints`, `category_sections`, `kitchen_checklist_marks`, `push_devices`, `notifications`, `portal_receipts`, `fixed_service_sections`, `quotation_followups`.
- **Sin `company_id`**: `payments`, `payment_transactions`, `refunds`, `customer_satisfaction_survey_responses`, `event_documents`, `service_group_items`, `service_group_collection_items`, `service_group_collection_services`, `service_group_collection_fixed_services` y `leads`. Salvo `leads`, que es de Eventia y no de una empresa, la pertenencia se verifica a través del padre (comentarios de `event-documents.controller.ts` y de la migración 67).

## 4. Columnas especiales y jsonb

| Tabla y columna | Tipo y forma | Para qué y quién depende | Evidencia |
|---|---|---|---|
| `quotations.items` | jsonb `{ fixed_services: [{codigo, nombre, precio, quantity, categoria, tipo_calculo, precio_por_persona, min_precio, max_precio}], variable_services: [{category, audience, people, items: [{codigo, nombre, precio, quantity, categoria}]}] }`. Hay fotos antiguas con variables al nivel superior | Es la **foto** de lo cotizado. La leen `used_service_codes`, `get_variable_services_usage`, `get_fixed_services_usage`, el recálculo de `utils/money.ts` (que rechaza guardados que no calzan al peso) y la hoja pública | `QuotationItem` en `quotations/entities/quotation.entity.ts`; `MoneySnapshot` y `VariableBox` en `quotations/utils/money.ts`; migraciones 21, 32 y 54 |
| `quotations.provisioned_services` | jsonb: foto de los servicios al provisionar | La escribe `LogisticsRepository` y avisa si el evento cambió después. `QuotationsRepository` la saca de la lista por pesada ("JSON de miles de líneas") | 17; `logistics.repository.ts` |
| `quotations.quotation_number` | bigint, `UNIQUE (company_id, quotation_number)` | Lo entrega la función `next_quotation_number`; `QuotationsService.create` lo inserta explícito | 38; `QuotationsRepository.nextQuotationNumber` |
| `quotations.quotation_status` | texto **sin CHECK**: `solicitada`, `enviada`, `en_negociacion`, `aceptada`, `rechazada`, `cancelada`, `realizada` | Las funciones de análisis tienen escrito `IN ('aceptada','realizada')` | 26 ("texto libre, sin cambio de esquema"); `QuotationStatus` en `quotations/constants/constants.ts` |
| `quotations.tip_percentage` / `tip_amount`; `discount_percentage` / `discount_amount` | numeric | "El porcentaje es la REGLA [...]; el monto es el HECHO": se guardan ambos | 6, 32, 37 |
| `quotations.harvest_status` | texto con CHECK: `revendido`, `en_gestion`, `no_ha_vuelto`, `no_se_repite`, `descartado`, o NULL | NULL = manda la sugerencia automática | 63, 64 |
| `quotations.loss_reason` | texto sin CHECK; la lista de valores está en el COMMENT | Motivo al rechazar o anular | 61 |
| `quotations.sent_at`, `survey_sent_at`, `recontacted_at`, `recontacted_by`, `event_end_date`, `children_count`, `contact_name`, `client_contact_id`, `provisioned_*` | sellos y vínculos | `contact_name` es la foto de texto del mandante, `client_contact_id` el vínculo real | 15, 17, 26, 27, 32, 33, 48, 51, 62 |
| `companies.notifications` | jsonb `{ emails: { <EmailStructure>: boolean }, replyTo? }` | Interruptores de correos y "Responder a" (mapa 12) | `Company` en `companies/entities/company.entity.ts` |
| `companies.colors` / `companies.bank_details` | jsonb `{primary, secondary}` / `{titular, rut, banco, tipo_cuenta, numero, correo_pagos}` | Marca de los correos; datos de cobro para cobranza y portal | `company.entity.ts`; 46 |
| `client_contacts.portal_token` / `is_primary` | texto UNIQUE / boolean con índice único parcial `uniq_primary_contact_per_client` | Enlace secreto del portal del mandante; una sola principal por cliente | 36, 48 |
| `customer_satisfaction_survey_templates.questions` / `responses.answers` | jsonb `[{id, question, type: text/number/boolean, options?}]` / `[{id, answer}]` | Encuesta (mapa 14) | `entities/*.entity.ts` de `customer_satisfaction_survey` |
| `people.rut`, `account_number`, `bank_code`, `status` | texto con CHECK de forma (`^[0-9]{7,8}-[0-9K]$`, `^[0-9]{5,20}$`), código CMF con ceros adelante, estado con CHECK y motivo obligatorio si está bloqueada | `UNIQUE (company_id, rut)` parcial: la regla que corrige el Excel | 68 |
| `people.weekly_schedule` / `days_off` | jsonb `{"0".."6": {in, out, break}}` / integer[] (0 = domingo) | Escalera de horario: el día, luego el día de semana, luego el horario único, luego el estándar | 76, 80 |
| `event_staff.person_id`, `quotation_id`, `day` | pueden ser NULL: silla vacía, restaurante, silla por ubicar | CHECK `event_staff_dia_o_evento` y `event_staff_silla_con_cargo` | 74, 84 |
| `event_staff.tip_amount`, `tip_pool_id`, `payroll_id`, `tip_payroll_id`, `no_tip`, `solo_propina`, `ajuste`, `puesto_en` | marcas | NULL = pendiente de nómina; `ajuste` con CHECK `trabaja`/`descansa`; `puesto_en` ordena las casillas | 77, 82, 88, 89, 90 |
| `tip_pools.porcentajes` | jsonb `[{role_id, pct}]` | Porcentajes del último reparto por puntos | 87; `people/entities/person.entity.ts` |
| `marketing_campaigns.filtro`, `audiencias`; `marketing_audiences.filtro` | jsonb. Filtro = `FiltroSegmento` (`tipos_cliente`, `con_estados`, `evento_desde`, `evento_hasta`, `sin_cotizacion_desde`, `aniversario`, `monto_min`, `tipos_evento`) | La audiencia es una consulta viva; la campaña guarda una foto del filtro | 92, 93, 99; `marketing/segmento.ts` |
| `marketing_contacts.datos` | jsonb | No se encontró quién la escribe en `api-rest/src/marketing` | 91 |
| `consulta_config.brochures` | jsonb `[{nombre, path, bytes}]` | PDF adjuntos del correo del embudo, en el balde privado | 104; `Brochure` en `consultas.repository.ts` |
| `payment_transactions.payment_method` | texto libre | Unificado el 28-08: Transferencia, Tarjeta, Otro | 102 |

## 5. Funciones, triggers, políticas y extensiones

### Funciones

| Función | Qué hace | Quién la llama | Dónde está definida |
|---|---|---|---|
| `next_quotation_number(p_company_id bigint)` | Entrega el número siguiente de forma atómica, autocorregible contra el MAX real. REVOKE a PUBLIC, `anon` y `authenticated` | `QuotationsRepository.nextQuotationNumber` ← `QuotationsService.create` | 38 |
| `used_service_codes(p_company_id bigint)` | Códigos de servicio que aparecen en alguna cotización (apaga el basurero del catálogo) | `rpc` en `services/services.repository.ts` | 54 |
| `reorder_fixed_services(p_company_id, p_section_id, p_ids[])` | Mueve y ordena fijos en un viaje | `rpc` en `services/services.repository.ts` | 55 |
| `reorder_services_in_category(p_company_id, p_category_id, p_ids[])` | Ordena los vínculos dentro de una categoría | `rpc` en `services/services.repository.ts` | 55 |
| 9 funciones de análisis: `get_quotation_status_stats`, `get_event_type_conversion_stats`, `get_event_type_revenue_stats`, `get_revenue_by_client_type`, `get_top_clients_by_revenue`, `get_variable_services_usage`, `get_fixed_services_usage`, `get_top_clients_by_quotations`, `get_recurring_clients` | Cuadros del Dashboard; "venta" = `aceptada` o `realizada` | `AnalyticsService.getCompleteStats` (mapa 13) | **No están en `docs/migrations`**: solo en `db_functions_analytics_23_07.sql`, en la raíz |
| `get_backup_tables()` | Lista las tablas públicas para el respaldo diario (el comentario dice que sale de `pg_tables`) | `BackupCronService.runBackup` | La función, **en ninguna parte del repo**; sus permisos, desde el 11-09-2026 en la migración 109 (lab y prod) |
| `people_touch_updated_at()` y `event_staff_touch_updated_at()` | Funciones de trigger que ponen `updated_at = now()` | triggers de abajo | 68 y 71 |

Todas las funciones de negocio filtran la empresa **por dentro** (`company_id = p_company_id`) y se llaman con la llave de servicio.

**Ojo con las funciones nuevas.** La migración 108 (11-09-2026) solo revocó los privilegios por defecto sobre TABLAS y SECUENCIAS de `anon`/`authenticated`; no tocó funciones. Medido el 11-09 en `get_backup_tables()`: una función `SECURITY DEFINER` nace con `EXECUTE` para PUBLIC (que incluye a `anon`) a menos que su propia migración lo revoque a mano, como hace ahora la 109. Toda función nueva que se escriba debe repetir ese candado en su propio archivo.

### Triggers

- `people_touch_updated_at_trg` (BEFORE UPDATE en `people`, migración 68) y `event_staff_touch_updated_at_trg` (BEFORE UPDATE en `event_staff`, migración 71). No hay otros en las migraciones.
- `quotations`, `clients`, `payments` y `user_profiles` tienen `updated_at`, pero ninguna migración les pone trigger y un grep de `updated_at:` en `api-rest/src` da 11 coincidencias en 8 archivos, casi todas la declaración de tipo (`updated_at: Date`) en entidades; la única asignación real de un valor es la de `QuotationFollowupsService`. Aun así, `HoyController` usa `quotations.updated_at` para medir cuánto lleva enviada una cotización, y la migración 51 rellenó `sent_at` desde ese dato (pregunta abierta).

### Permisos, RLS y políticas

- **El modelo**: la llave de servicio del motor pasa por encima de RLS. Las migraciones 40 y 41 cerraron la entrada directa desde el navegador: la 40 borró las políticas `app_authenticated` de todas las tablas públicas y revocó todo a `authenticated`; la 41 revocó `anon` en `companies` y `company_quotation_counters` y borró toda política de `anon`.
- **La "Fase 0" de RLS** creó esas políticas y la `public_insert_leads`, que la 39 borra. No tiene archivo en `docs/migrations`: la mencionan la 39, la reversa de la 40, la 49 y la 53.

**11-09-2026 — las 12 tablas que nacieron abiertas (migración 107, lab y prod).** Medido ese día en producción (proyecto `yxezscjznhlnxxdmuvoq`): `portal_receipts`, `fixed_service_sections`, `quotation_followups`, `marketing_contacts`, `marketing_suppressions`, `marketing_campaigns`, `marketing_sends`, `marketing_audiences`, `service_group_collection_fixed_services`, `consultas`, `consulta_config` y `event_types` tenían la seguridad de fila **APAGADA** y los roles `anon`/`authenticated` con permisos **completos** (SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER). La llave `anon` viaja dentro del bundle de `www.eventi-app.com`, así que cualquiera que la sacara de la web podía leer, modificar, borrar o vaciar estas tablas por la API REST, saltándose el motor entero. Comprobado desde afuera con la llave real del sitio, solo contando filas: 2.150 `marketing_contacts`, 3.501 `marketing_sends`, 203 `quotation_followups` y 224 `marketing_suppressions`. La 107 revoca todo a `anon`/`authenticated` en las 12 y les enciende `ENABLE ROW LEVEL SECURITY` sin políticas — mismo patrón que la 68 con `people`. Se corrió en el laboratorio y en producción (en el lab el `REVOKE` no tenía nada que quitar; sirvió como ensayo de que encender RLS no rompe el motor). Verificado tras aplicar: las 12 responden 401 a la llave pública, el motor no se reinició, los relojes siguieron en 200 y el asesor de seguridad de Supabase bajó de 12 a 0 errores `rls_disabled_in_public`.

**Causa raíz — el grifo de `pg_default_acl` (migración 108, solo prod).** Las 12 nacieron abiertas porque el esquema `public` guarda una entrada de "permisos por defecto": toda tabla NUEVA creada por el rol `postgres` heredaba automáticamente permisos completos para `anon` y `authenticated` (`ALTER DEFAULT PRIVILEGES`, no algo que un `GRANT` puntual corrija). Las migraciones 40 y 41 (28-07) solo limpiaron las tablas que existían **ese día**; nunca tocaron el grifo, así que cada tabla creada después volvía a nacer abierta. El laboratorio (`uonjtbyoxawxvhuikbgx`) nunca tuvo esta entrada — por eso allá las mismas 12 tablas existen sin ningún permiso para `anon`/`authenticated`, y el lab lleva meses funcionando así. La 108 corre `ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES/SEQUENCES FROM anon, authenticated`: de ahora en adelante una tabla nueva nace sin permisos públicos. No toca ninguna tabla existente ni las secuencias o funciones.

**Candado a `get_backup_tables()` (migración 109, lab y prod).** La función es `SECURITY DEFINER` (corre con los poderes de su dueño, `postgres`) y su lista de permisos tenía `EXECUTE` para PUBLIC (el `=X` sin nombre delante): cualquiera podía llamarla por `/rest/v1/rpc/get_backup_tables` con la llave `anon` y recibir el nombre de todas las tablas de `public` — no entrega datos, pero sí el plano de la base. La función **no es decorativa**: `BackupCronService.runBackup` la llama por RPC una vez al día para armar el respaldo (`api-rest/src/backup/backup-cron.service.ts`). La 109 revoca `EXECUTE` de PUBLIC y de `anon`/`authenticated`, y además **confirma** el `GRANT` a `service_role` — un cinturón para que el motor no se quede sin respaldo por el mismo movimiento que cierra la función.

**Qué queda abierto tras la 107-109**:
- **El grifo de `supabase_admin`.** `pg_default_acl` tiene una SEGUNDA entrada de permisos por defecto, a nombre de ese rol de plataforma, que la 108 no puede tocar desde acá. En la práctica está cerrado porque todas las tablas de la casa las crea `postgres`, pero una tabla creada como `supabase_admin` nacería abierta otra vez.
- **Las funciones nuevas.** La 108 solo cerró el grifo de TABLAS y SECUENCIAS; una función nueva sigue naciendo con `EXECUTE` para `anon` a menos que su propia migración lo revoque a mano (ver "Funciones" más arriba).
- **Los permisos viejos de `anon`** en las tablas de las migraciones 8, 10, 11, 13 y 34 (ver más abajo y la contradicción 7 de la sección 9): la 108 cierra el grifo hacia ADELANTE, no repara retroactivamente ninguna tabla de antes del 11-09-2026 que no sea una de las 12 de la 107.

**Ojo — `rutina_gym_state`.** Es la app personal de Felipe (rutina de gimnasio), entra con la llave `anon` desde su iPhone, tiene RLS con una política propia y quedó **intacta** por las tres migraciones: ninguna la nombra, y las tres listan sus tablas explícitas en vez de `ALL TABLES IN SCHEMA public`. Cualquier cierre futuro de tablas abiertas tiene que seguir excluyéndola a mano y evitar `ALL TABLES IN SCHEMA`.

**Ojo — `get_backup_tables()` sostiene el respaldo diario.** `BackupCronService.runBackup` la llama por RPC para el respaldo de las 7 AM (medido: 1 llamada al día, agente `node`, el motor). Si alguna vez alguien le revoca el permiso a `service_role` pensando que "ya se cerró", el respaldo se detiene y solo queda una línea en el log — nadie se entera. La función sigue sin estar versionada en `docs/migrations` (se creó fuera del repo); la 109 deja registrados al menos sus permisos.

- **Tablas con `ENABLE ROW LEVEL SECURITY` en su migración**: `company_quotation_counters` (38), `kitchen_checklist_marks` (44), `push_devices` y `notifications` (45), `service_group_collection_services` (67), `people` (68), `event_staff` (71), `staff_sheets`, `tip_pools`, `person_reviews`, `payrolls` y `payroll_people` (77), `day_notes` (78), y desde el 11-09-2026 las 12 de la 107: `portal_receipts`, `fixed_service_sections`, `quotation_followups`, `marketing_contacts`, `marketing_suppressions`, `marketing_campaigns`, `marketing_sends`, `marketing_audiences`, `service_group_collection_fixed_services`, `consultas`, `consulta_config` y `event_types`. Para las demás, el estado de RLS no consta en el repo.
- **Permisos antiguos a `anon` y `authenticated`**: 8 (`event_documents`), 10 (`suppliers`, `supplies`, `management_resources`), 11 (`furniture_items`, `service_recipe_items`), 13 (`fixed_service_cost_items`) y 34 (`client_contacts` y su secuencia). La 40 los quitó para `authenticated`; para `anon`, ninguna migración los revoca, ni siquiera la 107/108 (que solo tocan las 12 tablas medidas el 11-09 y el grifo hacia adelante).
- **`GRANT` a `service_role` en su propia migración (tablas nuevas)**: sí en 44, 45, 49, 53, 54, 55, 59, 68, 71, 77, 78, 91, 93, 97 a 101, 104 y 105. **No** en la 67 (`service_group_collection_services`), que solo enciende RLS. La 109 hace lo mismo para una función, no una tabla: confirma el `EXECUTE` de `service_role` sobre `get_backup_tables()`.

### Storage (archivos)

| Balde | Público | Qué guarda | Migración |
|---|---|---|---|
| `payment-receipts` (`BUCKET_PRIVADO` en `storage/storage.service.ts`) | **No**, desde la 42: se ve con enlace firmado que entrega el motor | Bajo `c<empresa>/`: `portal-receipts/`, `payment-receipts/`, `refund-receipts/`, `event-documents/`, `consulta-brochures/` y `client-documents/` (doc 24; ahí también guarda el motor el convenio firmado en PDF, `StorageService.guardarDelMotor`). Hay rutas viejas sin prefijo, que `verificarDueno` resuelve leyendo la cotización | 9 (lo crea público); 42 (lo cierra) |
| `furniture-photos` | Sí | Fotos del mobiliario | 20 |
| `company-logos` | Sí | Logo, banner de la empresa y banners de campaña | **Ninguna**. Sus políticas `cl_*` solo aparecen para borrarlas (42) y recrearlas (reversa de la 42) |
| `backups` | Privado según `BackupCronService` | `eventia_YYYY-MM-DD.json.gz` con todas las tablas públicas; se guardan 30 días | **Ninguna** |

La 42 borró las 12 políticas de `storage.objects`: el navegador ya no escribe ni lee baldes directo.

### Extensiones

- **`pg_cron` y `pg_net` no aparecen** en ninguna migración, ni en el código, ni en los documentos (grep de `pg_cron`, `pg_net`, `cron.schedule` y `net.http`). Tampoco hay ningún `CREATE EXTENSION`.
- Los relojes viven en el motor con `@Cron` de NestJS y corren solo en producción (mapas 16 y 19): `consultas-cron.service.ts` y `marketing-cron.service.ts` cada minuto; `payments-cron.service.ts` (dos a las 11:00) y `PaymentsService` (01:00); `MovilService` cada 30 minutos; `quotations-cron.service.ts` diario y los lunes a las 11:00; `backup-cron.service.ts` a las 07:00 UTC.
- Se usa `gen_random_uuid()` (0, 47, 48, 50) y el esquema `auth.users` de Supabase Auth (`user_profiles`, `quotations.user_id`, `payment_transactions.created_by`).

### Candados únicos que sostienen los `upsert` del motor

`event_service_times (quotation_id, service_name)`, `event_day_prints (quotation_id, day)`, `event_supply_provisions (quotation_id, supply_id)`, `staff_sheets (company_id, quotation_id)`, `payroll_people (payroll_id, person_id)`, `kitchen_checklist_marks (quotation_id, clave)`, `push_devices (endpoint)`, `consulta_config (company_id, event_type)` como llave primaria, `marketing_contacts (company_id, audiencia, email)` y `marketing_suppressions (company_id, email)` (94), y `service_categories (company_id, name)` (4). Otros candados de negocio: `tip_pools_uno_por_evento` y `tip_pools_uno_por_dia` (83); `event_staff_evento_persona_dia_uniq` (71) y `event_staff_restaurante_persona_dia_uniq` (74); `management_resources_company_tipo_nombre_uniq` (69); `category_sections_one_default` (25); `marketing_sends_una_vez` (91). Desde la 122 (sin aplicar): `mp_procesos (codigo)` como llave primaria, `oportunidades (company_id, codigo)` y el índice único parcial `mp_radar_una_corriendo`, que es el candado del radar. La 66 agrega seis índices de rendimiento sobre `quotations`, `payments`, `payment_transactions`, `event_documents` y `clients`.

## 6. Quién lee y quién escribe cada tabla

Base: grep de `.from('<tabla>')` (con la operación que sigue) y de `.rpc(` en `api-rest/src`, más las tablas embebidas en los `select`. "Módulo" es la carpeta de `api-rest/src`; entre paréntesis va el archivo cuando no es el repositorio. **La app (`frontend/src`) no lee ni escribe ninguna tabla**: todo pasa por los endpoints del motor.

Tres accesos cubren a todas las tablas o cruzan módulos:

- `backup` lee **todas** las tablas públicas cada día (`BackupCronService`).
- Hay módulos que escriben a través del servicio o repositorio de otro. Por ejemplo, `ConsultasService.convertir` crea clientes y personas con `ClientsService.create` y `ClientContactsRepository.create` (mapa 09), y `AnalyticsService` usa `ClientsService` y `QuotationsService`.
- Se marcan en negrita las tablas que escriben directo dos o más módulos.

| Tabla | Escriben | Leen |
|---|---|---|
| **`quotations`** | `quotations` (crea, edita, borra); `logistics` (`provisioned_at`, `provisioned_cost`, `provisioned_people`, `provisioned_services`) | `quotations` (también `event-documents.controller.ts`), `analytics` (`hoy.controller.ts` y las 9 funciones SQL), `clients`, `consultas` (`event-types.repository.ts`), `logistics`, `marketing`, `movil` (`movil.service.ts`), `people`, `quotation-followups`, `services` (y `used_service_codes`), `storage` (`storage.service.ts`), `super-admin`; embebida desde `payments`, `refunds`, `customer_satisfaction_survey`, `people` y `portal-receipts.controller.ts` |
| `company_quotation_counters` | `quotations`, solo a través de `next_quotation_number` | la misma función |
| **`companies`** | `companies` (insert, update); `plans` (`confirmPlan`: `is_premium`); `super-admin` (insert, update) | `companies`, `super-admin`; embebida desde `users` y `quotations` (portal) |
| `user_profiles` | `users` | `users`, `super-admin` |
| `leads` | `super-admin` | `super-admin` |
| `clients` | `clients` | `clients`, `marketing`, funciones SQL de análisis; embebida desde `quotations`, `payments`, `refunds`, `logistics`, `movil`, `people`, `customer_satisfaction_survey` y `portal-receipts.controller.ts` |
| `client_contacts` | `clients` (`client-contacts.controller.ts`, que contiene `ClientContactsRepository`) | `clients`, `marketing`, `quotations`; embebida desde `clients` y `portal-receipts.controller.ts` |
| `client_types` | `clients` | `clients` |
| `quotation_followups` | `quotation-followups` (también las líneas de BelIA, `crearComoBelia` y `crearComoBeliaAPedidoDe`: todo lo que escribe la IA de Eventia desde el 04-11; `crearComoAsistente` ya no la usa el motor: «Asistente» queda para las rutinas de correo de la empresa) | `quotation-followups`, `quotations` (`seguimiento/seguimiento.repository.ts`: la bitácora y los compromisos abiertos) |
| `seguimientos_con_ia` | `quotations` (`seguimiento/seguimiento.repository.ts`) | `quotations` (el mismo) |
| `choques_de_fecha` | `quotations` (`choques/choques.repository.ts`) | `quotations` (el mismo) |
| `event_documents` | `quotations` (`event-documents.controller.ts`) | `quotations` (`event-documents.controller.ts`) |
| `payments` | `payments` | `payments`, `analytics` (`hoy.controller.ts`), `clients`, `movil`, `quotations` (`assertDeletable`); embebida desde `portal-receipts.controller.ts` |
| `payment_transactions` | `payments` | `payments`, `analytics` (`hoy.controller.ts`), `quotations` (`assertDeletable`); embebida desde `movil` |
| `refunds` | `refunds` | `refunds`, `quotations` (`assertDeletable`) |
| `portal_receipts` | `quotations` (`portal-receipts.controller.ts`) | el mismo |
| `customer_satisfaction_survey_templates` | `customer_satisfaction_survey` | `customer_satisfaction_survey` |
| `customer_satisfaction_survey_responses` | `customer_satisfaction_survey` | `customer_satisfaction_survey`, `clients`, `quotations` |
| `variable_services` | `services` (también `upsert` masivo) | `services`, `logistics`; embebida desde `service-groups` y `service-group-collections` |
| **`fixed_services`** | `services` (y `reorder_fixed_services`); `logistics` (`update` de costos) | `services`, `logistics` |
| `service_categories` | `services` | `services` (también `sections.controller.ts`), `quotations` |
| `variable_service_categories` | `services` (`services.repository.ts`, `sections.controller.ts`, `reorder_services_in_category`) | `services`, `quotations` |
| `category_sections` | `services` (`sections.controller.ts`) | `services`, `quotations` |
| `fixed_service_sections` | `services` | `services` |
| `service_groups` | `service-groups` | `service-groups`; embebida desde `services` y `service-group-collections` |
| `service_group_items` | `service-groups` (insert; se borran en cascada) | `services`; embebida desde `service-groups` |
| `service_group_collections` | `service-group-collections` | `service-group-collections` |
| `package_groups` | `service-group-collections` (grupos de paquetes, 12-10-2026) | `service-group-collections` |
| `menu_groups` | `service-groups` (grupos de menús, 12-10-2026) | `service-groups` |
| `service_group_collection_items`, `service_group_collection_services`, `service_group_collection_fixed_services` | `service-group-collections` (insert; se borran en cascada) | embebidas desde `service-group-collections` |
| `suppliers`, `supplies`, `furniture_items`, `service_recipe_items`, `fixed_service_cost_items`, `event_supply_provisions`, `event_resources`, `event_service_times`, `event_kitchen_notes`, `event_day_prints` | `logistics` | `logistics` |
| **`management_resources`** | `logistics` (catálogo de recursos); `people` (cargos: insert, update) | `logistics`, `people` (también embebida desde `event_staff` y `people`) |
| `kitchen_checklist_marks` | `movil` (`upsert`, delete) | `movil` |
| `people`, `event_staff`, `staff_sheets`, `tip_pools`, `person_reviews`, `payrolls`, `payroll_people`, `day_notes` | `people` | `people` |
| `marketing_contacts`, `marketing_suppressions`, `marketing_campaigns`, `marketing_sends`, `marketing_audiences` | `marketing` | `marketing` |
| `mp_procesos`, `mp_cambios`, `mp_radar_corridas`, `oportunidades`, `oportunidades_config` (122) | `oportunidades` | `oportunidades` |
| `consultas` | `consultas` | `consultas` (también `event-types.repository.ts`), `clients` (`removeType`) |
| `consulta_config` | `consultas` (`upsert`) | `consultas` |
| `event_types` | `consultas` (`event-types.repository.ts`) | el mismo |
| `push_devices` | `movil` | `movil` |
| `notifications` | `movil` (solo insert; la clave repetida se salta) | nadie |

## 7. Zonas de riesgo

1. **Si creas** una tabla nueva sin `GRANT ALL ... TO service_role` y sin permiso sobre su secuencia, **se afecta** toda pantalla que la use, **porque** las tablas creadas por SQL directo no heredan permisos: el motor recibe `42501 permission denied` y la pantalla queda cargando. Pasó al menos cuatro veces (14-08 con `people`, 25-08 con marketing, 30-07 y 05-09 en el laboratorio). Evidencia: comentarios de las migraciones 49, 59, 68, 71, 91 y 104.
2. **Si agregas** una tabla que apunte a `quotations` sin `ON DELETE CASCADE`, **se afecta** el borrado de cotizaciones, **porque** la base lo bloquea con un error crudo que la pantalla muestra como "vuelve a intentarlo". Hay que ponerle CASCADE o sumarla a `assertDeletable`. Evidencia: migración 79; comentario de `QuotationsRepository.assertDeletable` ("OJO SI SE AGREGA OTRA TABLA...").
3. **Si cambias** la forma de `quotations.items`, **se afectan** el basurero del catálogo (`used_service_codes`), dos cuadros del Dashboard (`get_variable_services_usage`, `get_fixed_services_usage`), el recálculo que valida cada guardado (`utils/money.ts`) y las cotizaciones históricas, **porque** todos leen las llaves `fixed_services`, `variable_services`, `items`, `codigo` y `nombre` por nombre, y las fotos viejas no se reescriben. Evidencia: 54, `db_functions_analytics_23_07.sql`, `money.ts`, comentario de la 21.
4. **Si agregas o renombras** un estado de cotización, **se afectan** el Dashboard y los rellenos, **porque** `quotation_status` no tiene CHECK (la base no avisa) y las funciones de análisis tienen escrito `IN ('aceptada','realizada')`. Evidencia: 26; cabecera de `db_functions_analytics_23_07.sql`; `QuotationStatus`.
5. **Si renombras** un tipo de evento o de cliente, **se afectan** las cotizaciones, clientes, consultas y campañas que lo guardan, **porque** el vínculo es por texto y no por id. Además, la foto inicial muestra CHECK con listas fijas en `quotations.event_type` y `clients.client_type`, que ninguna migración quita. Evidencia: `0_initial_models.sql`; 105; doc 12 ("renombrar NO existe en v1"); mapas 01, 09 y 11.
6. **Si consultas** una tabla sin `company_id` (`payments`, `payment_transactions`, `refunds`, `event_documents`, respuestas de encuesta, piezas de menús y paquetes), **se afecta** la separación entre empresas, **porque** con la llave de servicio nada filtra por uno: hay que amarrar por el padre (`quotations!inner(company_id)`). Evidencia: `CLAUDE.md`; `event-documents.controller.ts`; comentario de la 67.
7. **Si escribes** una función SQL nueva, **se afecta** la separación entre empresas, **porque** se llama con la llave de servicio y el único filtro es el `company_id = p_company_id` escrito dentro de la función. Evidencia: 54, 55, `db_functions_analytics_23_07.sql`; mapa 13.
8. **Si aplicas** una migración en el orden equivocado respecto del despliegue, **se afectan** los guardados o los formularios, **porque** el motor rechaza campos que no conoce (`forbidNonWhitelisted`) y el código escribe columnas que tienen que existir. Evidencia: cabeceras de 37, 38 y 39; `docs/pendiente-despliegue.md`.
9. **Si tocas** los índices únicos de marketing o dejas de guardar los correos en minúsculas, **se afectan** la importación de contactos y las bajas, **porque** el `upsert` declara el conflicto por columnas y Postgres no reconoce un índice por fórmula (`42P10`). Evidencia: 94.
10. **Si tocas** las unicidades y CHECK de `event_staff` o `tip_pools`, **se afectan** la planificación, la ficha y la nómina, **porque** de ellos depende que no haya pozos invisibles que traben el cierre, ni la misma persona dos veces el mismo día. Evidencia: 71, 74, 83, 84.
11. **Si haces** público el balde `payment-receipts` o recreas políticas en `storage.objects`, **se afectan** los comprobantes, documentos y brochures de **todas** las empresas, **porque** viven juntos en ese balde y solo el motor verifica al dueño (`verificarDueno`). Evidencia: 42; `storage.service.ts`.
12. **Si agregas** una tabla con datos sensibles, **se afecta** el respaldo, **porque** `get_backup_tables()` la mete sola al JSON diario del balde `backups`, que ya lleva RUT y cuentas bancarias de `people`. Si esa función faltara, el respaldo falla y solo queda en el log. Evidencia: comentario y código de `BackupCronService`.
13. **Si corres** una migración de datos en otro ambiente o para otra empresa, **se afectan** datos que no eran el objetivo, o no pasa nada, **porque** varias tienen valores fijos: la 67 (`company_id = 1`), el relleno de la 68 (`'Valle del Sol Quillón'`), la reversión de la 102 (ids capturados en producción) y la 86 (corte `'2026-08-19'`). Evidencia: esos archivos.
14. **Si guardas** una persona sin normalizar el RUT o la cuenta, **se afecta** la ficha, **porque** la base rechaza las formas inválidas con CHECK (`people_rut_chk`, `people_account_number_chk`, `people_bloqueada_con_motivo`). Evidencia: 68.
15. **Si le revocas a `service_role` el permiso sobre `get_backup_tables()`** pensando que ya quedó todo cerrado con la 109, **se afecta** el respaldo diario, **porque** `BackupCronService.runBackup` la necesita para saber qué volcar al balde `backups`, y si falla no hay alarma: solo una línea en el log. Evidencia: migración 109; `backup-cron.service.ts`.
16. **Si asumes que el catálogo ya filtra por empresa en el repositorio** (servicios fijos y variables, grupos de servicios, paquetes, logística), revisa antes el estado del Sprint 1 de aislamiento entre empresas: agregó el filtro `company_id` a `ServicesRepository`, `ServiceGroupsRepository`, `ServiceGroupCollectionsRepository` y `LogisticsRepository`, pero al 11-09-2026 está **solo en el laboratorio** (rama `pruebas`, commit `8266ba1`) — en producción esas puertas seguían abiertas. Evidencia y detalle completo: mapa `22_AISLAMIENTO_ENTRE_EMPRESAS.md`.

## 8. Rarezas y tablas abandonadas

- **`job_roles`**: se creó en la 68 y se borró en la 69 ("FUSIONALO ES LO MISMO TODO", Felipe 14-08). Los cargos viven en `management_resources` tipo `personal`. `68_personas.backfill.sql` todavía siembra `job_roles`: hoy fallaría, porque la tabla no existe.
- **No hay tablas de respaldo en `docs/migrations`.** Las temporales (`_merge_map` en la 5, `pares` en la 68b, `equivalencias` en la 69) se borran solas (`ON COMMIT DROP`). `backups` es un balde, no una tabla.
- **Columnas muertas o heredadas**:
  - `quotations.portal_token`: la creó la 47 y la borró la 58, pero `quotation.entity.ts` todavía la declara.
  - `management_resources.list_price` y `charge_mode`: los borró la 14.
  - `variable_services.category`: texto heredado "kept for rollback" en la 5, `NOT NULL` en la foto, y `ServicesService` todavía lo escribe (`category: legacyName`).
  - `fixed_services.min_price`, `max_price` y `price_per_person`: quedaron vacíos para el tipo retirado `variable_con_limites` (21).
  - `clients.contact_person`, `email`, `phone` y `address` (mapa 09).
  - `payments.paid_date` y `payment_method` (mapa 03).
- **El CHECK de `management_resources.type` sigue aceptando `compra`**: la 72 pasó las filas a `arriendo`, pero no cambió la regla de la 10.
- **`service_group_collection_fixed_services` (100) no es espejo exacto de su gemela (67)**: le faltan `UNIQUE (collection_id, fixed_service_id)`, índice y RLS, y su `quantity` es `numeric`, no `integer` con CHECK > 0.
- **Tipos mezclados**: la 77 usa `serial` e `integer` para ids y `company_id`, contra `bigint` en el resto; `event_staff.tip_pool_id` y los ids de nómina también son `integer`.
- **`notifications` solo se escribe**: es un registro para no repetir avisos, y nadie la lee.
- **`event_types` se sembró solo para las empresas que existían al correr la 105**: el `INSERT ... SELECT FROM public.companies` no cubre a las que se creen después.
- **`kitchen_checklist_marks.quotation_id` no tiene llave foránea**: al borrar una cotización, sus checks quedan huérfanos.
- **Falta el número 43.** No hay rastro de él en el historial de git (`git log --all -- 'docs/migrations/43_*'` vacío).
- **Las cabeceras de aplicación envejecen**: 76 a 85 dicen "Aplicada en PRODUCCIÓN: pendiente", y 83 y 85 dicen además "LABORATORIO: pendiente".
- **Nueve archivos del motor tocan Supabase fuera de un `*.repository.ts`**:
  - controllers: `client-contacts.controller.ts`, `event-documents.controller.ts`, `portal-receipts.controller.ts`, `sections.controller.ts` y `hoy.controller.ts`
  - servicios: `movil.service.ts`, `storage.service.ts`, `backup-cron.service.ts` y `analytics.service.ts`
- **`docs/mapa-programacion-planes.md` diseña tablas que no existen**: columnas `plan`, `subscription_status`, `trial_ends_at` y otras en `companies`, y la tabla `subscription_events`. Un grep en `api-rest/src` y `frontend/src` da cero: es un plan no construido.

## 9. Contradicciones entre documentos y migraciones

1. **`CLAUDE.md` nombra una foto que ya no existe.**
   - Documento: "`docs/migrations/0_initial_models.sql` and `frontend/databaseSchema/database_schema.sql` are context-only snapshots".
   - Repo: la carpeta `frontend/databaseSchema` se borró en el commit `d12d17e` (15-07-2026).
2. **`CLAUDE.md` exige migración para todo cambio de base.**
   - Documento: "Every DB change MUST be recorded as a migration".
   - Repo: no tienen DDL en `docs/migrations`:
     - la tabla `client_types` (commit `3b17b4d`, 21-07-2026)
     - la columna `furniture_items.preassembled`, que usan `LogisticsRepository` y `create-catalog-items.dto.ts`
     - las 9 funciones de análisis (solo `db_functions_analytics_23_07.sql`, en la raíz)
     - `get_backup_tables()` (no está en ningún archivo)
     - los baldes `company-logos` y `backups`
     - las políticas de la "Fase 0" de RLS (`app_authenticated`, `public_insert_leads`) y las de storage `cl_*`
3. **`CLAUDE.md` dice que el repositorio es la única capa que toca Supabase.**
   - Documento: "the ONLY layer that touches Supabase".
   - Código: los nueve archivos de la sección 8, cinco de ellos controllers.
4. **La foto y la migración 38 describen dos columnas `quotation_number` incompatibles.**
   - Foto: `0_initial_models.sql` la declara `bigint GENERATED ALWAYS AS IDENTITY`.
   - Migración y código: la 38 cuenta que el número "se calculaba en el backend como 'el último + 1'" y crea `next_quotation_number`; `QuotationsService.create` inserta `quotation_number` explícito.
   - Postgres no deja insertar a mano en una columna `GENERATED ALWAYS`, así que la base real no puede ser igual a la foto.
5. **Tipos de evento administrables contra el CHECK de la foto.**
   - Documento 12 y migración 105: "Tipos de evento ADMINISTRABLES (...) dejan de ser lista fija en el código".
   - Foto: `0_initial_models.sql` tiene `CHECK (event_type = ANY (ARRAY[...8 tipos...]))` en `quotations`, y ninguna migración lo quita (mapas 01 y 11).
6. **Tipos de cliente administrables contra el CHECK de la foto.**
   - Documento 12: "igual que los tipos de cliente viven en Clientes".
   - Foto: `clients.client_type` tiene un CHECK con 6 nombres fijos, sin migración que lo quite (mapa 09).
7. **La 41 afirma "CERO privilegios y CERO políticas para anon/authenticated en el esquema public".**
   - Migraciones: 8, 10, 11, 13 y 34 dieron `GRANT ALL` a `anon`, y la 41 solo revoca `anon` en `companies` y `company_quotation_counters`.
   - Medido el 11-09-2026 (migraciones 107 y 108): la causa de fondo de este tipo de agujero ya se identificó (el grifo de `pg_default_acl` para tablas nuevas), pero esas 7 tablas, de julio de 2026, no son de las 12 que cerró la 107, y la 108 solo cierra el grifo hacia ADELANTE. Esta contradicción sigue abierta para `event_documents`, `suppliers`, `supplies`, `management_resources`, `furniture_items`, `service_recipe_items`, `fixed_service_cost_items` y `client_contacts` (pregunta 5 de la sección 10).
8. **La 79 afirma que sus cuatro tablas "son las únicas del sistema que se lo saltan [el CASCADE]".**
   - Foto: `payments`, `payment_transactions`, `refunds` y `customer_satisfaction_survey_responses` apuntan a `quotations` sin CASCADE, y el comentario de `assertDeletable` lo confirma ("apuntan a quotations con NO ACTION").
   - Migración 44: `kitchen_checklist_marks` ni siquiera tiene llave.
9. **Estado de aplicación del paquete de Personas.**
   - Documento 10: "Estado al 15-08-2026 (...) Producción sigue esperando el paquete de migraciones 68→77", y las cabeceras de 76 a 85 dicen "PRODUCCIÓN: pendiente".
   - Migraciones: la 68b "Se corre SOLO en producción (...) Medido en producción el 17-08", y la 85 "Medido en producción antes de escribirla".
   - Ningún documento deja constancia del estado final.
10. **Documento 11, sección "Tablas (migración 91)".**
    - Documento: describe `marketing_campaigns` con "estado borrador/enviada".
    - Migración 103: el CHECK acepta también `programada`. El mismo documento lo cuenta más abajo, en "Programar envío".
11. **La migración 108 mide un privilegio por defecto que ya incluía a `service_role`, contra la zona de riesgo 1 de este mismo documento.**
    - Migración 108 (comentario, medido el 11-09 en producción): el privilegio por defecto de una tabla nueva creada por `postgres` en `public` es `{postgres=arwdDxtm, anon=arwdDxtm, authenticated=arwdDxtm, service_role=arwdDxtm}` — `service_role` ya viene con permisos completos.
    - Zona de riesgo 1 (este documento) y los comentarios de las migraciones 49, 53, 59, 68, 71, 77, 78, 91 y 104: una tabla nueva SIN `GRANT ALL ... TO service_role` explícito le da `42501 permission denied` al motor, y pasó de verdad al menos cuatro veces.
    - No se pudo verificar desde el repo por qué, si el privilegio por defecto ya alcanzaba a `service_role`, el motor igual necesitó el `GRANT` a mano en cada una de esas migraciones.

## 10. Preguntas abiertas

1. ¿Cuál es el DDL real de `client_types` y de `furniture_items.preassembled` (llave única, llave a `companies`, `GRANT`, RLS)? No es verificable desde el repo.
2. ¿Siguen vivos en la base los CHECK de `quotations.event_type` y `clients.client_type` que muestra la foto? ¿Cómo está definida de verdad `quotations.quotation_number`?
3. ¿Qué migraciones están aplicadas en el laboratorio y cuáles en producción, sobre todo del 68 al 106? El repo no tiene un registro de control. (Las 107 y 109 sí están confirmadas en lab y prod; la 108, solo en prod, porque en el lab el grifo de `pg_default_acl` nunca existió.)
4. ¿Dónde está el SQL de la "Fase 0" de RLS? ¿Existió una migración 43? Ninguna se encontró en el repo. Lo de `get_backup_tables()` se aclaró parcialmente el 11-09-2026: la función sigue sin estar versionada, pero sus permisos sí, desde la migración 109.
5. ¿Tiene `anon` todavía privilegios sobre `event_documents`, `suppliers`, `supplies`, `management_resources`, `furniture_items`, `service_recipe_items`, `fixed_service_cost_items` y `client_contacts`? ¿Tienen RLS encendido? La migración 108 (11-09-2026) no lo repara: solo cierra el grifo para tablas creadas DESPUÉS de esa fecha; estas 7 son de julio.
6. ¿Tiene `service_role` permisos sobre `service_group_collection_services` en las dos bases? La 67 no trae `GRANT`.
7. ¿Quién actualiza `quotations.updated_at` (y el de `clients`, `payments` y `user_profiles`)? No hay trigger en las migraciones ni escritura en el código, pero `HoyController` y la migración 51 dependen de ese dato.
8. ¿Están activadas `pg_cron` o `pg_net` en el proyecto de Supabase? El repo no las usa: todos los relojes están en el motor.
9. ¿Hay en la base tablas sobrantes o de respaldo que no estén en las migraciones, por ejemplo del cambio de base del 22-07 o de respaldos manuales? `get_backup_tables()` las metería al respaldo diario.
10. ¿Alguien escribe `marketing_contacts.datos`? El documento 11 dice que guarda "datos jsonb para la satisfacción del Forms", pero no se encontró escritura en `api-rest/src/marketing`.
11. ¿Las empresas creadas después del 05-09 tienen tipos de evento? La 105 solo sembró a las que existían ese día.
12. ¿Se quiere sacar `compra` del CHECK de `management_resources.type`, y dar llave foránea a `kitchen_checklist_marks.quotation_id` para que los checks no queden huérfanos?
13. La migración 108 midió que el privilegio por defecto de `service_role` ya alcanzaba a las tablas nuevas antes de aplicarla (contradicción 11 de la sección 9): ¿por qué entonces el motor igual necesitó `GRANT` explícito en 44, 45, 49, 53, 54, 55, 59, 68, 71, 77, 78, 91, 93, 97 a 101 y 104? No se pudo verificar desde el repo.
14. ¿Cómo se cierra el grifo de `supabase_admin` en `pg_default_acl`, que la migración 108 no puede tocar? Mientras nadie cree una tabla como ese rol el riesgo es teórico, pero nadie lo revisó.
15. ¿Cuándo pasa a producción el Sprint 1 de aislamiento entre empresas (rama `pruebas`, commit `8266ba1`)? Al 11-09-2026 espera la validación de Felipe (mapa `22_AISLAMIENTO_ENTRE_EMPRESAS.md`).

## 12. Migración 111: módulos propios (14-09-2026)

`companies.modulos_propios text[] not null default '{}'`, con la empresa 1 en
`{personal, marketing}`. Aplicada en el laboratorio el 14-09-2026; en
producción va **antes** del deploy del motor que la lee (ver 15, §5.7).
Reversa: `111_modulos_propios.reversa.sql`, que exige revertir también el
guardián, porque sin columna la lista queda vacía y los módulos se cierran.

## 13. Migración 112: derechos por plan (14-09-2026)

Cuatro columnas nuevas en `companies`: `plan text not null default 'cotiza'`
(CHECK `cotiza | gestiona | crece`), `estado_plan text not null default
'prueba'` (CHECK `prueba | activo | moroso | bloqueado`), `prueba_vence
timestamptz` y `plan_cambiado_en timestamptz not null default now()`. Los
dos CHECK se agregan con `not valid` + `validate` para no bloquear la tabla.

El plan **no se consulta en el código**: rellena una lista de derechos que
el motor calcula en `api-rest/src/auth/derechos.ts`, y el código pregunta
siempre por el derecho. `modulos_propios` (migración 111) se suma a esa
lista: Personal y Marketing son dos derechos más (ver 15, §5.8).

En la misma migración, las tres empresas vivas —1 Valle del Sol, 51 MDS
Hoteles y 52 la demo Vivo Corriendo— quedan en `crece` + `activo` + sin
vencimiento, **antes** de que exista ningún candado: el día que se encienda,
a ninguna le cambia nada. Regla textual de Felipe: "no quiero tocar nada en
la empresa Valle del Sol".

Aplicada en el laboratorio el 14-09-2026; en producción va **antes** del
deploy del motor que la lee, igual que la 111, porque el perfil se recuerda
una hora. Reversa: `112_derechos_por_plan.reversa.sql`, que borra las cuatro
columnas y no toca `modulos_propios`. A diferencia de la reversa de la 111,
esta se puede correr sola: sin las columnas toda empresa vuelve a verse como
en prueba, es decir, con todo abierto, que es el comportamiento anterior al
candado.

## 14. Migración 113: el plan de cortesía (15-09-2026)

`113_plan_gratis.sql` y su reversa. Un quinto valor para
`companies.estado_plan`: **`gratis`**.

**Por qué.** La 112 dejó cuatro estados y todos suponen que la empresa
paga o va a pagar. Pero hay empresas que nunca van a pagar y no por eso
están en falta: la propia Valle del Sol, la demo que se le muestra a los
interesados, o un cliente al que Felipe decida regalarle el sistema. Hasta
ahora quedaban como `activo`, mezcladas con las que sí pagan, y el día que
exista el cobro automático habría que acordarse a mano de no cobrarles.

**Qué hace.** Rehace el CHECK `companies_estado_plan_check` para aceptar
`gratis`. Nada más: ni columnas nuevas ni datos tocados.

**Qué significa en el código.** `derechosDe` no necesitó un solo cambio —
`gratis` no es `bloqueado` ni `prueba`, así que cae en la misma rama que
`activo` y entrega los derechos de su plan. El reloj de las 11:00 tampoco,
porque solo mira las que están en `prueba`. Lo único que se agregó es el
valor en el DTO de la Torre de Control, la opción en su lista y una prueba
que fija que `gratis` y `activo` dan exactamente los mismos derechos.

**Va aparte de la 112 y no dentro de ella** porque la 112 ya estaba
aplicada en el laboratorio: una migración aplicada no se reescribe.

**Ojo con la reversa**: si alguna empresa quedó en `gratis`, falla. El
archivo trae arriba la línea para dejarlas en `activo` primero, que les da
los mismos derechos.

Aplicada en LAB el 15-09-2026. En PRODUCCIÓN: pendiente, junto con la 112
y **antes** del deploy del motor.

## 15. Migración 122: el radar de Oportunidades (16-10-2026)

**Qué hace.** Crea las cinco tablas del sprint 1a del módulo de Oportunidades (doc 17, mapa 24): `mp_procesos`, `mp_cambios`, `mp_radar_corridas`, `oportunidades` y `oportunidades_config`. Las cinco con RLS encendido sin políticas, `REVOKE ALL` a `anon` y `authenticated`, y los `GRANT` a `service_role` con sus secuencias, en la misma migración. Además agrega `'oportunidades'` a `companies.modulos_propios` de la empresa 1 y siembra su configuración (Ñuble y Biobío, las 13 comunas cercanas del bot y el perfil de Valle del Sol). Trae la reversa comentada al final.

**Ojo con el tamaño.** `mp_procesos` guarda las licitaciones de todo Chile con su detalle crudo: unas 6.000 la primera vez y unas 500 más por día. El respaldo diario (`BackupCronService`, mapa 16) arma un solo archivo **en memoria** con todas las tablas que entrega `get_backup_tables()`: desde el 17-10-2026 deja `mp_procesos` fuera (`FUERA_DEL_RESPALDO`, decisión de Felipe; son datos públicos que se vuelven a pedir y Supabase guarda su propia copia diaria).

**Estado.** Escrita el 16-10-2026 en la rama `feature/oportunidades-radar`. **Aplicada en el laboratorio el 17-10-2026** con el OK de Felipe. **Aplicada en producción el 17-10-2026**, antes del deploy del motor (PR #144), y verificada igual.

## 16. Migración 123: la historia de Oportunidades (17-10-2026)

**Qué hace.** Crea `mp_historia` (un día por fila, 3 años hacia atrás desde ayer en hora de Chile, con `prioridad` = días de distancia a "hace un año", que es el orden en que se revisan) con RLS, `REVOKE` a `anon` y `authenticated` y `GRANT` a `service_role`, y el índice `idx_mp_procesos_organismo` para buscar "el año anterior" por organismo. Dato público: sin `company_id`. Trae la reversa comentada.

**Estado.** Escrita el 17-10-2026 en la rama `feature/oportunidades-radar`. **Aplicada en el laboratorio el 17-10-2026** con el OK de Felipe. Verificado ese día: 1.096 días (del 17-10-2023 al 16-10-2026), el primero en revisarse es el de hace exactamente un año, y RLS sin acceso para `anon` ni `authenticated`. **Aplicada en producción el 17-10-2026**, antes del deploy del motor (PR #144), y verificada igual.

## 17. Migración 124: las bases y anexos de Oportunidades (17-10-2026)

**Qué hace.** Crea `oportunidad_adjuntos`: una fila por archivo que la empresa sube a una oportunidad. Guarda la oportunidad, el nombre original para mostrar, la `ruta` única en el balde privado (`payment-receipts`, el de la misión storage, con `c<empresa>/oportunidades/<id>/...`), el tipo, los bytes (mayor que cero), quién lo subió (`user_profiles`, `set null` si se va) y cuándo. Es de cada empresa: lleva `company_id` y el índice `(company_id, oportunidad_id)`. Viene con RLS, `REVOKE` a `anon` y `authenticated`, y `GRANT` a `service_role`, también de la secuencia. Trae la reversa comentada. **Ojo:** borrar la tabla no borra los archivos del balde.

**Por qué.** Mercado Público protege su lista de adjuntos con un control antirrobots que esta casa no esquiva. Felipe eligió el 17-10 que los baje una persona y los arrastre a la ficha (doc 17 §12 punto 8, opción d).

**Estado.** **Aplicada en el laboratorio el 17-10-2026** con el OK de Felipe. Verificado: RLS encendido, sin acceso para `anon` ni `authenticated`, y el motor escribe y usa la secuencia. **Aplicada en producción el 17-10-2026**, antes del deploy del motor (PR #144), y verificada igual.

## 18. Migración 125: la IA lee las bases (17-10-2026)

**Qué hace.** Crea `oportunidad_analisis`: una fila por cada vez que se aprieta "Analizar bases con IA" en la ficha de una oportunidad (doc 17, sprint 3, paso 1). Guarda el estado (`procesando`, `listo`, `error`), el `resultado` que devolvió Opus 5.5 en jsonb, qué archivos leyó y cuáles no, el modelo, los tokens, el costo en dólares, el error, quién lo pidió (`user_profiles`) y cuándo. El índice único parcial `oportunidad_analisis_uno_en_curso` impide dos análisis a la vez de la misma oportunidad. Es de cada empresa (`company_id`), con RLS, `REVOKE` a `anon` y `authenticated` y `GRANT` a `service_role`, también de la secuencia. Trae la reversa comentada.

**Estado.** Escrita el 17-10-2026 en la rama `feature/oportunidades-radar`. **Aplicada en el laboratorio el 17-10-2026** con el OK de Felipe (*"ok"*). Verificado: RLS, sin acceso para `anon` ni `authenticated`, el motor escribe y usa la secuencia, y están los dos índices. **Aplicada en producción el 17-10-2026**, antes del deploy del motor (PR #144), y verificada igual.

## 19. Migración 126: la empresa como oferente (17-10-2026)

**Qué hace.** Crea `oportunidades_oferente` (una fila por empresa: razón social, RUT, giro, dirección, comuna, región, teléfono, correo, representante legal con RUT y cargo, experiencia destacada, instalaciones, y `firma_ruta`, la foto de la firma en el balde privado) y `oportunidades_documentos` (la carpeta: tipo, nombre, ruta única, tipo de archivo, bytes, `vence` y quién lo subió). Las dos con `company_id`, RLS, `REVOKE` a `anon` y `authenticated` y `GRANT` a `service_role` (y la secuencia de la segunda). Sin datos sembrados: los llena la empresa en "Mi empresa". Lo que ya está en `companies` (nombre, datos bancarios) no se repite. Trae la reversa comentada.

**Estado.** Escrita el 17-10-2026 mientras Felipe estaba fuera (*"desarrolla todo lo que puedas"*). **Aplicada en el laboratorio el 17-10-2026** con el OK de Felipe (*"Sí, por favor, sube todo"*). Verificado: RLS, sin acceso para `anon` ni `authenticated`, y el motor escribe. **Aplicada en producción el 17-10-2026**, antes del deploy del motor (PR #144), y verificada igual.

## 20. Migración 127: mi postulación y validar documentos (17-10-2026)

**Qué hace.** Suma a `oportunidad_adjuntos` la columna `seccion` (`bases`, lo de siempre y el valor de lo que ya existe, o `postulacion`, lo que la empresa va a presentar) con su CHECK, y crea `oportunidad_validacion`: la misma forma que `oportunidad_analisis` más `analisis_id` (el análisis cuyo checklist se revisó, `set null` si se borra), con el índice único parcial `oportunidad_validacion_una_en_curso`, RLS, `REVOKE`, `GRANT` y la secuencia. Va **después** de la 125 y la 126. Trae la reversa comentada.

**Ojo con el orden del motor:** el código que lista adjuntos ya filtra por `seccion`; con ese motor y sin la 127, la sección de bases se cae. Por eso el paso 3 no sube al laboratorio sin la migración.

**Estado.** Escrita el 17-10-2026 mientras Felipe estaba fuera. **Aplicada en el laboratorio el 17-10-2026** con el mismo OK. Verificado: RLS, sin acceso para `anon` ni `authenticated`, el motor escribe, está el candado de una a la vez y lo que ya existía quedó en `bases`. **Aplicada en producción el 17-10-2026**, antes del deploy del motor (PR #144), y verificada igual.

## 21. Migración 129: anexos llenos con IA, firma y propuesta técnica (17-10-2026)

(Se escribió como 128; ese número ya lo había tomado el comentario interno de las cotizaciones, rama `feature/comentario-interno`, aplicado en el laboratorio el 17-10. Por eso es la 129.)

**Qué hace.** Crea `oportunidad_generacion`: una fila por cada vez que se aprieta "Generar anexos", "Firmar" o "Crear propuesta técnica" (doc 17, sprint 3, paso 4). La misma forma que `oportunidad_analisis` más `tipo` (`anexos`, `firma`, `propuesta`), `analisis_id` (el análisis usado, `set null`) y `parametros` (lo que se pidió: el monto de la oferta y los archivos elegidos). El índice único parcial `oportunidad_generacion_una_en_curso` va por `(oportunidad_id, tipo)`: uno a la vez de cada tipo. Suma a `oportunidad_adjuntos` `origen` (`subido`, lo de siempre y el valor de lo que ya existe; `generado`, lo hizo la IA sin firma; `firmado`), con su CHECK, `viene_de` (el archivo del que salió, `set null`) y `generacion_id` (`set null`). Con `company_id`, RLS, `REVOKE`, `GRANT` y la secuencia. Va **después** de la 125, la 126 y la 127. Trae la reversa comentada.

**Ojo con el orden del motor:** el motor del paso 4 lista los adjuntos pidiendo `origen` y `viene_de`; sin la 129, las dos secciones de archivos se caen. Se aplica junto con la 126 y la 127, antes de subir el motor.

**Estado.** Escrita el 17-10-2026 (Felipe: *"1.- si 2.- si 3.- si, pero primero dejemos todo listo y luego testeamos con estas licitaciones"*). **Aplicada en el laboratorio el 17-10-2026** con su OK (*"Sí, por favor, sube todo"*). Verificado: RLS, sin acceso para `anon` ni `authenticated`, el motor escribe, está el candado de uno a la vez por tipo y lo que ya existía quedó `subido`. **Aplicada en producción el 17-10-2026**, antes del deploy del motor (PR #144), y verificada igual.

## 22. Migración 141: cada borrador del seguimiento con IA y si ya salió (17-10-2026)

**Qué hace.** Crea `seguimientos_con_ia`: una fila por cada borrador que deja el botón «✉ Generar seguimiento» (doc 18 §9; mapa 01 §5.8). Guarda la cotización, el buzón, el modo (`seguimiento`, `responder`, `nuevo`, con su CHECK), el **identificador inmutable** del mensaje en Outlook (el mismo en Borradores, Enviados y Elementos eliminados), la conversación, el enlace para abrirlo, el ángulo, el `estado` (`borrador`, `enviado`, `descartado`, con su CHECK), cuándo salió, cuándo se le preguntó a Outlook por última vez (el freno de 5 minutos), quién lo pidió (`user_profiles`, `set null`) y cuándo. Es de cada empresa: lleva `company_id` y el índice `(company_id, estado, quotation_id)`. Viene con RLS, `REVOKE` a `anon` y `authenticated`, y `GRANT` a `service_role`, también de la secuencia. Trae la reversa comentada. Número reservado con la sesión de Oportunidades el 17-10.

**Ojo con el orden del motor:** se aplica antes de subir el motor que la usa. Si el motor sube primero, la lista y el botón siguen como antes (leer la tabla está protegido y solo deja un error en el registro), pero no aparece «Borrador en Outlook», no se anota el envío y los borradores de ese rato no se guardan.

**Estado.** Escrita el 17-10-2026 (Felipe: *"si dale me parece bien"*). **Aplicada en el laboratorio el 18-10-2026** y **en producción el 18-10-2026** (00:13 Chile), antes del motor (PR #153). Verificado en las dos: RLS, sin acceso para `anon` ni `authenticated`, el motor escribe y usa la secuencia.

## 23. Migración 142: «quién lo pidió» del seguimiento con IA, sin llave (18-10-2026)

**Qué hace.** Quita la llave foránea de `seguimientos_con_ia.creado_por` a `user_profiles(id)`. El motor guarda ahí el id de la **sesión** (`user.id`, el de auth), que en `user_profiles` es `user_id` y no `id`: con la llave, cada borrador nuevo habría fallado al guardarse y su envío no se habría detectado. Queda como `quotation_followups.author_user_id`: un uuid sin llave. Trae la reversa comentada.

**Cómo se encontró.** Al cargar en producción los 6 borradores del 17-10, antes de que pasara: el id de Camila está en `auth.users` y en `user_profiles.user_id`, no en `user_profiles.id`. La prueba del laboratorio no lo vio porque esas filas se cargaron sin `creado_por`. **Ojo para la próxima tabla:** el id de la sesión NO es `user_profiles.id` (Oportunidades lo traduce con `FichaRepository.perfilDe`).

**Estado.** Aplicada en el laboratorio y en producción el 18-10-2026 (00:40 Chile), sin reinicio del motor. Verificado en las dos: la llave ya no está.

## 24. Migración 143: los choques de fecha (18-10-2026)

**Qué hace.** Crea `choques_de_fecha`: una fila por cada decisión sobre un choque de fecha entre una cotización viva y una aceptada (mapa 02 §5.6). Guarda las dos cotizaciones (`quotation_id` y `aceptada_id`, las dos con `on delete cascade`), la `decision` (el CHECK admite `puede_seguir` y `gestionar`; la pantalla solo usa `puede_seguir` desde que el botón «Hay que gestionar» se quitó el 18-10), las fechas de las dos al decidir (`fechas_viva` y `fechas_aceptada`, "AAAA-MM-DD..AAAA-MM-DD": si cambian, la decisión deja de valer), la línea de la bitácora (`followup_id`, `set null`), quién (`decidido_por`, el id de la sesión SIN llave, lección de la 142) y cuándo. Un par se decide una vez (`unique (quotation_id, aceptada_id)`; decidir de nuevo reemplaza). Es de cada empresa: `company_id` con su índice. Viene con RLS, `REVOKE` a `anon` y `authenticated`, y `GRANT` a `service_role`, también de la secuencia. Trae la reversa comentada.

**Ojo con el orden del motor:** se aplica antes de subir el motor que la lee; sin la 143, `GET /quotations/choques/pendientes` responde error y el aviso no aparece (el resto del tablero sigue igual).

**Estado.** Escrita el 18-10-2026 (Felipe: *"la 1, la 2, la 3 y la 4"*, sin atajo). Número reservado con la sesión de Oportunidades. **Aplicada en el laboratorio y en producción el 18-10-2026** (producción a las 10:38 Chile, antes del motor de la PR #158). Verificado en las dos: RLS, sin acceso para `anon` ni `authenticated`, el motor escribe y usa la secuencia.

## 25. Migración 180: Evia, el derecho y la cuenta del mes (03-11-2026)

**Qué hace.** Dos cosas (doc 20 §7 y §9). Suma el módulo propio `asistente` a la empresa 1, como la 130 y la 140. Y crea `asistente_uso`: una fila por cada respuesta de Evia con el mes en Chile, el modelo, los tokens (entrada, salida, caché escrita y leída), el costo en US$, los segundos, las herramientas que usó, la ruta de la pantalla y la falla si la hubo. No guarda lo que se preguntó (pregunta abierta 3 del doc 20). `usuario_id` es el id de la **sesión**, sin llave, por la lección de la 142. Es de cada empresa: `company_id` con el índice `(company_id, mes)`. Viene con RLS, `REVOKE` a `anon` y `authenticated`, y `GRANT` a `service_role`, también de la secuencia. Trae la reversa comentada. Número reservado para Evia el 03-11; las 177 a 179 quedan para otras sesiones.

**Ojo con el orden del motor:** se aplica antes de subir el motor que la usa. Sin la 180, Valle del Sol no tiene el derecho (la puerta responde 403) y la cuenta del mes no se puede leer.

**Estado.** Escrita el 03-11-2026 (Felipe: *"vamos hazlo"*). **Aplicada en el laboratorio el 03-11-2026** (verificado: el derecho en la empresa 1, la tabla con RLS, `anon` sin lectura y `service_role` con escritura). **Aplicada en producción el 04-11-2026 a las 00:2x** (Felipe: *"a producción"*), antes del motor y con el respaldo de los módulos de la empresa 1 en `02_RESPALDOS/cambios_de_datos/2026-11-04_belia_migracion_180_modulos_empresa_1.json`. Verificado igual que en el lab.

## 26. Migración 181: las propuestas de BelIA (03-11-2026)

**Qué hace.** Crea `asistente_propuestas` (doc 20 §3, regla 3, y §9): una fila por cada cambio que BelIA propone y la persona aprueba con «Sí, aplicar». Guarda la cotización (`quotation_id`, `on delete cascade`), quién la pidió (`usuario_id`, el id de la **sesión** sin llave, lección de la 142, y su nombre), el tipo (`servicios` o `nota`), el resumen, el `antes` (la foto de los servicios y la plata: el respaldo para deshacer) y el `despues` (el parche ya calculado por `computeMoney`, o la nota), la huella de la cotización al proponer y al aplicar, el estado y el vencimiento (`now() + 2 horas`). Los estados `aplicando` y `deshaciendo` son el candado de dos clics: el motor toma la propuesta solo si seguía en el estado anterior. Lo aprobado **no** se escribe en esta tabla: va por `QuotationsService.update`, como el cotizador. Es de cada empresa: `company_id` con el índice `(company_id, quotation_id, estado)`. Viene con RLS, `REVOKE` a `anon` y `authenticated`, y `GRANT` a `service_role` (el id es uuid, sin secuencia). Trae la reversa comentada. Número reservado para BelIA el 03-11 junto con la 180; las 177 a 179 siguen libres.

**Ojo con el orden del motor:** se aplica antes de subir el motor que la usa. Sin la 181, BelIA responde igual, pero las herramientas que proponen fallan al guardar la propuesta.

**Estado.** Escrita el 03-11-2026 (Felipe: *"vamos con lo que no puede hacer para dejarla lista hoy"*). **Aplicada en el laboratorio el 03-11-2026** (verificado: RLS, `anon` y `authenticated` sin lectura, `service_role` con escritura). **Completada el 04-11-2026** para «Crear evento» (Felipe: *"haz las 3 primeras"*): `quotation_id` puede faltar mientras la cotización nueva no se crea, y el tipo `cotizacion_nueva` (el check de tipo va con nombre, `asistente_propuestas_tipo_check`). El archivo trae los `alter` idempotentes para la tabla que ya existía; **aplicados en el laboratorio el 04-11** (verificado). **Aplicada en producción el 04-11-2026**, completa y antes del motor (verificado: RLS, `anon` y `authenticated` sin lectura, `service_role` con escritura, los tres tipos y la cotización que puede faltar).

## 27. Migración 182: la conversación de cada persona con BelIA (04-11-2026)

**Qué hace.** Crea `asistente_conversaciones` (doc 20 §13): una fila por persona y empresa (llave `company_id` + `usuario_id`, el id de la **sesión** sin llave, como la 181), con el cargo con que se conversó, los turnos de la ventanilla (`turnos`, jsonb) y `created_at` y `updated_at`. Un índice por empresa y `updated_at` para la limpieza de las que llevan 90 días sin uso. RLS encendido, `anon` y `authenticated` sin permisos y `service_role` con lectura y escritura, como la 180 y la 181.

**Por qué.** Felipe, 04-11: *"que vaya guardando como cierto contexto cuando se cierra la ventana ... por cada usuario"*. Antes la conversación vivía en la pestaña del navegador y se perdía al cerrarla.

**Ojo con el orden del motor:** se aplica antes de subir el motor que la usa. Sin la 182, BelIA responde igual, pero la ventanilla no puede leer ni guardar la conversación: conversa, sin guardarla.

**Estado.** Escrita el 04-11-2026 (Felipe: *"Sí, me parece bien"* y *"así que vamos"*). En las dos bases: en el laboratorio desde el mediodía del 04-11 y en producción desde la tarde del mismo día (Felipe: *"a producción"*), antes de subir el motor.

## 28. Migración 183: el cupo de BelIA de cada empresa (04-11-2026)

**Qué hace.** Suma `companies.tope_asistente_usd numeric(10,2) not null
default 10` (con un check de no negativo) y deja la empresa 1, Valle del Sol,
en 100.

**Por qué.** Felipe, 04-11: *"Belia es para todos los usuarios de Eventia,
solo que en las otras empresas que se vayan creando, dale $10 de cupo
inicial, nada más"* (doc 20 §16). El derecho `asistente` pasó a todos los
planes en el código (`derechos.ts`); el cupo es dato de cada empresa.

**Ojo con el orden del motor:** va antes del motor que la lee. Sin la 183,
el motor no puede leer el cupo y usa los 100 de siempre (`TOPE_ASISTENTE_USD`
o el valor por defecto): las empresas nuevas quedarían con 100 en vez de 10.

**Estado.** Escrita el 04-11-2026. En las dos bases: en el laboratorio y en
producción desde la tarde del 04-11 (Felipe: «a producción»), antes del motor.

## 29. Migración 184: facturación electrónica, paso 1 (04-11-2026)

**Qué hace.** Tres cosas (doc 19 §5.2 y §9.9, paso 1):

- Crea `razones_sociales` (sección 2): a quién se le factura, VARIAS por cliente (Felipe, 04-11: *"es posible como en CCU que algunas facturas sean a un rut y otras a otro"*; Santo Tomás tiene 3 OC a 2 RUT en el evento #481). El `rut` lleva el CHECK de la misma forma que `people_rut_chk`; el dígito verificador lo revisa el motor. Los largos son los del archivo de facturacion.cl y los cuida el motor (`facturacion/datos-del-receptor.ts`).
- Crea `ordenes_de_compra` (sección 2), con el RUT y la razón social impresos en la OC: se va con su cotización. Desde el paso 2c (04-11-2026, en la noche) también `comprador` (`jsonb`), lo que la OC dice del comprador y no tiene casilla propia; la misma 184 lo agrega con `add column if not exists` donde la tabla ya existía (el laboratorio).
- Suma el módulo propio `facturacion` a la empresa 1, como la 180 con `asistente` (la pestaña «Facturación» de Post-Venta, mapa 04). Antes de correrla en producción, el respaldo de `companies.modulos_propios` de la empresa 1.
- Crea `documentos_tributarios` (sección 2), con la cadena de anulación: `modifica_id` apunta al documento que la nota anula o rebaja, y `codigo_referencia` dice cómo (1 anula, 2 corrige texto, 3 corrige montos). El CHECK `documentos_tributarios_cadena_chk` deja que solo las notas (56 y 61) modifiquen algo y obliga a toda nota a decir cómo. Únicos: el folio por empresa, ambiente y tipo, la `clave_emision`, y un solo `enviando` por cotización (el candado de un envío a la vez).

**Lo que no se borra.** `documentos_tributarios` apunta a `companies`, `quotations` y `ordenes_de_compra` sin cascada, y `service_role` tiene `SELECT`, `INSERT` y `UPDATE`, pero **no `DELETE`**: ni un error del motor puede borrar un documento tributario. Por eso `QuotationsRepository.assertDeletable` la cuenta primero (zona de riesgo 2): una cotización con documentos no se borra. Ojo: un `borrador` guardado también frena el borrado de su cotización.

**Ojo con el orden del motor:** se aplica antes de subir el motor que la usa. Sin la 184, borrar una cotización falla, porque la guardia cuenta `documentos_tributarios`, y la tarjeta «Datos de facturación» de la ficha no carga.

**Estado.** Escrita el 04-11-2026 (Felipe: *"si avanza así"*). Número reservado ese día con las sesiones de Oportunidades y BelIA. **Aplicada en el laboratorio el 04-11-2026**, en dos tiempos: la primera versión guardaba un solo juego de datos en columnas de `clients`; esa misma tarde la 184 se rehízo con `razones_sociales` y la `184b_laboratorio_razones_sociales.sql` (solo laboratorio, no va a producción) mudó los datos de prueba de CCU y quitó esas columnas. Verificado: RLS encendido, `anon` y `authenticated` sin permisos, `service_role` sin `DELETE` en `documentos_tributarios`; y, con una prueba que se deshizo entera, que la base frena una nota sin código, una factura que modifica algo, un folio repetido y un RUT con puntos, que el mismo folio entra en otro ambiente y que `service_role` no puede borrar. En producción va solo la 184. **En producción desde el 07-11-2026** (PR #310), antes del motor; ahí Supabase le da todo a `service_role` en cada tabla nueva, así que se le quitó explícito el `DELETE` y el `TRUNCATE` de `documentos_tributarios` (el archivo de la 184 lo dice).


## 30. Migración 185: el seguimiento desde BelIA y sus lecciones (04-11-2026)

**Qué hace.** Dos cosas:
- Suma tres tipos al check de `asistente_propuestas.tipo`: `seguimiento` (el borrador del seguimiento con IA, pedido desde el chat), `leccion` (anotar una lección) y `leccion_estado` (aprobarla, olvidarla o descartarla).
- Crea `cerebro_lecciones`: lo que la IA de la empresa aprendió de una corrección. Guarda para qué tarea vale (`todas`, `armar`, `escribir` o `conversar`), el texto (10 a 500 caracteres), de qué corrección salió (`motivo`), quién la propuso y quién la decidió (ids de la **sesión**, sin llave, como la 181), el `estado` (`pendiente`, `aprobada`, `descartada` u `olvidada`: nada se borra) y las fechas. Índice por empresa, estado y fecha. RLS encendido, `anon` y `authenticated` sin permisos y `service_role` sin `DELETE`.

**Por qué.** Felipe, 04-11: *"vamos con todas las mejoras que propusiste"* (doc 20 §17, mejoras 4 y 5). Número reservado ese día con Facturación, que tiene la 184.

**Ojo con el orden del motor:** se aplica antes de subir el motor que la usa. Sin la 185, la tarjeta del seguimiento no se puede guardar (el check la rechaza) y BelIA explica que no pudo; lo demás de BelIA sigue igual.

**Estado.** Escrita el 04-11-2026. En las dos bases: en el laboratorio desde la noche del 04-11 y en producción desde las 21:1x del mismo día (Felipe: *"a producción"*), antes del motor. Verificado en las dos: el check con los seis tipos, RLS encendido, `anon` y `authenticated` sin permisos y `service_role` sin `DELETE` ni `TRUNCATE` (en producción la tabla nació con todos los permisos de Supabase y se le quitaron, también en la migración).

## 31. Migración 186: qué tipo de cliente es particular (04-11-2026)

**Qué hace.** Dos cosas:
- Suma `client_types.es_particular boolean not null default false` y marca el tipo que se llame «Particular…» o «Persona(s) natural(es)» (en Valle del Sol, «Particulares»). Con las cotizaciones de esos clientes trabaja recepción (doc 21).
- Suma el tipo `cliente` al check de `asistente_propuestas.tipo`: la tarjeta de BelIA para corregir un cliente mal clasificado (doc 21 §6).

**Por qué.** Felipe, 04-11: *"recepción podría ver la parte de cotizaciones de personas naturales... mostrar los precios"*. Número reservado ese día con Facturación.

**Ojo con el orden del motor:** se aplica antes de subir el motor que la usa. Sin la 186 el motor reconoce los particulares por el nombre del tipo (`tiposParticulares`), así que recepción no se queda sin trabajo; pero la tarjeta de BelIA para corregir un cliente no se puede guardar.

**Estado.** Escrita el 04-11-2026. **Aplicada en el laboratorio el 04-11-2026** (verificado: «Particulares» marcado en las empresas 1, 51 y 52). **Falta en producción** (con el «a producción» de Felipe, antes del motor).

## 32. Migración 187: las boletas de recepción (05-11-2026)

**Qué hace.** Cuatro tablas para el paso 3 del doc 19 (§9.4 y §9.16): el `tarifario_de_boletas` (lo que se boletea suelto, aparte del catálogo, D3), los `cobros_por_boletear` que deja el administrador, su reparto por cabaña (`cobros_por_boletear_lineas`, cada una con su boleta en `documentos_tributarios`) y quién cambió qué (`cobros_por_boletear_cambios`, E3: solo se agrega). Cerradas a la llave pública como la 184.

**Lo que no se borra.** Una cabaña con boleta no se edita ni se quita, y un cobro con boletas no se borra: lo cuida el motor (`facturacion/boletas/`); la llave de la línea a `documentos_tributarios` no tiene cascada. Un evento con boletas no se borra porque la guardia de borrado ya cuenta `documentos_tributarios` (la 184).

**Ojo con el orden:** va DESPUÉS de la 184 (usa `documentos_tributarios`). El número se reservó el 04-11 con la sesión «Eventia (Full)» (que usó la 186). La §30 y la §31 son la 185 y la 186 de las otras sesiones.

**Estado.** Escrita el 05-11-2026. **Aplicada en el laboratorio el 05-11-2026** (verificado: RLS encendido, `anon` y `authenticated` sin permisos, y `service_role` sin `UPDATE` ni `DELETE` en `cobros_por_boletear_cambios`). **En producción desde el 07-11-2026** (PR #310), antes del motor; ahí se le quitó a `service_role` el `UPDATE`, el `DELETE` y el `TRUNCATE` de `cobros_por_boletear_cambios`, que Supabase le da por defecto (el archivo de la 187 lo dice).

## 33. Migración 188: los permisos por cargo (05-11-2026)

(La §32 es la 187, de Facturación, que vive en el laboratorio.)

**Qué hace.** Dos tablas y dos funciones:
- `permisos_por_cargo` (`company_id`, `cargo`, `permiso`, `prendido`, `cambiado_por`, `cambiado_en`), llave (`company_id`, `cargo`, `permiso`). Guarda **solo lo que la empresa aparta de fábrica**: lo de fábrica vive en el motor (`auth/permisos.ts`) y es lo de hoy. La clave del permiso no lleva CHECK: el catálogo crece en el código.
- `permisos_por_cargo_cambios`: el registro (quién, con su nombre de ese día, cuándo, `accion` = `cambio` o `fabrica`, cargo, permiso y cómo quedó).
- `permisos_por_cargo_cambiar(...)` y `permisos_por_cargo_a_fabrica(...)`: cambian y anotan en un solo paso. Si el permiso queda como de fábrica, la fila se borra.
- Cerradas a `anon` y `authenticated`, con permiso a `service_role`; las funciones, solo `service_role`.

**Por qué.** Felipe, 05-11-2026: *"deberíamos transformar hoy todos los permisos existentes en pestañas que se puedan deslizar como botones"*. Plan y catálogo en el doc 22.

**Ojo con el orden del motor:** se aplica antes de subir el motor. Sin la 188 el motor no se cae: usa lo de fábrica (lo de hoy), pero la pantalla de permisos responde error al guardar.

**Estado.** Escrita el 05-11-2026, con su reversa. **Aplicada en el laboratorio el 05-11-2026** (verificado: solo `service_role` lee y escribe, las funciones solo para él, y una prueba de las dos funciones que se deshizo sola). **Falta en producción** (con el «a producción» de Felipe, antes del motor).

## 34. Migración 191: lo ya facturado fuera de Eventia (07-11-2026)

**Qué hace.** Una tabla, `eventos_facturados_fuera`: un evento por fila (`quotation_id` es la llave, con cascada), con `company_id`, quién lo marcó (`marcado_por`, id de sesión sin llave, y `marcado_por_nombre` congelado) y cuándo. Cerrada a `anon` y `authenticated`, con permiso a `service_role`, como la 184 y la 187.

**Por qué.** Felipe, 07-11-2026: *"yo te puedo dar el check de lo que ya está facturado"*. Medido ese día en producción: «Por facturar» mostraría 48 eventos ($265 millones) facturados a mano o boleteados en Facto, sin que Eventia lo sepa. Doc 19 §9.24.

**Ojo con el orden del motor:** se aplica antes de subir el motor que la usa. Sin la 191, «Por facturar» responde error (lee la tabla en cada carga).

**Estado.** Escrita el 07-11-2026, con su reversa. El 190 queda para Oportunidades (parte 3 de la decisión 119). **Aplicada en el laboratorio el 07-11-2026** (verificado: RLS encendido y sin políticas, `anon` y `authenticated` sin permisos, `service_role` escribe). **En producción desde el 07-11-2026** (PR #310), junto con la 184, la 187 y la 189, antes del motor.

## 35. Migración 192: la nómina del SII (08-11-2026)

**Qué hace.** Tres tablas sin `company_id` (son datos públicos, de nadie): `sii_cargas` (cada carga: cuándo empezó y terminó, `estado` «cargando», «lista» o «fallo», cuántas empresas lleva, el error y quién la pidió), `sii_contribuyentes` (una fila por empresa con actividades vigentes: `rut` sin dígito como llave, `dv`, la razón social, el giro propuesto, los códigos de sus actividades en `actividades`, la dirección, la comuna, la ciudad y la `carga_id` que la dejó) y `sii_actividades` (el diccionario de códigos, unas setecientas). Cerradas a `anon` y `authenticated`; solo el motor.

**Por qué.** Felipe, 07-11-2026: *"¿cómo lo podemos hacer para que al momento de facturar, el sistema cargue todo solo con el RUT? ¿se podrá?"*. Doc 19 §9.25 y §9.27.

**Tamaño.** Unos 1,7 millones de filas, cerca de 300 MB. **Fuera del respaldo diario** (`FUERA_DEL_RESPALDO`): ese respaldo arma el archivo entero en memoria. En producción, antes de cargarla, mirar el disco (regla del 29-10-2026); y aplicarla solo con el motor que ya la deja fuera del respaldo (si no, el de las 7 AM intentaría meterla y se caería).

**Estado.** Escrita el 08-11-2026. Aplicada en el laboratorio el 08-11-2026. **En producción desde el 08-11-2026** (PR #312), aplicada antes del motor; vacía hasta «Cargar la nómina del SII», que se aprieta con el motor nuevo arriba. Desde el 16-11-2026 (doc 19 §9.50, sin migración) `sii_contribuyentes` guarda también las organizaciones sin fines de lucro sin actividades, con `giro` nulo y `actividades` vacío (unas 348 mil filas más, unos 70 a 75 MB).

## 36. Migración 193: lo recibido de los proveedores (08-11-2026)

**Qué hace.** Una tabla, `documentos_recibidos`: lo que trae el Libro de Compras de facturacion.cl para cada empresa (`company_id`, con cascada), una fila por emisor, tipo y folio (llave única), con el mes (`periodo` AAAA-MM), la razón social del emisor, la fecha, el neto, lo exento, el IVA, el total, el enlace del PDF, la recepción y el acuse del SII, el tipo de compra y cuándo se trajo. Cerrada a `anon` y `authenticated`; el motor lee, inserta y pone al día (no borra).

**Por qué.** Felipe, 07-11-2026: *"¿ya trajiste las facturas recibidas? ¿eso funcionará?"*. Doc 19 §9.25 y §9.28.

**Ojo con el orden del motor:** «Recibidos» lee la tabla al abrirse: se aplica antes de subir el motor que la usa.

**Estado.** Escrita el 08-11-2026. Aplicada en el laboratorio el 08-11-2026. **En producción desde el 08-11-2026** (PR #312), antes del motor; ahí se le quitaron a `service_role` el `DELETE` y el `TRUNCATE`, que Supabase de producción da en cada tabla nueva (la migración lo dice desde ese día).


## 37. Migración 194: tus facturas anteriores (08-11-2026)

**Qué hace.** Dos tablas de cada empresa (`company_id`, con cascada): `lecturas_de_facturas_anteriores` (cada vez que se apretó «Leer mis facturas anteriores»: cuándo empezó y terminó, `estado` «leyendo», «lista» o «fallo», cuántas facturas había que pedir y entre qué folios, cuántas se pidieron, cuántas trajeron su PDF, cuántos clientes salieron, el error y quién la pidió) y `receptores_de_facturas_anteriores` (un cliente por RUT, llave `company_id` + `rut`: la razón social, el giro, la dirección, la comuna y la ciudad de su factura más nueva, con su tipo, folio y fecha). Cerradas a `anon` y `authenticated`; el motor lee, inserta y pone al día, y no borra (sin `DELETE` ni `TRUNCATE` también donde Supabase da todo por defecto).

**Por qué.** Felipe, 08-11-2026: *"¿qué pasó con buscar los datos solo con el RUT?"*. Doc 19 §9.25 (paso 2) y §9.29: lo que se usó de verdad en cada factura, también para las agrupaciones que no están en la nómina del SII.

**Tamaño.** Unos cientos de filas: van en el respaldo diario.

**Estado.** Escrita el 08-11-2026. Aplicada en el laboratorio el 08-11-2026. **No está en producción.**

## 38. Migración 195: aceptar o reclamar lo recibido (08-11-2026)

**Qué hace.** Una tabla, `acuses_de_recibidos`: cada vez que el administrador apretó «Aceptar» o «Reclamar» en «Recibidos» (`company_id`, con cascada; el emisor, el tipo y el folio del documento; `accion` «aceptar» o «reclamar»; `resultado`, lo que respondió facturacion.cl; el mensaje; quién y cuándo). Índice por documento. Cerrada a `anon` y `authenticated`; el motor solo lee e inserta: sin `UPDATE`, `DELETE` ni `TRUNCATE`, también donde Supabase da todo por defecto.

**Por qué.** Felipe, 08-11-2026: *"a producción y luego con lo que falta"*: el paso 3 de «Recibidos» (doc 19 §9.25 y §9.30). Aceptar o reclamar una factura ante el SII tiene efecto legal: queda anotado quién lo hizo.

**Estado.** Escrita el 08-11-2026. Aplicada en el laboratorio el 08-11-2026. **No está en producción.**

## 39. Migración 222: el proveedor ya coordinado (30-11-2026)

(Las 196 a 221 se anotan en sus documentos de módulo.)

**Qué hace.** Una tabla, `coordinacion_de_proveedores` (`company_id`, `quotation_id`, `supplier_id`, `coordinado_por`, `coordinado_por_nombre`, `coordinado_en`), única por (`quotation_id`, `supplier_id`). Cerrada a `anon` y `authenticated`; a `service_role`, `select`, `insert` y `delete`. Reversa: `222_coordinacion_de_proveedores_reversa.sql`.

**Por qué.** El Dashboard operativo (mapa 13 §5.H): qué proveedor de cada evento ya se coordinó. Qué proveedor hace cada servicio fijo ya estaba en la receta; la marca no existía.

**Estado.** Escrita el 30-11-2026 (rama `feature/dashboard-operativo`). Va antes del motor.

### Migración 290 · Los impuestos del mes (01-01-2027, solo laboratorio)

**Qué hace.** La tabla `impuestos_meses`: por empresa y mes, el resumen del registro del SII, los anticipos, los honorarios, la UTM, lo presentado y lo pagado. Cerrada a la llave pública. Reversa: `290_impuestos_del_mes_reversa.sql`. Doc 29 §9.

### Migración 291 · Lo que se cruza solo (01-01-2027, solo laboratorio)

**Qué hace.** Dos funciones, sin tablas: `banco_lo_propio` (RUT y nombre de la empresa, con qué proveedores se ha cruzado cada cobro y lo que alguien deshizo) y `banco_cruzar_solos` (cruza una lista con `banco_cruzar`; si uno no se puede, sigue). Cerradas a la llave pública. Reversa: `291_cruce_automatico_reversa.sql`. Doc 29 §8.7.

### Migración 289 · El banco y sus cruces (01-01-2027, solo laboratorio)

**Qué hace.** `banco_cuentas` (saldos, sin número de cuenta), `banco_movimientos` y `banco_cruces` (con qué se cruzó cada uno; deshacer no borra), y cinco funciones: lo pendiente, lo por pagar, lo cruzado del mes, cruzar y cargar. Usa `documentos_recibidos` (193). Cerradas a la llave pública. Reversa: `289_banco_y_cruces_reversa.sql`. Doc 29 §8.

### Migración 288 · Los pagos de Aloha que entran solos (28-12-2026)

**Qué hace.** En `pagos_de_aloha`: `pagado_el` (el día del pago según Aloha), `entrada` (cómo entró a la caja; solo suma `en_caja`), `motivo` (por qué espera decisión) y `anulacion` (anulado en Aloha con su caja cerrada), y un índice de lo que falta decidir. Reversa: `288_pagos_de_aloha_solos_reversa.sql`.

**Por qué.** Doc 26 §7.5: los pagos de cabañas entran solos a la caja.

**Ojo con el orden del motor:** la caja lee estas columnas siempre, con la entrada prendida o apagada: se aplica antes de subir el motor.

**Estado.** Escrita y aplicada en el laboratorio el 28-12-2026. En producción, no.

### Migración 282 · `quotations.exclusividad` (26-12-2026)

**Qué hace.** Una columna sí o no, apagada de fábrica: el recinto es solo de ese evento. No cambia el total.

**Por qué.** La exclusividad incluida sin costo no quedaba en ninguna parte y Bela invitó a clientes un día cerrado (doc 28 §82).

**Ojo con el orden del motor:** Bela la lee en cada respuesta: se aplica antes de subir el motor.

**Estado.** Escrita el 26-12-2026. Aplicada en el laboratorio el 26-12-2026; en producción, todavía no.

### Migración 254 · `quotations.monto_cerrado` (17-12-2026)

**Qué hace.** Una columna opcional con lo que se cobra, con IVA y sin propina. NULL = el total sale de los servicios. Si tiene valor, es mayor que cero.

**Por qué.** Las licitaciones con precio adjudicado cuyos servicios cambian después (doc 27).

**Estado.** Solo en el laboratorio. En producción va antes del motor.

### 286 · Contabilidad y caja (28-12-2026)

**Qué hace.** Seis tablas `contabilidad_*` (cuentas, asientos, líneas, movimientos del banco sin asiento, proyección y cargas), cuatro funciones y el módulo propio `contabilidad` para la empresa 1.

**Por qué.** El resultado, la caja y el balance dentro de Eventia, con las mismas cuentas de Clay (doc 29).

**Estado.** En las dos bases desde el 28-12-2026.

### 287 · El forecast se calcula solo (28-12-2026)

**Qué hace.** La tabla `contabilidad_forecast` (reglas por empresa, el mes elegido para cada pago y lo por cobrar y por pagar) y tres funciones: leer de los libros lo que el cálculo necesita, reemplazar la proyección de una vez y cambiar el mes de un pago.

**Por qué.** El forecast sale cada día de lo cerrado, no de una foto (doc 29 §3.1).

**Estado.** En las dos bases desde el 28-12-2026. Las reglas se cargan a mano.
