# Mapa: Clientes y contactos

> **Estado: verificado una vez contra el código** (commit 0de0ddb, 11-09-2026). **Actualizado el 16-10-2026: el aviso de cliente parecido** (portero en `POST /clients`, flujo A y regla 26). **Actualizado el 04-11-2026: las razones sociales de cada cliente** (migración 184: a quién se factura, varias por cliente; rutas en §3, flujo G, regla 27 y zona 17; en el laboratorio). **Actualizado el 04-11-2026 en la noche: la factura las guarda al emitir** (flujo G, paso 5). Falta la etapa de completar lo que no quedó escrito. Parte del atlas de docs/arquitectura/mapa; el índice es 00_MAPA_DEL_SISTEMA.md. **Actualizado el 04-11-2026: con el mismo correo y el mismo nombre ya no se puede «crear igual»** (flujo A paso 3, regla 26). Actualizado el 05-11-2026 con los tipos de cliente de cada cargo (doc 22 §9.8): la pantalla de Clientes deja solo los tipos que el cargo trabaja y el motor no deja editar ni borrar los demás. Actualizado el 06-11-2026: la ficha 360 (`GET /clients/:id/summary`) es de la sección Clientes (doc 22 §4.3). **Los datos de facturación y las razones sociales, en producción desde el 07-11-2026** (PR #310). **Actualizado el 19-11-2026: el convenio del cliente y sus documentos** (doc 24, migración 211, solo en el laboratorio): flujo H, rutas en §3, tablas en §4, zona 18. **Y el edificio de color** (doc 24 §7, 19-11-2026): `GET /clients` y `GET /quotations` traen la marca del convenio (flujo H paso 7, zona 19). El convenio y el edificio, en producción desde el 19-11-2026 (PR #390). **Actualizado el 19-11-2026: la declaración de representación** (doc 24 §8, migración 212, solo en el laboratorio): la casilla de la página pública, `convenios.declara_representacion` y la línea de la constancia del PDF. **Actualizado el 24-11-2026: «Es otro cliente» en el aviso en vivo ya no guarda** (flujo A paso 3, regla 26; José Araya). **Actualizado el 02-01-2027: la cuenta del cliente** (doc 19 §9.97: lo que debe, con y sin factura, en la ficha; flujo B paso 6, ruta en §3; en el laboratorio).

## 1. Qué hace

Es la libreta comercial de la empresa. Separa dos cosas: **el cliente**, que es quien compra (un colegio, una empresa, una iglesia o una persona particular), y **sus personas de contacto**, que son quienes hablan por él. Cada evento parte acá: al cotizar se elige el cliente y el **mandante**, que es la persona que encarga ESE evento.

La usan todos los cargos. Recepción busca teléfonos y mira el historial para atender el mostrador. Los vendedores crean clientes y cotizan desde la ficha. Administración mira la **ficha 360**: total cotizado y vendido, conversión, ticket promedio, saldo pendiente, satisfacción y aviso de "cliente dormido". Los **tipos de cliente** (Particulares, Empresas, "Club Adulto Mayor", etc.) son un catálogo que arma cada empresa.

Desde el 30-07-2026 rige "correos a personas y punto": la correspondencia de cotizaciones, pagos, encuestas y seguimiento se le escribe a la persona, no a la ficha. Cada persona que crea el motor nace además con su enlace secreto al portal (`portal_token`).

## 2. Pantallas y rutas de la app

| Ruta de la app | Componente principal | Archivo | Qué hace el usuario ahí | Rol que la ve |
|---|---|---|---|---|
| `/clients` | `ClientsPage` | `frontend/src/pages/ClientsPage.tsx` | Lista con buscador (por nombre, tipo, el espejo de la ficha y todas las personas con sus correos, vía `matchesSearch`), filtro de **segmento comercial** (`MultiSelect`) y **chips de tipo con su conteo** (cada chip filtra). Columnas fijas: Cliente con su contacto (`principalDe`), Tipo, Contacto (correo y teléfono), N° de cotizaciones. Al pinchar la fila se abre la ficha. Los filtros de tipo y segmento quedan guardados por usuario en `localStorage`; la búsqueda también se guarda, pero con una clave común (`eventia_clients_search`), no por usuario | todos (`SECTION_ROLES.clients` = `ALL_ROLES`) |
| `/clients` (vista "Nuevo Cliente", estado `showForm`) | `ClientsPage` | mismo archivo | Formulario **solo para crear**: nombre, tipo (`SelectWithSearch`), persona principal con correo y teléfono, notas. Abajo del tipo va el panel "Gestionar tipos…": crear, subir y bajar con ↑↓, y eliminar los que no tienen clientes (`ConfirmInline`) | todos |
| `/clients/:id` | `ClientDetailPage` | `frontend/src/pages/ClientDetailPage.tsx` | **Ficha 360**: seis indicadores, un lápiz para nombre y tipo, notas editables, personas (agregar, editar, eliminar, estrella de principal, clic que **copia** el correo o el teléfono), historial de cotizaciones con visor (`QuotationViewer`; el N° de cada cotización abre su ficha `/negocio/:id`, 14-10-2026), botón **Eliminar cliente** (solo si no tiene cotizaciones) | ver, editar ficha y personas, eliminar: todos. "Nueva cotización", y el lápiz y el duplicar de cada cotización: `SECTION_ROLES.quotations_edit` (vendedor en adelante), con la variable `puedeEditar` |
| `/clients/:id` (tarjetas «Convenio» y «Documentos del cliente», doc 24, 19-11-2026) | `FichaDeConvenio` → `TarjetaConvenio`, `DocumentosDelCliente` | `frontend/src/components/clientes/` | Solo en clientes que NO son particulares (`client_types.es_particular`). «Convenio»: chip de una palabra (Sin convenio · Enviado · Firmado) con el detalle en una línea chica; «Enviar convenio»/«Reenviar», «Subir firmado», «Ver convenio» y, si falta el PDF, «Generar PDF». Sin plantilla en la empresa, la tarjeta no aparece. «Documentos del cliente»: lista con fecha, «Agregar documento» (también soltando archivos) y borrar con `ConfirmInline`; el convenio firmado llega solo y no se borra | quien tiene la sección Clientes (`permisos.includes('clientes')`: vendedor, operaciones y administrador de fábrica) |
| `/convenio/:token` (doc 24) | `ConvenioPublicoPage` | `frontend/src/pages/portal/ConvenioPublicoPage.tsx` | Página pública sin sesión: nombre y marca de la empresa dueña, beneficios, «Leer el convenio completo» (`Modal`), formulario con los datos que llenan los huecos del contrato (RUT con `RutInput`), casilla «Declaro que tengo facultades para representar a la empresa y acepto el convenio en su nombre.» (doc 24 §8; manda `acepto` y `declaro_representacion`) y «Aceptar convenio». Enlace usado: «Este convenio ya fue firmado» con la fecha | cualquiera con el enlace |

Pantallas de otros mapas que crean o leen clientes y personas:

| Ruta | Componente | Qué toca de este módulo | Mapa |
|---|---|---|---|
| `/quotation-form`, `/quotation-form/:id` | `QuotationForm` | Selector de cliente (`clientsQueryOptions`), modal para crear cliente (`createClient`), selector de mandante con "+ Nuevo contacto" (`getClientContacts`, `createClientContact`) | 01 |
| `/requests` | `RequestsPage` → `RequestForm` | Selector y modal para crear cliente, persona de contacto del cliente elegido (`getClientContacts`) | 01 |
| `/public-quotation/:company_id` | `CreateQuotationPublic` | Tipos de la empresa sin sesión (`getClientTypesPublic`); si el tipo no incluye "particular", pide el nombre de la organización | 01 y 11 |
| `/quotations`, `/negocio/:id` | `QuotationsPage` (`contactOf`), `NegocioPage` (`contactoDe`) | Muestra el contacto del mandante; WhatsApp y copiar datos; el mensaje de confirmación de "Enviar cotización" | 02 |
| `/post-venta` | `PostVentaPage.fetchEvents`, `SelectorDeContacto` | `getClients` para tipo y contacto de cada evento; desde el 29-10-2026, el mandante como lista plegable en la ficha (la misma de `/negocio/:id`), con «+ Nuevo contacto» (`getClientContacts`, `createClientContact`; en Particulares con su persona no se ofrece, regla 10) | 04 |
| `/consultas` | `ConsultasPage` | "Convertir" crea o encuentra al cliente y refresca `["clients"]` | 11 |
| `/dashboard` y analítica | `DashboardPage`, `NewAccount`, `TopClientsBy*Stats`, `RecurringClientsStats`, `RevenueByClientTypeStats` | `getClientTypeColor`; `NewAccount` usa `getClients` para saber si ya hay clientes | 13 |

## 3. Endpoints del motor

Todas las rutas pasan por `AuthGuard` y `RolesGuard` globales (`api-rest/src/app.module.ts`). Ninguna ruta del módulo lleva `@Roles`, y la regla de `RolesGuard` para una ruta sin `@Roles` es que "basta la sesión".

| Método y ruta | Controller y método | Service | Quién lo llama desde la app | Roles o @Public |
|---|---|---|---|---|
| `GET /clients/types` | `ClientsController.findTypes` | `ClientsService.findTypes` → `ClientsRepository.findTypes` | `getClientTypes` vía `clientTypesQueryOptions` (`services/clientTypes.service.ts`) ← `ClientsPage`, `ClientDetailPage`, `QuotationForm`, `RequestForm` | solo sesión |
| `GET /clients/types/public/:company_id` | `ClientsController.findTypesPublic` | `ClientsService.findTypes` | `getClientTypesPublic` ← `CreateQuotationPublic` | `@Public`, sin `@Throttle` propio: solo el techo general del `ThrottlerGuard` global (300 por minuto por IP, `app.module.ts`) |
| `POST /clients/types` | `ClientsController.createType` | `ClientsService.createType` → `ClientsRepository.createType` | `createClientType` ← `ClientsPage.handleCreateType` | solo sesión |
| `DELETE /clients/types/:id` | `ClientsController.removeType` | `ClientsService.removeType` → `ClientsRepository.removeType` | `deleteClientType` ← `ClientsPage.handleDeleteType` | solo sesión |
| `PATCH /clients/types/reorder` | `ClientsController.reorderTypes` | `ClientsService.reorderTypes` → `ClientsRepository.reorderTypes` | `reorderClientTypes` ← `ClientsPage.moveType` | solo sesión |
| `POST /clients` | `ClientsController.create` | `ClientsService.crearDesdePantalla` (**portero, 16-10-2026**: si `ClientsService.coincidencias` encuentra un cliente parecido responde **409 `CLIENTE_PARECIDO`** con las coincidencias; con `confirmado: true` no pregunta, salvo un cliente con el mismo correo y el mismo nombre, `esElMismoCliente`, 04-11-2026) → `ClientsService.create` (siembra a la persona principal) | `createClient(datos, confirmado)` (`services/clients.service.ts`) ← `useCrearCliente` (`hooks/useCrearCliente.tsx`) ← `ClientsPage.handleSubmit`, `QuotationForm.handleCreateClient`, `RequestForm.handleCreateClient` | `@Roles(RECEPTION_AND_UP)` |
| `POST /clients/coincidencias` (16-10-2026) | `ClientsController.revisar` (`@HttpCode(200)`, `RevisarClienteDto`: los cinco datos, sin `@IsEmail` porque pueden venir a medio escribir) | `ClientsService.coincidencias` (no crea nada) | `revisarCliente` ← `useCrearCliente`, mientras se escribe | `@Roles(RECEPTION_AND_UP)` |
| `GET /clients` | `ClientsController.findAll` | `ClientsService.findAll` → `ClientsRepository.findAll`; después `MarcasDeConvenio.enClientes` suma `convenio` (estado y fechas) a los clientes con convenio enviado o firmado, con UNA consulta por empresa (doc 24 §7) | `getClients` / `clientsQueryOptions` ← `ClientsPage`, `QuotationForm`, `RequestForm`, `PostVentaPage.fetchEvents`, `NewAccount` | solo sesión |
| `GET /clients/:id/summary` | `ClientsController.findSummary` | `ClientsService.findSummary` → `ClientsRepository.findSummary` | `getClientSummary` ← `ClientDetailPage` (queryKey `["clientSummary", id]`) | vendedor y arriba (`@Permiso('clientes')`, desde el 06-11-2026; antes, los cuatro cargos) |
| `GET /clients/:clientId/cuenta` (02-01-2027, sin migración) | `CuentaDelClienteController.de` (módulo `facturacion`) | `CuentaDelClienteService.de` → `CuentaDelClienteRepository` + `armarCuenta` (puro) | `getCuentaDelCliente` ← `CuentaDelCliente` (queryKey `["clientSummary", id, "cuenta"]`) | vendedor y arriba (`@Permiso('clientes')`); `cuenta: null` si el cargo no ve los montos de ese tipo; sin las cotizaciones con estrella que su cargo no ve |
| `PATCH /clients/:id` | `ClientsController.update` | `ClientsService.update` → `ClientsRepository.update` | `updateClient` ← `ClientDetailPage.saveHeader`, `saveNotes`, `syncPrimaryMirror` | solo sesión |
| `DELETE /clients/:id` | `ClientsController.remove` | `ClientsService.remove` → `ClientsRepository.remove` | `deleteClient` ← `ClientDetailPage.handleDeleteClient` | solo sesión |
| `GET /client-contacts?clientId=` | `ClientContactsController.findByClient` | sin service: `ClientContactsRepository.findByClient` | `getClientContacts` (`services/clientContacts.service.ts`) ← `QuotationForm`, `RequestForm`, `SelectorDeContacto` (fichas de la cotización y de Post-Venta) | solo sesión |
| `POST /client-contacts` | `ClientContactsController.create` | `ClientContactsRepository.create` (le pone `portal_token`) | `createClientContact` ← `ClientDetailPage.addContact`, `QuotationForm.addClientContact`, `SelectorDeContacto.agregar` (fichas de la cotización y de Post-Venta) | solo sesión |
| `PATCH /client-contacts/:id` | `ClientContactsController.update` | `ClientContactsRepository.update` | `updateClientContact` ← `ClientDetailPage.saveContactEdit` | solo sesión |
| `DELETE /client-contacts/:id` | `ClientContactsController.delete` | `ClientContactsRepository.delete` | `deleteClientContact` ← `ClientDetailPage.removeContact` | solo sesión |
| `POST /client-contacts/:id/primary` (body `client_id`) | `ClientContactsController.setPrimary` | `ClientContactsRepository.setPrimary` | `setPrimaryContact` ← `ClientDetailPage.makePrimary`, `ClientDetailPage.removeContact` | solo sesión |
| `GET /clients/:id/razones-sociales` (04-11-2026, migración 184) | `RazonesSocialesController.deCliente` (`ParseUUIDPipe`) | `RazonesSocialesService.deCliente` (verifica que el cliente sea de la empresa) → `RazonesSocialesRepository.deCliente` | `getRazonesSociales` (`services/razonesSociales.service.ts`) ← `DatosDeFacturacion` (queryKey `["razonesSociales", clientId]`) | `@Roles(...RECEPTION_AND_UP)` |
| `POST /clients/:id/razones-sociales` | `RazonesSocialesController.crear` (`CrearRazonSocialDto`: RUT con `RutChileno`, razón social obligatoria, largos de facturacion.cl, correos, referencias del SII) | `RazonesSocialesService.crear` (limpia con `datosDeFacturacionLimpios`; el mismo RUT dos veces → 409) | `createRazonSocial` ← `DatosDeFacturacion` | `@Roles(...SALES_AND_UP)` |
| `PATCH /clients/:id/razones-sociales/:id` | `RazonesSocialesController.editar` (`EditarRazonSocialDto`, todo opcional; el RUT y la razón social no se vacían) | `RazonesSocialesService.editar` → `RazonesSocialesRepository.editar` (filtra id, cliente y empresa) | `updateRazonSocial` ← `DatosDeFacturacion` | `@Roles(...SALES_AND_UP)` |
| `DELETE /clients/:id/razones-sociales/:id` | `RazonesSocialesController.borrar` | `RazonesSocialesService.borrar` → `RazonesSocialesRepository.borrar` | `deleteRazonSocial` ← `DatosDeFacturacion` (con `ConfirmInline`) | `@Roles(...SALES_AND_UP)` |
| `GET /clients/:id/convenio` (19-11-2026, doc 24, migración 211) | `ConveniosController.estado` | `ConveniosService.estado` → `ConveniosRepository` (`plantillaDe`, `vigente`, `documento`) | `getConvenio` (`services/convenios.service.ts`) ← `TarjetaConvenio` (queryKey `["convenio", id]`) | `@Roles(...SALES_AND_UP)` + `@Permiso('clientes')` |
| `POST /clients/:id/convenio/enviar` (body `contact_id`) | `ConveniosController.enviar` | `ConveniosService.enviar`: la persona debe ser del cliente y tener correo; enlace nuevo de 32 bytes, se guarda solo su huella; primero sale el correo (Resend, marca de la empresa, copia oculta al «Responder a») y después queda «enviado»; reenviar cambia la huella | `enviarConvenio` ← `TarjetaConvenio` (modal con `SelectWithSearch`) | `@Roles(...SALES_AND_UP)` + `@Permiso('clientes')` |
| `POST /clients/:id/convenio/firmado-en-papel` | `ConveniosController.firmadoEnPapel` (`FirmadoEnPapelDto`) | `ConveniosService.firmadoEnPapel`: el PDF ya subido (kind `client-document`), fecha no futura, vence = firma + vigencia | `subirConvenioFirmado` ← `TarjetaConvenio` | `@Roles(...SALES_AND_UP)` + `@Permiso('clientes')` |
| `POST /clients/:id/convenio/generar-pdf` | `ConveniosController.regenerarPdf` | `ConveniosService.regenerarPdf` (solo firmado en línea sin PDF) | `generarPdfDelConvenio` ← `TarjetaConvenio` («Generar PDF») | `@Roles(...SALES_AND_UP)` + `@Permiso('clientes')` |
| `GET /clients/:id/documentos` | `ConveniosController.documentos` | `ConveniosService.documentos` → `ConveniosRepository.documentos` | `getDocumentosDelCliente` ← `DocumentosDelCliente` | `@Roles(...SALES_AND_UP)` + `@Permiso('clientes')` |
| `POST /clients/:id/documentos` | `ConveniosController.agregarDocumento` (`AgregarDocumentoDto`) | `ConveniosService.agregarDocumento`: la ruta tiene que estar bajo `c<empresa>/client-documents/<cliente>/` | `agregarDocumentoDelCliente` ← `DocumentosDelCliente` | `@Roles(...SALES_AND_UP)` + `@Permiso('clientes')` |
| `DELETE /clients/:id/documentos/:id` | `ConveniosController.borrarDocumento` | `ConveniosService.borrarDocumento` (el convenio firmado vigente no se borra; el archivo sale del balde después) | `borrarDocumentoDelCliente` ← `DocumentosDelCliente` (con `ConfirmInline`) | `@Roles(...SALES_AND_UP)` + `@Permiso('clientes')` |
| `GET /convenio-publico/:token` | `ConvenioPublicoController.ver` | `ConveniosService.verPublico`: por la huella del enlace; del cliente solo la razón social; enlace malo o ajeno = el mismo 404 | `getConvenioPublico` ← `ConvenioPublicoPage` | `@Public`, `@Throttle` 20 por minuto por IP |
| `POST /convenio-publico/:token/aceptar` | `ConvenioPublicoController.aceptar` (`AceptarConvenioDto`: RUT con `RutChileno`, casilla `acepto: true`) | `ConveniosService.aceptar`: firma solo si sigue «enviado» (`actualizar(..., 'enviado')`) más un candado en memoria; guarda firmante, IP, navegador, texto lleno y su sha256; PDF con `ImpresoraDeConvenios` a `client_documents`; copia al firmante con el PDF y aviso al «Responder a» | `aceptarConvenio` ← `ConvenioPublicoPage` | `@Public`, `@Throttle` 5 por minuto por IP |

Usos dentro del motor, sin pasar por HTTP (`ClientsModule` exporta `ClientsService` y `ClientContactsRepository`):

| Pieza | La usa | Para qué |
|---|---|---|
| `ClientsService.findMatch` | `QuotationsService.createPublic`, `ConsultasService.convertir` | anti-duplicados, solo por correo |
| `ClientsService.create` | `QuotationsService.createPublic`, `ConsultasService.convertir` | crear cliente y sembrar a su persona. **Sin portero a propósito**: ahí no hay nadie a quien preguntar (regla 12) |
| `ClientsService.coincidencias` → `buscarCoincidencias` (`clients/coincidencias.ts`, puro) | `ClientsService.crearDesdePantalla` | clientes parecidos por correo, teléfono, nombre o dominio de institución; lee `ClientsRepository.paraCoincidir` (consulta propia, no la de `findAll`) y los dominios del equipo con `UsersRepository.findAll` |
| `ClientsService.findAll` | `AnalyticsService` (estadísticas del dashboard) | `totalClients = clients.length` |
| `ClientContactsRepository.findByClient` | `EnvioCotizacionService.correoDeDestino`, `ConsultasService.convertir` | destinatario del envío; ver si el consultante ya es persona del cliente |
| `ClientContactsRepository.create` | `ConsultasService.convertir` | agregar al consultante como persona no principal |

El módulo no tiene relojes ni manda correos propios.

## 4. Tablas de la base de datos

| Tabla | Qué guarda | Lee o escribe | Migración que la crea o modifica |
|---|---|---|---|
| `clients` | El cliente: `name`, `client_type` (el **nombre** del tipo, como texto), `notes`, `company_id`, `created_at`. **Espejo heredado**: `contact_person`, `email`, `phone` (ya no se muestran, pero siguen vivos). `address` es un dato muerto que se sacó del formulario. | escribe `ClientsRepository` (`create`, `update`, `remove`); lee `ClientsRepository`, `MarketingRepository` (`clientesPorTipo`, `tiposDeCliente`, `clientesSegmentables`), `QuotationsRepository.findAll` y `findPortalContact` (embebido), `PaymentsRepository.findAllPaymentsWithTransactions`, y `clients(name)` en `logistics.repository.ts`, `people.repository.ts` y `movil.service.ts` | `0_initial_models.sql` (con un CHECK de 6 tipos fijos, ver sección 12); índice `idx_clients_company` en `66_indices_de_consultas_calientes.sql`; espejo leído por los rellenos de `35`, `50`, `52` y `56` |
| `client_contacts` | Personas del cliente: `client_id` (FK con **CASCADE**), `company_id`, `name`, `email`, `phone`, `is_primary`, `portal_token` (UNIQUE), `created_at`. `UNIQUE (client_id, name)` | escribe `ClientContactsRepository`; lee `ClientsRepository.findAll` y `findSummary` (embebido), `ClientsRepository.findMatch`, `QuotationsRepository` (`resolveContactId`, `findContactById`, `findContactByName`, `findContactPortalToken`, `findPortalContact`), `MarketingRepository.contactosDeClientes`, `PaymentsRepository` (embebido `mandante`) | `34_client_contacts.sql` (la crea); `35_contacts_fields_and_backfill.sql` (`email`, `phone` y relleno desde `contact_person`); `36_primary_contact.sql` (`is_primary` e índice único parcial `uniq_primary_contact_per_client`); `48_portal_del_mandante.sql` (`portal_token`); `50_correos_a_personas.sql` (siembra personas y tokens); `52_adopcion_completa.sql` (muda correo y teléfono de la ficha a la principal); `56_persona_principal_garantizada.sql` |
| `razones_sociales` (04-11-2026) | A quién se le factura: un cliente puede tener VARIAS (Santo Tomás: el CFT y el Instituto Profesional). `client_id` (FK con **CASCADE**), `company_id`, `rut` (limpio, con CHECK), `razon_social` (1 a 100), `giro`, `direccion`, `comuna`, `ciudad`, `correo_facturacion`, `referencias_exigidas` (`text[]`, los códigos del SII), `origen` (`manual` u `orden_de_compra`), `creado_por` (id de sesión, sin llave). `UNIQUE (client_id, rut)` | lee y escribe `RazonesSocialesRepository` | `184_facturacion_electronica.sql`; en el laboratorio, `184b_laboratorio_razones_sociales.sql` mudó ahí la primera versión, que vivía en columnas de `clients` |
| `convenio_plantillas` (19-11-2026) | El convenio de cada empresa (UNA por empresa): `texto` con `{{variables}}` y la marca mínima (`#`, `##`, `- `, bloques de firma `___`), `beneficios` (jsonb), `vigencia_anios`, `correo_de_contacto`, `titulo`. Sin fila, la empresa no ofrece convenio. Valle del Sol (empresa 1) va sembrada con el formato base sin corregir | lee `ConveniosRepository`; nadie la escribe desde el motor (se edita por SQL) | `211_convenio_del_cliente.sql` |
| `convenios` (19-11-2026) | El convenio de un cliente: `estado` (`enviado`, `firmado`, `anulado`), `origen` (`en_linea`, `papel`), `token_hash` (sha256 del enlace, UNIQUE), a quién se envió, la firma (`firmado_at`, `vence_at`, firmante con RUT, cargo y correo), los datos de la empresa que llenan los huecos, `ip`, `user_agent`, `texto_firmado` y `texto_sha256`, `declara_representacion` (doc 24 §8, migración 212: `true` si quien aceptó en línea declaró tener facultades; `null` en lo firmado antes y en papel), `documento_id`. **Uno vigente por cliente**: índice único parcial `convenios_uno_vigente_por_cliente` | lee y escribe `ConveniosRepository` (sin borrar) | `211_convenio_del_cliente.sql`, `212_convenio_declaracion_de_representacion.sql` |
| `client_documents` (19-11-2026) | Documentos que cuelgan del cliente: `file_name`, `file_url` (ruta en el balde privado `c<empresa>/client-documents/<cliente>/…`), `categoria` (`convenio` u `otros`), quién lo subió | lee, agrega y borra `ConveniosRepository` | `211_convenio_del_cliente.sql` |
| `client_types` | Catálogo de tipos por empresa: `id`, `company_id`, `name`, `sort_order` (columnas deducidas del código; medidas el 02-10-2026: más `created_at`). Desde el 02-10-2026 toda empresa nueva nace con los 8 tipos de Valle del Sol (`SuperAdminRepository.sembrarTiposBase`, mapa 15; migración 117 rellenó las vacías) | lee y escribe `ClientsRepository` (`findTypes`, `createType`, `reorderTypes`, `removeType`) | **no hay migración en `docs/migrations`**. Nació en el commit `3b17b4d` del 21-07-2026 y `sort_order` llegó en `d9d31b8`. Ver secciones 11 y 12 |
| `quotations` (`client_id`, `client_contact_id`, `contact_name`, `quotation_status`) | Vínculo cotización ↔ cliente, y cotización ↔ mandante. `client_contact_id` va con **ON DELETE SET NULL**. `quotations.client_id` no tiene CASCADE, así que la base bloquea borrar un cliente con cotizaciones | lee `ClientsRepository.findAll` (embebido `quotations(id, quotation_status)`), `findSummary` y `remove` (conteo); lo escribe el cotizador (mapa 01) | `0_initial_models.sql`; `contact_name` en `33_quotation_contact_name.sql`; `client_contact_id` en `48` y `50`; índice `idx_quotations_company_client` en `66` (existe "para la ficha 360") |
| `payments` | Cuotas; la ficha suma las que están `pendiente` o `vencido` | lee `ClientsRepository.findSummary` | mapa 03 |
| `customer_satisfaction_survey_responses` | Respuestas de encuesta (`answers`) que dan el promedio de satisfacción | lee `ClientsRepository.findSummary` | mapa 14 |
| `consultas.client_type` | Tipo de cliente de las consultas del embudo | lee `ClientsRepository.removeType` (frena el borrado) | `104_modulo_consultas.sql` (mapa 11) |
| `portal_receipts.client_contact_id` | Qué persona subió un comprobante; FK con **ON DELETE SET NULL** | nadie de este módulo; le afecta borrar una persona | `49_comprobantes_portal.sql` (mapa 03) |

## 5. Flujos principales

### A. Crear un cliente con su persona principal (la "garantía de nacimiento")

1. En `ClientsPage.handleSubmit`, el portero de la app (`phoneProblem`, `emailProblem` de `utils/phone`) revisa el correo y el teléfono de la persona.
2. La app arma un solo envío: los datos de la ficha, más `email` y `phone` (que llenan el espejo de la ficha), más `contact_person`, `contact_email` y `contact_phone`. En Particulares sin nombre de persona, la persona se llama como el cliente.
3. `createClient` → `POST /clients` → `ClientsController.create`, que registra el envío con `logSafe` → `ClientsService.create`.
4. `ClientsService.create` separa `contact_email` y `contact_phone`, y `ClientsRepository.create` inserta en `clients` con el `company_id` de la sesión.
5. Luego `ClientContactsRepository.create` inserta la persona con `is_primary: true`. Nombre: `contact_person`, o el nombre del cliente. Correo: `contact_email`, o `email`. Teléfono: `contact_phone`, o `phone`. `portal_token` se genera con `randomBytes(32)`. **Si esta parte falla, solo se registra el error y el cliente queda creado igual** ("best-effort").
6. La app invalida `["clients"]`. En el motor, `PanelInvalidationInterceptor` borra de la memoria el panel de análisis de la empresa (pasa con cualquier POST, PATCH o DELETE exitoso).

Este mismo camino lo recorren el modal del cotizador y el de `RequestForm` (mapa 01), además de `QuotationsService.createPublic` y `ConsultasService.convertir` en el motor.

**El aviso de cliente parecido (16-10-2026, Felipe: "veamos cómo evitar duplicidades" → "sí, ármalo así").** Las tres pantallas crean con la misma pieza, `useCrearCliente` (`frontend/src/hooks/useCrearCliente.tsx`):

1. **Mientras se escribe** (Felipe, 16-10: *"mejor cuando apenas termine de escribir, es más rápido"*): 700 ms después de la última tecla, si hay un dato completo (`datosParaRevisar`: un correo con dominio, un teléfono de 8 dígitos o más, un nombre de 3 letras o más), `revisarCliente` → `POST /clients/coincidencias` → `ClientsService.coincidencias`, sin crear nada; si hay coincidencias, el aviso aparece en la ventana antes de apretar «Crear Cliente». Cada revisión lleva un turno: una respuesta vieja no pisa a una nueva. Si falla, no avisa: el portero del paso 2 igual revisa al crear.
2. Al crear, `createClient` → `POST /clients` → `ClientsService.crearDesdePantalla`, que antes de crear llama `ClientsService.coincidencias`: `buscarCoincidencias` compara contra todos los clientes de la empresa por **correo** (ficha o personas), **teléfono** (últimos 9 dígitos), **nombre** (trigramas ≥ 0,75, o un nombre de 2 palabras metido entero en el otro) y **dominio de institución** (nunca gmail, hotmail y similares, ni el dominio del propio equipo, que Recepción usa de relleno). Devuelve hasta 3, primero las que calzan por correo. Si el correo o el teléfono calzan exacto, los parecidos **solo por dominio** se descartan (Felipe, 16-10: con judiaz@ccu.cl salían CCU y además el Sindicato CCU).
3. Si hay coincidencias, NO crea: responde 409 `CLIENTE_PARECIDO`. La pantalla muestra `AvisoClienteExistente` (`components/clientes/`) dentro de la misma ventana, con los textos de `utils/avisoCliente.ts`: con un parecido, una frase ("Es July Díaz, contacto del cliente «CCU». ¿Es el mismo cliente?", sin el N° de cotización); con varios, **una lista para elegir** con el más probable marcado y un solo juego de botones que actúa sobre el marcado (Felipe, 16-10: "¿cómo fusionamos el aviso?"). Tres salidas (palabras de Felipe): **Usar este cliente** (elige el existente y marca a la persona que calzó como contacto), **Sumar como contacto a este cliente** (`createClientContact`; si ya era contacto, solo lo usa; no aparece en Particulares, regla 10) y **Es otro cliente, crear igual** (`createClient(datos, true)` → `confirmado`). **Desde el 04-11-2026 esa tercera salida no aparece si una coincidencia calza por correo Y por nombre** (`permiteCrearIgual` en la pantalla, `esElMismoCliente` en el motor, que con `confirmado` vuelve a responder 409 solo con esas): en su lugar una línea dice que es ese cliente y que se corrija su ficha. Caso que lo motivó: el Hospital de Bulnes triplicado el 02-11 (Recepción eligió «crear igual» dos veces; la segunda, con el correo exacto de la ficha creada un minuto antes, solo para cambiar el tipo). Con el mismo correo y otro nombre sigue pudiendo crear. **Desde el 24-11-2026, si el aviso salió mientras se escribía, esa salida dice «Es otro cliente, seguir llenando» y NO crea**: cierra el aviso, deja la ventana abierta y anota esos clientes como descartados (`descartadas` en `useCrearCliente`, `sinLasDescartadas` en `utils/avisoCliente.ts`); no vuelven a avisar mientras la ventana siga abierta y el cliente se crea recién con «Crear Cliente». Si al crear el portero solo encuentra descartados, se crea con `confirmado` sin volver a preguntar; si encuentra otros, el aviso sale de nuevo y ahí «crear igual» sí crea (ya se terminó de escribir). Caso que lo motivó (Felipe, 24-11: *"pinché crear igual y en vez de dejarme continuar cerró con la información que alcancé a colocar"*): José Araya, correo @udec.cl, el aviso salió por dominio a medio formulario. Las tres salidas arman el cliente con la misma revisión de la pantalla (`armar`: en Clientes, el portero de teléfono y correo del 30-07).
4. En Clientes, usar o sumar abre la ficha del cliente existente. En el cotizador y en Recepción, el cliente queda elegido y el contacto marcado; al crear uno nuevo también queda marcada su persona principal.
5. El botón "Crear Cliente" de las tres ventanas queda bloqueado mientras guarda (tanda A3).

### B. La ficha 360

1. `ClientDetailPage` hace `useQuery(["clientSummary", id])` → `getClientSummary` → `GET /clients/:id/summary` → `ClientsService.findSummary` → `ClientsRepository.findSummary`.
2. Primera tanda en paralelo: `clients` con `client_contacts(...)` embebido, y las `quotations` del cliente ordenadas por `event_date` descendente.
3. Segunda tanda en paralelo, solo si hay cotizaciones: las `payments` en estado `pendiente` o `vencido`, y las `customer_satisfaction_survey_responses` de esas cotizaciones.
4. La app calcula todo lo demás:
   - vendidas = `aceptada` + `realizada`; consideradas = todas menos `solicitada`;
   - conversión = vendidas / consideradas; ticket promedio = vendido / vendidas;
   - saldo pendiente: suma de cuotas impagas, y "debe $" en cada cotización;
   - recencia: `created_at` más reciente; **dormido si pasan más de 180 días**;
   - satisfacción: promedio de los promedios de cada encuesta, contando solo las respuestas numéricas entre 1 y 5.
5. Pinchar una cotización → `queryClient.fetchQuery(["quotation", id])` → `QuotationViewer`. **El N° (#601) es un enlace a la ficha de la cotización** (`/negocio/:id`, con `stopPropagation` para no abrir también el visor; Felipe, 14-10-2026: "en el cliente si pincho el #601 me debería llevar de vuelta"). El lápiz lleva a `/quotation-form/:id`, el botón duplicar a `/quotation-form` con `state.duplicateFrom`, y "Nueva cotización" a `/quotation-form` con `state.clientId`.
6. **La cuenta del cliente (02-01-2027, doc 19 §9.97):** arriba de «Cotizaciones», `CuentaDelCliente` lee `GET /clients/:clientId/cuenta`. Lo que debe es el mismo saldo de cuotas del paso 4; lo que ya tiene factura sale de la cadena de documentos tributarios de sus eventos menos lo pagado. Vive en el módulo `facturacion` porque ese módulo ya importa `clients`, y no al revés. Cuelga de la llave del resumen: invalidar `clientSummary` refresca las dos.

### C. Personas y contacto principal (desde la ficha)

- **Agregar** (`addContact`): pasa por el portero de teléfono y correo → `createClientContact` (la primera persona queda como principal) → si es la primera, `syncPrimaryMirror` escribe `clients.contact_person` con `PATCH /clients/:id`.
- **Editar** (`saveContactEdit`): `PATCH /client-contacts/:id` con nombre, correo y teléfono. Si era la principal y cambió el nombre, se sincroniza el espejo. **Solo el nombre**: el correo y el teléfono de la ficha no se tocan.
- **Marcar principal** (`makePrimary`, estrella) → `POST /client-contacts/:id/primary` → `ClientContactsRepository.setPrimary` quita la marca a la principal actual del cliente y marca la nueva (dos UPDATE seguidos) → `syncPrimaryMirror`.
- **Eliminar** (`removeContact`) → `DELETE /client-contacts/:id`. Si era la principal, la app asciende a la siguiente con `setPrimaryContact` y actualiza el espejo; si no queda nadie, el espejo queda vacío.
- **Efecto en la base al borrar una persona**: `quotations.client_contact_id` y `portal_receipts.client_contact_id` quedan en NULL (migraciones 48 y 49). Sus cotizaciones pierden el mandante vinculado y su enlace de portal deja de existir.
- **Particulares = una sola persona**: con una persona, "Agregar contacto" desaparece. `saveHeader` no deja cambiar a Particulares una ficha con más de una persona.
- Tras cada cambio se invalidan `["clientSummary", id]` y `["clients"]`.

### D. Tipos de cliente

1. Las pantallas con sesión (`ClientsPage`, `ClientDetailPage`, `QuotationForm`, `RequestForm`) leen con `clientTypesQueryOptions` (queryKey `["clientTypes"]`). Si el motor no responde, se usan los 6 de `constants/clientTypes.ts` con ids negativos. `CreateQuotationPublic` usa `getClientTypesPublic` y, si falla, la misma lista fija.
2. **Crear** (`ClientsRepository.createType`): el nombre recortado no puede ir vacío. Si ya existe (sin distinguir mayúsculas), devuelve el existente. Si no, se agrega con `sort_order` = máximo + 1.
3. **Reordenar** (`moveType`): la app intercambia el orden en la caché al instante y manda los ids en el orden final. `reorderTypes` descarta los ids que no son de la empresa y guarda del 1 al N, un UPDATE por tipo. Si falla, la app vuelve a pedir el orden.
4. **Eliminar** (`removeType`): busca el tipo de la empresa y cuenta los `clients` con ese `client_type` (**por nombre**) → 409 "está en uso por N cliente(s)". Cuenta también las `consultas` con ese tipo → 409. Recién entonces lo borra. En pantalla, el basurero aparece deshabilitado si `typeUsage` es mayor que cero.
5. **Cambiar el tipo de un cliente**: lápiz de la ficha → `saveHeader` → `PATCH /clients/:id` con `client_type`.

### E. Anti-duplicados en el formulario público y al convertir consultas

1. `QuotationsService.createPublic` primero pregunta si el tipo de evento va al embudo (`consultasService.embudoPara`, mapa 11). Si no va, llama a `ClientsService.findMatch(company_id, email, undefined)`.
2. `ClientsRepository.findMatch` trae **todos** los `clients` de la empresa y compara el correo sin mayúsculas ni espacios, primero contra el **espejo de la ficha** (`clients.email`) y después contra **todas** las `client_contacts` de la empresa. Devuelve el primer calce o null.
3. Sin calce → `ClientsService.create`: el cliente toma el nombre de `company_name`, o el de la persona; `contact_person` es la persona. Todo sigue como en el flujo A.
4. La cotización nace con `contact_name` = la persona, y `QuotationsService.create` la vincula con `resolveContactId` (por nombre, ignorando solo mayúsculas y espacios en los extremos; mapa 01).
5. `ConsultasService.convertir` hace lo mismo. Si el cliente **ya existía** y el correo del consultante no está entre sus personas, lo agrega como persona **no principal**; si esto falla, solo se registra. Devuelve `contact_name` para que el cotizador lo marque de antemano.

### F. La regla de a quién se le escribe (y a quién se le muestra)

Hay **varias versiones** de la regla, repartidas entre la app y el motor. Esta tabla las junta todas:

| Dónde | Función | Qué usa | Sin persona o sin correo |
|---|---|---|---|
| App, lista de clientes | `ClientsPage.principalDe` | La persona `is_primary`, o la primera de `client_contacts` | espejo de la ficha (`contact_person`, `email`, `phone`) |
| App, tablero de cotizaciones | `QuotationsPage.contactOf` | Si hay `contact_name`: la persona del cliente con ese nombre (comparado con `normalizeText`, sin tildes), con **su** teléfono y correo | teléfono y correo vacíos si esa persona no los tiene; sin `contact_name`: espejo de la ficha |
| App, ficha del negocio | `NegocioPage.contactoDe` | Igual que `contactOf`. Alimenta WhatsApp, copiar datos y el texto del `ConfirmInline` de "Enviar cotización" | igual |
| App, Post-Venta | bloque en `PostVentaPage.fetchEvents` | Igual (mandante por nombre); el cliente se busca **por nombre** en `getClients` | espejo de la ficha |
| Motor, encuesta y "cotización enviada" | `QuotationsService.resolveRecipient` (`CUSTOMER_SATISFACTION_SURVEY`, `QUOTATION_IS_SENT`) | 1) la persona de `client_contact_id` (`findContactById`); 2) sin vínculo, calce por nombre (`findContactByName`, `ilike`) | **no se envía**; la ficha nunca es destino |
| Motor, correos de plata | `QuotationsService.mandanteOf` ← `PaymentsService` (`PAYMENT_PLAN_CREATED`, `PAYMENT_RECEIVED`) | la persona de `client_contact_id` | no se envía (queda un `warn` en el registro) |
| Motor, seguimiento a los 7 y 14 días | `QuotationsCronService.sendQuotationFollowUps` (`QUOTATION_FOLLOW_UP`) | `findContactById(client_contact_id)` | no se envía (queda un `warn`) |
| Motor, botón "Enviar cotización" | `EnvioCotizacionService.correoDeDestino` | la persona por `client_contact_id`, o por nombre (`toLowerCase` + `trim`), usando `ClientContactsRepository.findByClient` | **cae al correo de la ficha** (`clients.email`); sin ninguno, `BadRequest` antes de imprimir el PDF |
| Motor, confirmación del formulario público | `QuotationsService.createPublic` (`NEW_PUBLIC_QUOTATION_CLIENT`) | el correo escrito en el formulario, con el `portal_token` de la persona vinculada | — |
| Motor, marketing por segmento | `resolverSegmento` (`marketing/segmento.ts`) | el filtro decide por cliente; se escribe a **todas** sus personas con correo; un solo envío por correo | correo de la ficha |
| Motor, audiencia de marketing "por tipo" | `MarketingRepository.clientesPorTipo` ← `MarketingService.candidatosDeUna` | **solo el correo de la ficha** (`clients.email`) | — |

Los correos de pago y el portal se ven en el mapa 03; el envío y la bitácora en el 02; el marketing en el 10.

### G. Las razones sociales: a quién se factura (04-11-2026, migración 184)

Felipe, 04-11: *"es posible como en CCU que algunas facturas sean a un rut y otras a otro (…) ve el caso santo tomas tiene 3 OC a 2 rut por 1 evento"*.

1. En la ficha, debajo de Contactos, la tarjeta «Datos de facturación» (`components/clientes/DatosDeFacturacion.tsx`) lee `GET /clients/:id/razones-sociales` y muestra la LISTA: por cada una, la razón social, el RUT con puntos y el giro, la dirección con comuna y ciudad, los correos y las referencias que pide. Sin ninguna dice «Sin datos de facturación.».
2. «Agregar» y el lápiz abren el formulario en el mismo lugar, uno a la vez y sin panel flotante: el RUT con `RutInput` (la pieza de la casa, obligatorio), cada casilla con su contador de largo y las referencias con `MultiSelect`. El basurero pregunta con `ConfirmInline`. Solo los ve quien edita la ficha (`puedeEditar`, vendedor hacia arriba).
3. «Guardar» manda lo que cambió (`utils/datosDeFacturacion.cambiosDeRazonSocial`; al agregar, todo). El motor valida en `CrearRazonSocialDto` y `EditarRazonSocialDto` (el RUT con `RutChileno` de Personas, los largos de `facturacion/datos-del-receptor.LARGO_MAXIMO`, los correos con `CorreosDeFacturacion` y las referencias contra `facturacion/referencias`), verifica que el cliente sea de la empresa de la sesión y limpia con `datosDeFacturacionLimpios`: el RUT sin puntos y con la K mayúscula, lo vacío en null, los correos en minúscula separados por «, » y las referencias sin repetir, en el orden del SII. El mismo RUT dos veces en un cliente responde 409 con palabras.
4. Los usa la facturación (doc 19 §9.12, paso 2): la factura de una OC va al RUT de esa OC; si ese RUT ya está en la lista, manda lo guardado y no lo impreso en la OC; sin OC, BelIA pregunta a cuál si hay varias, y si no hay ninguna pregunta los datos y los guarda.
5. **Al emitir una factura (paso 2c, 04-11-2026)** la razón social queda en la ficha sola: si el RUT era nuevo, `FacturasService.recordarReceptor` la crea con `RazonesSocialesService.crear` (con `origen` `orden_de_compra` si venía de una OC, con lo que dijo la OC y la persona confirmó); si ya estaba, lo guardado manda y solo se completa lo que la ficha no tenía, más las referencias que se marcaron «Pedírmela siempre» (E2). Es la conexión x4-26 del mapa 20.

### H. El convenio del cliente y sus documentos (19-11-2026, doc 24, migración 211)

Felipe: *"tengo muchos convenios con clientes dando vuelta"*; eligió «Aceptar en línea».

1. En la ficha de un cliente que no es particular, `FichaDeConvenio` monta «Convenio» y «Documentos del cliente». Si la empresa no tiene fila en `convenio_plantillas`, «Convenio» no aparece.
2. «Enviar convenio» elige a la persona (la principal marcada; se puede elegir otra) y el motor manda el correo con el enlace `/convenio/<token>`. La base guarda solo la huella del enlace; reenviar pone otra y el enlace anterior deja de servir. Si el correo no sale, no queda «Enviado».
3. En la página pública, quien abre el enlace ve el nombre de la empresa dueña, los beneficios y el texto con los huecos a la vista; llena razón social (viene llena), RUT de la empresa, representante con su RUT y cargo, correo, domicilio, comuna y región (la personería, opcional), marca la casilla y acepta.
4. El motor registra la firma solo si sigue «enviado» (dos pestañas no firman dos veces), llena la plantilla con la fecha real (en hora de Chile), imprime el PDF con una hoja final de constancia (quién, RUT, cargo, correo, fecha y hora, IP, navegador, huella del texto) y lo deja en `client_documents`. Si el PDF falla, la firma igual queda y la tarjeta dice «Firmado · PDF pendiente» con «Generar PDF».
5. Sale la copia al firmante con el PDF y el aviso al «Responder a» de la empresa.
6. «Subir firmado» es para los firmados en papel: el PDF, la fecha (no futura) y, si se quiere, quién firmó; queda «Firmado» y vence a los años de la plantilla.
7. **El edificio de color** (doc 24 §7, Felipe: «A, el edificio»). `MarcasDeConvenio` (`convenios/marcas-de-convenio.ts`) lee de una vez los convenios vigentes de la empresa y pone `convenio` en cada cliente de `GET /clients` y en el cliente de cada fila de `GET /quotations`. La pieza `EdificioConvenio` lo dibuja: en `/clients` el edificio de la fila se pone verde (firmado) o ámbar (enviado), gris sin convenio; en el cotizador (junto a «Cliente *»), en el negocio (junto al nombre) y en Post-Venta (lista y ficha del evento) aparece un edificio chico solo si hay convenio. Al pasar el mouse: «Convenio firmado · vence dd-mm-aaaa» o «Convenio enviado · dd-mm-aaaa». Empresa sin plantilla: no hay marcas y todo queda como antes.

## 6. Reglas de negocio acordadas

### Los tipos de cliente de cada cargo (doc 22 §9.8, 05-11-2026)
- **Con un tipo apagado, esos clientes no aparecen en Clientes** (Felipe: *"si sigue con la tanda 4"*). `GET /clients` sigue trayendo todos, porque la usa también el formulario de requerimientos (los requerimientos son de todos): la pantalla filtra con `tiposQueTrabaja` del perfil, y `PATCH`/`DELETE /clients/:id` revisan `exigirElTipoDelCliente`. La ficha 360 de uno de esos clientes, si se abre por su dirección, sale sin plata (tanda 1).

1. **Los tipos de cliente son un catálogo de cada empresa, no una lista fija** (definido con Felipe el 21-07-2026; ejemplo: "Club Adulto Mayor"). Evidencia: comentario en `ClientsRepository.findTypes` y `services/clientTypes.service.ts`.
2. **Toda la gestión de tipos vive en el panel "Gestionar tipos"**: crear, ordenar y eliminar. El desplegable solo sirve para elegir (decisión de Felipe, 21-07-2026). Evidencia: comentario en `ClientsPage`.
3. **Un tipo en uso no se elimina**, ni por clientes ni por consultas del embudo. La regla de consultas es del 05-09: si se borrara, convertir crearía clientes con un tipo huérfano. Evidencia: `ClientsRepository.removeType`.
4. **Crear un tipo repetido no duplica**: sin distinguir mayúsculas, devuelve el que ya existe. Evidencia: `ClientsRepository.createType`.
5. **Un cliente con cotizaciones no se elimina** (409 con mensaje claro; la FK de la base también lo bloquea). Evidencia: `ClientsRepository.remove`; botón deshabilitado en `ClientDetailPage`.
6. **La ficha 360 es la única puerta para editar y eliminar** (03-08). La lista solo busca, crea y entra. En la ficha, la pregunta de confirmación **reemplaza** al botón (Felipe, 18-08: "dos 'Eliminar' a la vista confunden cuál es el definitivo"). Evidencia: comentarios en `ClientsPage.handleSubmit` y en `ClientDetailPage`.
7. **Todo cliente nace con su persona principal, por cualquier camino** (garantía de nacimiento, regla de Felipe, 31-07). En la migración 56, Felipe: *"que haya SIEMPRE la persona principal; las personas cambian de trabajo y debo poder actualizarlas — no un dato en piedra"*. Evidencia: `ClientsService.create`, `56_persona_principal_garantizada.sql`.
8. **La persona es la fuente de verdad; el espejo de la ficha quedó jubilado para mostrar** (30 y 31-07). La ficha ya no captura ni muestra correo o teléfono propios (boceto de Felipe, 30-07), pero el espejo sigue "bajo el capó" para el anti-duplicados. Evidencia: `52_adopcion_completa.sql` (caso Paulina Smith / Abastible) y comentarios en `ClientsPage` y `ClientDetailPage`.
9. **Una sola principal por cliente.** La base lo asegura con el índice único parcial de la migración 36; la migración 56 fija la regla: "siempre exactamente una principal por cliente". Evidencia: `36_primary_contact.sql`, `ClientContactsRepository.setPrimary`.
10. **Particulares = UNA persona** (regla de Felipe, 30-07; medido: 0 de 134 tenían más). La base no tiene candado para esto. Evidencia: comentario en `ClientDetailPage` y `saveHeader` ("Puerta trasera cerrada").
11. **Si viene correo, tiene que ser un correo real** (candado del 03-08, pillada de Felipe: "payasoqlflojo@" había quedado guardado; "un correo inválido guardado hoy es un envío que rebota mañana"). El teléfono queda libre a propósito, por los formatos extranjeros. Evidencia: `dto/client-contact.dto.ts`, `dto/create-client.dto.ts`. En la app, `phoneProblem` y `emailProblem` (portero del 30-07).
12. **El anti-duplicados calza SOLO por correo** (22-07, afinado el 05-09). Regla de Felipe: la gente cambia de empresa o colegio y conserva su número, así que el teléfono engancharía la solicitud a la organización vieja; el correo acompaña a la organización. Evidencia: `QuotationsService.createPublic`, `ConsultasService.convertir`, `12_MODULO_DE_CONSULTAS.md`. El aviso de las pantallas (regla 26) usa el teléfono, el nombre y el dominio **solo para preguntar**: una persona decide, nada engancha solo.
13. **"Tus datos" son la persona; el cliente es quien organiza** (05-09). La organización le da el nombre al cliente y la persona queda como su principal. Evidencia: `createPublic`, `convertir`, doc 12.
14. **El consultante queda como persona de contacto del cliente existente** (Felipe, 05-09: *"persona de contacto no me trajo a nadie"*), sin duplicar y sin tocar a la principal. Evidencia: `ConsultasService.convertir`; prueba "cliente existente: el consultante queda como persona de contacto".
15. **Correos a personas y punto** (30-07): el destinatario es el mandante vinculado. Persona sin correo = no se envía, "mejor silencio que un enlace de portal en una casilla desconocida". Evidencia: `50_correos_a_personas.sql`, `QuotationsService.resolveRecipient`, `PaymentsService`. Excepción escrita: el envío de cotización cae a la ficha (doc 13; ver sección 11).
16. **El portal es de la PERSONA** (migración 48, diseño de Felipe, 30-07): un enlace por persona, que ve todas sus cotizaciones y solo las suyas. Toda persona creada por `ClientContactsRepository.create` nace con su token. Las migraciones 48 y 50 solo dieron token a personas que ya tenían cotizaciones, y la 56 sembró personas sin token (ver pregunta 9). Evidencia: `ClientContactsRepository.create`, `48_portal_del_mandante.sql`, `50_correos_a_personas.sql`, `56_persona_principal_garantizada.sql`. El detalle está en el mapa 03.
17. **Renombrar o borrar una persona no reescribe las cotizaciones históricas**: `contact_name` es una foto. Evidencia: comentario de `34_client_contacts.sql`.
18. **Segmento comercial: cada cliente cae en UNO** (Felipe, 23-07): `efectivos` (al menos una aceptada o realizada), `en_proceso` (algo vivo), `sin_concretar` (cotizó y todo murió: hay que reactivarlo), `sin_cotizaciones`. Advertencia escrita: "vale lo que valga la disciplina de estados". Evidencia: `ClientsPage.clientSegment`.
19. **Los conteos son el filtro** (Felipe, 09-09: *"ocupan mucho espacio las cajas y dejan poco para la lista"*): chips de tipo con su cantidad. Las columnas quedan quietas (09-09: *"hoy bailan según qué busco"*). Se muestra "Cotizaciones" en vez de la fecha de registro (09-09: *"fecha de registro no dice nada"*). Evidencia: comentarios en `ClientsPage`.
20. **En la tarjeta, pinchar un correo o un teléfono lo COPIA** (decisión de Felipe, 29-07): antes eran `mailto:` y `tel:` y abrían el app de correo o FaceTime. Evidencia: `ClientDetailPage` con `useCopiarDato`.
21. **Recepción entra a la ficha a mirar, no a cotizar** (pillado por Felipe en el laboratorio, 12-08): el lápiz la mandaba a "Permisos Insuficientes". Evidencia: `puedeEditar` en `ClientDetailPage`.
22. **Colores de los tipos**: los 6 estándar mantienen su color histórico; los nuevos reciben un color estable calculado del nombre ("mismo nombre → mismo color, en cualquier sesión"). Evidencia: `utils/clientTypeColor.ts`.
23. **La dirección salió del formulario** (medición del 30-07: solo 6 de 291 clientes la tenían). La columna sigue en la base. Evidencia: comentario en `ClientsPage`.
24. **La fecha del evento se formatea en UTC** (13-08: salía un día antes en la tabla de la ficha). Evidencia: comentario en `ClientDetailPage` con `formatFechaEvento`.
25. **Mandante obligatorio para guardar una cotización** ("Falta el mandante"): sin él no hay destinatario de correos ni cruce de la cosecha. Evidencia: `QuotationForm` (mapa 01).
26. **Antes de crear un cliente desde una pantalla, se avisa si ya existe uno parecido** (Felipe, 16-10-2026, después de fusionar cinco duplicados en producción: René Neira y su club, tres "Nueva Esperanza", ID Consulting e IDHR, Milton Riffo y la Universidad del Bío-Bío). El aviso sale apenas se termina de escribir y no bloquea: pregunta, con "usar este cliente" (*"más que ficha"*), "sumar como contacto a este cliente" y "es otro cliente, crear igual" (para quien organiza varios grupos con el mismo correo). Desde el 04-11-2026 (Felipe, tras el Hospital de Bulnes triplicado: *"si dale así y arma la mejora"*, a la propuesta de que con el correo exacto no aparezca crear igual; acotado a cuando además el nombre se parece, para no trabar a quien organiza varios grupos) **mismo correo + mismo nombre no deja crear igual**, ni en la pantalla ni en el motor. Desde el 24-11-2026, «es otro cliente» en el aviso que sale mientras se escribe solo cierra el aviso para seguir llenando; guardar es siempre «Crear Cliente». Evidencia: `ClientsService.crearDesdePantalla`, `clients/coincidencias.ts`, `useCrearCliente`, `AvisoClienteExistente`, pruebas `coincidencias.spec.ts`, `clients.service.spec.ts` y `avisoCliente.test.ts`.
27. **BelIA avisa los clientes mal clasificados** (doc 21 §6, 05-11-2026; Felipe: *"esto está mal clasificado, revisa bien"*): un particular con nombre de institución, o con nombre de colegio y correo personal (el apoderado de un paseo de curso: *"el cliente es el particular que está cotizando"*). La corrección la aprueba quien vende en la tarjeta de BelIA y se guarda con `ClientsService.update`, la misma puerta de la ficha. `GET /clients/types` trae desde la 186 la marca `es_particular` de cada tipo (sin la columna, como antes): el cotizador de recepción muestra solo esos clientes. Evidencia: `asistente/herramientas/mal-clasificados.ts`, `asistente/propuestas/cambio-de-cliente.ts`.

27. **Un cliente puede facturarse a varios RUT, y lo que se guarda cabe entero en la factura** (doc 19 §9.10 y §9.12, 04-11-2026): cada razón social tiene los largos del archivo de facturacion.cl (razón social 100, giro 40, dirección 60, comuna y ciudad 20, correos 200), la pantalla los cuenta mientras se escribe y el motor rechaza lo que no cabe. El RUT se revisa con dígito verificador, como en Personas, y va una sola vez por cliente. Evidencia: `facturacion/datos-del-receptor.ts`, `razones-sociales/razon-social.dto.ts`, `DatosDeFacturacion.tsx`, pruebas `razones-sociales.spec.ts` y `datosDeFacturacion.test.ts`.

28. **Un cliente nuevo queda escrito siempre igual** (Felipe, 24-12-2026: *"tiene que ser lo más homogénea posible para que la base de datos tenga algún sentido"*). `ClientsService.create` pasa todo por `ordenarFicha` (`clients/nombre-ordenado.ts`), por cualquier camino. Club: «Club de Adulto Mayor El Despertar» (sin comillas); un taller, un comité o un nombre de persona quedan como están. Particular y contacto: nombre y apellido con mayúscula. Lo escrito todo en mayúsculas se ordena, respetando siglas (JUNJI, SpA). Teléfono `+56XXXXXXXXX` y correo en minúsculas. El sector o la comuna van en el pedido, no en el nombre. No toca a los que ya existían ni lo que se edita a mano en la ficha. **Quien cree una cotización con ese contacto** usa `ordenarPersona`: `contact_name` se une a la persona por el nombre.

## 7. Conexiones con otros módulos

**Quién lo usa:**

- **Cotizador (01_COTIZADOR.md)**: `QuotationForm` y `RequestForm` crean clientes y personas y eligen el mandante. `QuotationsService.create` y `update` vinculan `client_contact_id` con `resolveContactId`; `createPublic` usa `findMatch` y `create`.
- **Ficha del negocio y envío (02_NEGOCIO_ENVIO_Y_SEGUIMIENTO.md)**: `NegocioPage.contactoDe`, `QuotationsPage.contactOf`, `EnvioCotizacionService.correoDeDestino` (inyecta `ClientContactsRepository`). `QuotationsCronService.sendQuotationFollowUps` le escribe al mandante vinculado.
- **Pagos y portal (03_PAGOS_REEMBOLSOS_Y_PORTAL.md)**: `client_contacts.portal_token` y `quotations.client_contact_id` son la llave del portal. `PaymentsService` usa `mandanteOf`. La ficha 360 lee `payments`, y su saldo solo cuadra gracias a la regla de cuadratura (`PaymentsService.normalizePaymentAfterTransactions`: toda cuota queda 100 % pagada o 100 % pendiente).
- **Post-Venta (04_POST_VENTA.md)**: `PostVentaPage.fetchEvents` usa `getClients` y saca el enlace al portal del embebido `mandante` (vía `client_contact_id`).
- **Marketing (10_MARKETING.md)**: lee `clients` y `client_contacts` (`clientesSegmentables`, `contactosDeClientes`, `clientesPorTipo`, `tiposDeCliente`). Regla del doc 11: "Marketing LEE el CRM, jamás le escribe".
- **Consultas (11_CONSULTAS_Y_FORMULARIOS_PUBLICOS.md)**: `ConsultasModule` importa `ClientsModule`, y `convertir` usa `ClientsService.findMatch` y `create`, y `ClientContactsRepository.findByClient` y `create`. `removeType` revisa `consultas.client_type`. `CreateQuotationPublic` usa el endpoint público de tipos.
- **Correos internos (12_CORREOS_INTERNOS_Y_NOTIFICACIONES.md)**: los correos al cliente usan `portal_token` para el botón "Ingresar a mi portal" (`findContactPortalToken`, `findContactById`).
- **Dashboard y analítica (13_DASHBOARD_Y_ANALITICA.md)**: `AnalyticsModule` importa `ClientsModule` y `AnalyticsService` llama `ClientsService.findAll`. `DashboardPage` y cuatro componentes de analítica usan `getClientTypeColor`. Las funciones SQL de `db_functions_analytics_23_07.sql` agrupan por `clients.client_type`.
- **Encuestas (14_ENCUESTAS_DE_SATISFACCION.md)**: la ficha lee `customer_satisfaction_survey_responses`, y la encuesta llega al mandante vía `resolveRecipient`.
- **Logística (06), Personas (07) y móvil (16)**: solo leen `clients(name)` embebido para rotular eventos.
- **Acceso y roles (15_ACCESO_EMPRESA_USUARIOS_Y_PLANES.md)**: `SECTION_ROLES.clients`, `PermissionGuard` en `App.tsx`, `AuthGuard` y `RolesGuard`.

**A quién usa:** `SupabaseService` (llave de servicio, sin RLS). En la app, las piezas del kit (17_KIT_DE_LA_CASA_Y_BASE_DE_LA_APP.md): `SelectWithSearch`, `MultiSelect`, `ConfirmInline`, `Toast`, `QuotationViewer`, `useCopiarDato`, `utils/phone`, `utils/searchMatch`, `utils/dates` y `utils/estadoCotizacion`.

**Efectos automáticos:**

- `PanelInvalidationInterceptor` (`api-rest/src/cache/panel-invalidation.interceptor.ts`): cualquier escritura exitosa de este módulo borra de la memoria el panel de análisis de la empresa.
- Cascadas de la base:
  - borrar un cliente → se borran sus `client_contacts` (CASCADE, migración 34);
  - borrar una persona → `quotations.client_contact_id` y `portal_receipts.client_contact_id` quedan en NULL (migraciones 48 y 49).
- Cachés de React Query compartidas: `["clients"]` (lista, cotizador, `RequestForm`; `ConsultasPage` la invalida al convertir), `["clientTypes"]`, `["clientSummary", id]` y `["quotation", id]` (visor).
- El módulo no tiene relojes ni manda correos propios.

## 8. Zonas de riesgo: si tocas esto, cuidado con aquello

1. **Si tocas** el nombre de una persona desde la ficha 360, **se afecta** el vínculo del mandante en todas sus cotizaciones, **porque** `QuotationForm` siempre manda `contact_name` al guardar y `QuotationsService.update` lo vuelve a resolver con `resolveContactId`, que calza por nombre (solo ignora mayúsculas y espacios en los extremos). El nombre viejo guardado ya no calza, así que `client_contact_id` queda en null. Consecuencias: el portal de la persona deja de ver esa cotización, y `resolveRecipient` y `mandanteOf` no encuentran destinatario, así que los correos al cliente se dejan de enviar sin aviso. `SelectWithSearch` sigue mostrando la etiqueta guardada, por lo que nadie lo nota en pantalla. Evidencia: `QuotationsRepository.resolveContactId`, `QuotationsService.update`, `QuotationForm` (envío con `contact_name`). Sale de leer el código; no hay incidente registrado.
2. **Si tocas** `ClientContactsRepository.create` (por ejemplo, quitar el `portal_token`), **se afecta** el portal y el botón "Ingresar a mi portal" de los correos, **porque** toda persona debe nacer con su enlace (migración 48), y `findContactById` y `findContactPortalToken` lo leen de ahí. Evidencia: comentario "todo contacto nace con su enlace secreto listo".
3. **Si tocas** el borrado de personas, **se afecta** Post-Venta y el portal, **porque** la FK deja en NULL el mandante (`client_contact_id`) de sus cotizaciones y de sus comprobantes, y Post-Venta saca de ese vínculo el enlace al portal que muestra (`portalToken` desde el embebido `mandante` de `PaymentsRepository.findAllPaymentsWithTransactions`). Además, `ClientDetailPage.removeContact` no revisa el `{ error }` que devuelve `deleteClientContact`: si el borrado falla y era la principal, igual asciende a otra persona. Evidencia: `48_portal_del_mandante.sql`, `49_comprobantes_portal.sql`, `PostVentaPage.fetchEvents`, `services/clientContacts.service.ts`.
4. **Si tocas** el espejo de la ficha (`clients.email`, `phone`, `contact_person`) creyendo que es un dato muerto, **se afecta**:
   - el anti-duplicados (`findMatch` busca primero en la ficha);
   - el respaldo del envío de cotización (`correoDeDestino`);
   - la audiencia de marketing por tipo (`clientesPorTipo`) y el respaldo del segmento;
   - el conteo `conCorreo` de `tiposDeCliente`;
   - lo que muestran `contactOf`, `contactoDe` y Post-Venta cuando no hay `contact_name`.

   **Porque** el espejo sigue vivo. Y al revés: **ya se desfasa**, porque `syncPrimaryMirror` solo copia el nombre; editar el correo o teléfono de la persona deja el viejo en la ficha. Evidencia: `ClientDetailPage.syncPrimaryMirror` y `saveContactEdit`, comentario "el espejo interno sigue bajo el capó".
5. **Si tocas** la forma de `GET /clients` (`ClientsRepository.findAll`), **se afecta**:
   - `ClientsPage`: segmentos (`quotation_statuses`), `principalDe` (`client_contacts` embebido), `typeUsage` y la columna de cotizaciones;
   - los selectores de `QuotationForm` y `RequestForm`;
   - `PostVentaPage.fetchEvents`, que arma un mapa **por nombre** (`clientByName`: dos clientes con el mismo nombre se pisan);
   - `NewAccount`, y `AnalyticsService` (`totalClients`).

   **Porque** todos consumen la misma respuesta con los embebidos. Evidencia: el comentario de `findAll` y los consumidores listados en la sección 3.
6. **Si tocas** `findMatch` o sus llamadas, **se afectan** los duplicados del formulario público y del embudo, **porque** la regla es SOLO por correo (05-09). El repositorio todavía compara teléfonos (últimos 9 dígitos), pero ambos llamadores pasan `undefined` a propósito; pasarle el teléfono "para mejorar" reabre el enganche a la organización vieja. Evidencia: `QuotationsService.createPublic`, `ConsultasService.convertir`.
7. **Si renombras o eliminas el tipo "Particulares"**, **se afecta**:
   - `ClientsPage.isEmpresa`;
   - la regla de una persona en `ClientDetailPage` (compara el texto exacto);
   - el valor por defecto `'Particulares'` de `ConsultasService.convertir`;
   - el valor inicial del formulario de `ClientsPage`;
   - `CLIENT_TYPES` y `DEFAULT_CLIENT_TYPE`.

   **Porque** el nombre está escrito a mano en el código, y `removeType` deja borrarlo si nadie lo usa. (`CreateQuotationPublic` busca "particular" dentro del nombre, así que tolera variantes.)
8. **Si agregas** "renombrar tipo", **se afecta** todo lo que guarda el tipo **como texto**: `clients.client_type`, `consultas.client_type`, `tipos_cliente` de las campañas de marketing y las funciones SQL de analítica, **porque** nada apunta al id de `client_types`. Evidencia: `removeType` cuenta por `name`, `MarketingRepository.clientesPorTipo` filtra con `.in('client_type', tipos)`.
9. **Si tocas** `setPrimary`, **se afecta** la regla de una sola principal, **porque** son dos UPDATE sin transacción y no se verifica que la persona sea del `client_id` recibido. Si el segundo falla (por ejemplo, por el índice único parcial al marcar una persona de otro cliente), el cliente queda **sin principal**. Evidencia: `ClientContactsRepository.setPrimary`, `36_primary_contact.sql`.
10. **Si agregas** una persona con un nombre que ya existe en ese cliente, **se afecta** el guardado, **porque** `UNIQUE (client_id, name)` (migración 34) rechaza el insert, y `ClientDetailPage.addContact` no revisa el error: cierra el formulario como si hubiera guardado. En `ConsultasService.convertir`, ese choque solo queda en el registro. Evidencia: `34_client_contacts.sql`, `addContact`.
11. **Si cambias** `contactoDe` o `contactOf` en la app, o `correoDeDestino` en el motor, **se afecta** la confianza en "Enviar cotización", **porque** la confirmación de `NegocioPage` muestra `contacto.email` y no siempre es el destino real:
    - la app calza solo por nombre y sin tildes;
    - el motor calza primero por `client_contact_id`, después por nombre distinguiendo tildes (`toLowerCase` + `trim`), y cae a `clients.email`;
    - si la persona no tiene correo, la app pregunta "¿Enviar la cotización por correo?" sin nombrar destino y el motor le escribe a la ficha.

    Evidencia: `NegocioPage.contactoDe`, `EnvioCotizacionService.correoDeDestino`, doc 13 ("se replica en el motor").
12. **Si tocas** `findSummary`, **se afecta** la velocidad de la ficha, **porque** en fila india tardaba ~800 ms (medido el 12-08) y hoy va en dos tandas paralelas apoyadas en `idx_quotations_company_client`. Evidencia: comentario en `ClientsRepository.findSummary`, `66_indices_de_consultas_calientes.sql`.
13. **Si reactivas** `GET :id` en `ClientsController` (hoy comentado) y lo declaras antes de `GET types`, **se rompe** la lista de tipos, **porque** `"types"` se leería como id de cliente. Hoy el orden no rompe nada: `GET :id` está comentado, y las otras rutas de tipos (`types/:id`, `types/reorder`, `types/public/:company_id`) tienen más tramos que `PATCH :id` y `DELETE :id`, así que no se confunden. El comentario "IMPORTANTE" del controller pide igual mantenerlas arriba. Evidencia: `ClientsController` (orden de las rutas y `findOne` comentado).
14. **Si mandas** `contact_email` o `contact_phone` en un `PATCH /clients/:id`, **falla** la escritura, **porque** `UpdateClientDto` (`PartialType(CreateClientDto)`) los acepta, pero `ClientsService.update` no los separa (solo `create` lo hace) y la tabla `clients` no tiene esas columnas. Hoy ninguna pantalla los manda. Evidencia: `dto/update-client.dto.ts`, `ClientsService.update`.
15. **Si tocas** `ClientContactsRepository.create` o `update`, **cuidado con el aislamiento entre empresas**: `create` pone el `company_id` de la sesión pero **no verifica que `client_id` sea de esa empresa**. El embebido `client_contacts(...)` de `findSummary` y `findAll` no filtra por empresa, así que una persona colgada de un cliente ajeno se vería en la ficha del otro. Requiere conocer el UUID. Evidencia: `ClientContactsRepository.create`, `ClientsRepository.findSummary`.
16. **Si tocas** el portero de `POST /clients` (`crearDesdePantalla`) o `buscarCoincidencias`, **se afecta** la regla 12, **porque** el aviso pregunta por teléfono, nombre y dominio, y eso solo es correcto con una persona al frente. Si `createPublic` o `convertir` pasaran por el portero, el formulario público recibiría un 409 que nadie contesta y la solicitud se perdería; si el aviso enganchara solo por teléfono, volvería el problema de la organización vieja. Evidencia: comentarios en `clients.service.ts` y `coincidencias.ts`.

17. **Si cambias** los largos de `LARGO_MAXIMO` o la lista de `REFERENCIAS_QUE_PIDE`, **se afecta** la ficha y la factura, **porque** viven dos veces a propósito (motor: `api-rest/src/facturacion/datos-del-receptor.ts` y `referencias.ts`; app: `frontend/src/constants/facturacion.ts`). Si una cambia y la otra no, la pantalla deja escribir lo que el motor rechaza, o al revés. Evidencia: los comentarios «⚠ GEMELO» de esos archivos.

18. **Si tocas** el texto de `convenio_plantillas` o la marca mínima (`convenio-plantilla.ts`, gemela de `TextoDelConvenio` en `ConvenioPublicoPage`), **se afecta** lo que firma el cliente y su PDF, **porque** el texto firmado se guarda lleno (`texto_firmado`) con su huella: un convenio ya firmado no cambia, pero los que vienen sí. Una variable nueva en la plantilla tiene que estar en `VARIABLES`; si no, queda escrita tal cual a la vista. Y el índice único parcial de `convenios` es el que impide dos convenios vigentes: no reemplazarlo por una revisión solo en el código. Evidencia: `convenio-plantilla.ts`, `211_convenio_del_cliente.sql`.
19. **Si tocas** `MarcasDeConvenio` o la forma de `convenios` (`estado`, `enviado_at`, `firmado_at`, `vence_at`), **se afecta** el edificio de color en cuatro pantallas (`ClientsPage`, `QuotationForm`, `NegocioPage`, `PostVentaPage`), **porque** viaja dentro de `GET /clients` y `GET /quotations`. Es UNA consulta por empresa: nunca convertirla en una por cliente. Desde el 19-11-2026 la lee también Marketing para el filtro «Convenio» de las audiencias (`firmadosDeLaEmpresa`, `hayPlantilla`; doc 24 §9, mapa 10 zona 20). Post-Venta junta el cliente por nombre (`filasDePostVenta.ts`), igual que el tipo. Evidencia: `marcas-de-convenio.ts`, `EdificioConvenio.tsx`.

## 9. Pruebas que lo protegen

| Archivo | Qué cubre |
|---|---|
| `api-rest/src/clients/tests/clients.controller.spec.ts` | Esqueleto: el controller se construye con el service simulado ("should be defined") |
| `api-rest/src/clients/tests/clients.service.spec.ts` | El portero (16-10-2026): con un cliente parecido no crea y devuelve 409 `CLIENTE_PARECIDO`; con `confirmado` crea aunque se parezca y sin guardar la marca; mismo correo y mismo nombre no crea ni con `confirmado` (Hospital de Bulnes, 04-11) y mismo correo con otro nombre sí; sin coincidencias crea con su persona principal |
| `api-rest/src/clients/tests/coincidencias.spec.ts` | Los duplicados reales del 16-10 (René Neira por teléfono, Nueva Esperanza por correo y teléfono, UBB por nombre y dominio) y los parecidos que NO avisan (otra universidad, Bobadilla y Padilla, municipalidades, correos gratuitos, correos del equipo) |
| `api-rest/src/clients/tests/razones-sociales.spec.ts` | Las razones sociales (184), con el caso de Santo Tomás: lo que acepta el DTO (RUT y razón social obligatorios al crear, dígito verificador, largos, correos, referencias del SII; al editar no se vacían), cómo quedan limpias, que se guarden en el cliente y la empresa de la sesión, que el cliente ajeno no exista y que el RUT repetido responda 409 |
| `api-rest/src/facturacion/tests/cuenta-del-cliente.spec.ts` y `frontend/src/components/clientes/CuentaDelCliente.test.tsx` | La cuenta del cliente (doc 19 §9.97): con y sin factura, dos RUT con anuladas, abono del mismo monto, cuota a medio pagar, $1 de redondeo, facturado fuera y sin evento; en pantalla, lo plegado, «Ver N más», sin deuda, sin permiso y sin facturación |
| `api-rest/src/clients/tests/convenios.spec.ts` | El convenio del cliente (doc 24): la plantilla llena y en hora de Chile, el vencimiento, el HTML escapado; el formulario público (RUT malo, casilla); enviar (solo la huella, reenviar mata el enlace anterior, sin correo no queda «Enviado», sin plantilla no hay convenio); enlace inválido; del cliente solo la razón social; la firma con su constancia y el PDF en documentos; enlace ya usado; doble aceptación; PDF pendiente y «Generar PDF»; firmado en papel; otra empresa no ve ni toca nada |
| `api-rest/src/clients/tests/marcas-de-convenio.spec.ts` y `frontend/src/components/clientes/EdificioConvenio.test.tsx` | El edificio de color (doc 24 §7): firmado y enviado traen su marca, anulado no; una sola consulta por empresa; otra empresa no ve estados ajenos; sin plantilla la lista sale idéntica; en las cotizaciones la marca va dentro del cliente; verde, ámbar o gris, el texto del mouse y nada junto al nombre sin convenio |
| `frontend/src/utils/datosDeFacturacion.test.ts` | La tarjeta «Datos de facturación»: al agregar viaja todo, al editar solo lo que cambió, las referencias en otro orden no son un cambio, y cuál correo no sirve |
| `frontend/src/utils/avisoCliente.test.ts` | Reconoce el 409 del portero, el título y el detalle del aviso, que a un Particular no se le suman contactos y que con mismo correo y mismo nombre no se ofrece «crear igual» (04-11) |
| `api-rest/src/consultas/tests/consultas.service.spec.ts` | "convertir matchea al cliente existente y es idempotente"; "cliente existente: el consultante queda como persona de contacto" (no la duplica si el correo ya está, sin distinguir mayúsculas) |
| `api-rest/src/quotations/tests/unit/envio-cotizacion.service.spec.ts` | "el circuito feliz: PDF adjunto, correo al contacto y bitácora"; "sin contacto con correo cae al correo del cliente"; "el portero frena ANTES de imprimir: sin correo ninguno" |
| `api-rest/src/marketing/tests/segmento.spec.ts` | "a personas: uno a cada contacto del cliente": varios contactos, un correo a cada uno con su nombre; cliente sin contactos con correo, respaldo al correo de la ficha |
| `api-rest/src/quotations/tests/unit/quotations.service.spec.ts`, `api-rest/src/quotations/tests/unit/candado-evento-realizado.spec.ts`, `api-rest/src/analytics/tests/analytics.service.spec.ts` | Solo simulan `ClientsService`; no prueban clientes |

**Lo importante que NO está cubierto:**

- la garantía de nacimiento de `ClientsService.create` (persona principal, nombres y correos de respaldo, error silenciado);
- `ClientsRepository.findMatch` (normalización, ficha antes que personas);
- `removeType` (frenos por clientes y por consultas), `createType` (no duplica), `reorderTypes`;
- `ClientsRepository.remove` (409 con cotizaciones) y `findSummary`;
- `setPrimary` y la regla de una principal; el aislamiento por empresa de `ClientContactsRepository`;
- `QuotationsRepository.resolveContactId`, `QuotationsService.resolveRecipient` y `mandanteOf` (sin pruebas en ningún spec);
- en la app, `clientSegment`, `principalDe`, `contactOf` y `contactoDe` (según `CLAUDE.md`, el frontend no tiene suite de pruebas).

## 10. Deuda y rarezas conocidas

- **Tamaño**: `ClientDetailPage.tsx` tiene 1123 líneas y `ClientsPage.tsx` 909. Ambos cuentan para el techo de 27 archivos sobre 800 líneas de `frontend/scripts/portero-kit-de-la-casa.sh`, pero no están entre los 7 gigantes congelados por nombre.
- **Panel flotante a mano**: la tarjeta del lápiz de `ClientDetailPage` (`absolute ... z-20 ... bg-white ... shadow-lg`, con un fondo `fixed inset-0` para cerrarla) calza con la regla "panel flotante a mano (cualquiera)" del portero (techo 13). Adentro, el selector de tipo es una lista de botones hecha a mano, no `SelectWithSearch`.
- **La regla del contacto está copiada**:
  - en la app, tres veces (`QuotationsPage.contactOf`, `NegocioPage.contactoDe`, un bloque en `PostVentaPage.fetchEvents`) más `ClientsPage.principalDe`;
  - en el motor, cuatro variantes (`resolveRecipient`, `mandanteOf` y el reloj, `correoDeDestino`, `resolverSegmento`) que no dicen lo mismo (sección 5F).
- **Comentario que no calza con el código**: en `QuotationsPage.contactOf`, el comentario dice "sin mandante guardado → el contacto principal del cliente", pero el código devuelve el espejo de la ficha (`contact_person`, `phone`, `email`), no la persona `is_primary`. `PostVentaPage` dice lo mismo y hace lo mismo.
- **Espejo a medio jubilar**: `contact_person` se sincroniza desde la app (`syncPrimaryMirror`, una llamada aparte que puede fallar en silencio); `email` y `phone` nunca. `QuotationForm.addClientContact`, al crear la primera persona como principal, no sincroniza el espejo.
- **Código muerto**: `ClientsService.findOne` y `ClientsRepository.findOne` no tienen llamadas (el `GET :id` está comentado en el controller). `UsersRepository` está declarado como proveedor en `ClientsModule` y ninguna clase del módulo lo usa.
- **`findMatch` dormido y pesado**: la comparación por teléfono no la usa nadie, y cada llamada (solicitud pública que no va al embudo, o conversión de consulta) lee **todos** los clientes de la empresa y, si no calza en la ficha, **todas** sus personas, para comparar en memoria.
- **Capas saltadas**: `ClientContactsRepository` vive dentro de `client-contacts.controller.ts` (repositorio y controller en el mismo archivo, sin service). `ClientsService.create` y `ConsultasService.convertir` le pasan datos con `as never`, sin pasar por el DTO.
- **Registros con datos personales**: `ClientsRepository.create` y `update` registran `JSON.stringify(...)` con nombre, correo, teléfono y notas, aunque `logSafe` existe justamente para eso ("los logs guardaban ... datos personales de clientes"). El controller sí usa `logSafe`.
- **Deuda ya anotada en `09_PLAN_DE_HOMOLOGACION.md` y todavía presente**:
  - Tanda A2: `ClientsPage` no revisa si la carga falló (usa `isPending`, sin `isError`), así que una caída de red se ve igual que "No se encontraron clientes".
  - ~~Tanda A3: el botón "Crear Cliente" no se bloquea mientras guarda (dos clics = dos clientes).~~ Resuelta el 16-10-2026 con `useCrearCliente.cargando` en las tres ventanas.
- **Errores tragados**: `clientContacts.service.ts` devuelve `{ error }` en vez de lanzar, y `getClientContacts` devuelve `[]` ante cualquier error. `addContact`, `saveContactEdit`, `removeContact` y `makePrimary` de la ficha no revisan ese `{ error }` ni muestran `Toast` si algo falla.
- **`any`**: `catch (error: any)` en los handlers de tipos de `ClientsPage`, y `useState<any>` para el visor en `ClientDetailPage`.
- **Lista fija que sobrevive**: `constants/clientTypes.ts` (`CLIENT_TYPES`) sigue como respaldo en `clientTypesQueryOptions`, `QuotationForm`, `RequestForm` y `CreateQuotationPublic`. El respaldo usa ids negativos, así que reordenar o eliminar con el catálogo caído opera sobre ids falsos.
- **`reorderTypes`** hace un UPDATE por tipo en fila; **`setPrimary`** son dos UPDATE sin transacción.
- **Tablas sin migración**: `client_types` no tiene migración (va contra la regla de `CLAUDE.md`), y ninguna migración quita el CHECK de 6 tipos de `clients.client_type` que muestra `0_initial_models.sql`.
- **Choque de nombres**: "Personas" es el módulo del personal (mapas 07 y 08, `people`); acá "personas" son los contactos del cliente (`client_contacts`). Son tablas distintas.

## 11. Contradicciones entre documento y código

1. **Doc 13 dice que el destinatario se decide con "la regla `contactoDe` de la ficha (se replica en el motor)".** Tabla "Las piezas" y sección "El destinatario" de `docs/arquitectura/13_ENVIO_DE_COTIZACIONES.md`: "el contacto de la cotización (`contact_name` buscado en los contactos del cliente) y su correo; si no hay, el correo del cliente". El código no replica esa regla:
   - `EnvioCotizacionService.correoDeDestino` busca primero por el vínculo real `client_contact_id` y después por nombre (`toLowerCase` + `trim`);
   - `NegocioPage.contactoDe` nunca usa el vínculo, compara sin tildes (`normalizeText`) y, sin `contact_name`, devuelve el espejo de la ficha.
2. **"El correo general de la ficha deja de ser destinatario" (migración 50) contra "si no hay, el correo del cliente" (doc 13).**
   - Lado migración: `docs/migrations/50_correos_a_personas.sql` (30-07) y el comentario de `QuotationsService.resolveRecipient` ("el correo general de la ficha DEJÓ de ser destino").
   - Lado doc 13: el envío de cotización cae a `clients.email`, y lo confirma la prueba "sin contacto con correo cae al correo del cliente" (`envio-cotizacion.service.spec.ts`).

   Las dos reglas conviven en el código.
3. **Doc 11 dice que las audiencias de la base resuelven a personas; la audiencia por tipo usa la ficha.** Sección "A personas, no a fichas (26-08)" de `docs/arquitectura/11_MODULO_DE_MARKETING.md`: "Las audiencias de la base resuelven a **PERSONAS**". En el código, solo la audiencia `segmento` pasa por `resolverSegmento` (personas). La rama final de `MarketingService.candidatosDeUna`, la audiencia por tipo que el mismo doc describe como "Clientes por tipo ... solo con correo", usa `MarketingRepository.clientesPorTipo`, que lee `clients.email` (la ficha) y no `client_contacts`.
4. **`CLAUDE.md` exige que todo cambio de base quede como migración ("Every DB change MUST be recorded as a migration").** La tabla `client_types` (con `sort_order`) la usa `ClientsRepository` desde el commit `3b17b4d` (21-07-2026) y no tiene archivo en `docs/migrations/`.
5. **La migración 36 dice que el espejo lo sincroniza la aplicación.** `docs/migrations/36_primary_contact.sql`: "El campo antiguo clients.contact_person queda como espejo del nombre del principal (lo sincroniza la aplicación)". Solo lo sincroniza `ClientDetailPage` (`syncPrimaryMirror`). `QuotationForm.addClientContact` y `ClientsService.create` para empresas sin nombre de persona (la persona toma el nombre del cliente y `contact_person` queda vacío) no lo hacen.

## 12. Preguntas abiertas

1. **¿Dónde está el DDL de `client_types`?** No se sabe si tiene `UNIQUE (company_id, name)`, FK a `companies` ni permisos. **¿Se quitó en la base el CHECK de 6 tipos** de `clients.client_type` que muestra `0_initial_models.sql`? Si siguiera, crear un cliente con un tipo nuevo fallaría. No es verificable desde el código.
2. **¿Tiene permisos el rol anónimo sobre `client_contacts`?** La migración 34 dio `GRANT ALL` sobre `client_contacts` a `anon` y `authenticated`. La 40 revoca todo a `authenticated`; la 41 revoca a `anon` solo en `companies` y `company_quotation_counters`, aunque afirma "CERO privilegios y CERO políticas para anon/authenticated en el esquema public". La tabla guarda `portal_token`, así que conviene confirmar en Supabase que `anon` no tiene permisos sobre ella.
3. **¿La caída al correo de la ficha en "Enviar cotización" es una excepción acordada** a "correos a personas y punto", o una diferencia que quedó sin querer (sección 11, puntos 1 y 2)?
4. **¿La audiencia de marketing "por tipo" (`clientesPorTipo`) sigue en uso?** Si sigue, ¿debería expandirse a personas como el segmento?
5. **¿Es lo acordado que recepción pueda crear, editar y eliminar clientes, personas y tipos?** Hoy puede: sin `@Roles` en el motor y sin guardia en la app. El acuerdo del 12-08 ("recepción mira; no edita") está escrito para cotizaciones (`constants/permissions.ts`).
6. **¿Se acepta que renombrar una persona rompa el vínculo del mandante al siguiente guardado** de la cotización (sección 8, punto 1), o hace falta propagar el nombre o calzar por `client_contact_id`?
7. **¿Se mantiene "siempre exactamente una principal"?** La migración 56 lo declara, pero borrar a la última persona deja al cliente sin ninguna, y la base no lo impide.
8. **¿Se borra o se conserva la comparación por teléfono de `findMatch`**, que hoy nadie usa?
9. **¿Quedan personas sin `portal_token` en la base?** Las migraciones 48 y 50 solo dieron token a personas con cotizaciones, la 56 sembró personas sin token, y ningún camino del motor lo genera después (solo `ClientContactsRepository.create`, al nacer). Una persona así, vinculada después a una cotización, recibiría los correos sin el botón del portal (`findContactPortalToken` devuelve null). No es verificable desde el código.

## 13. Archivos clave

**Motor**

- `api-rest/src/clients/clients.module.ts`
- `api-rest/src/clients/clients.controller.ts`
- `api-rest/src/clients/client-contacts.controller.ts` (`ClientContactsController` y `ClientContactsRepository`)
- `api-rest/src/clients/clients.service.ts`
- `api-rest/src/clients/clients.repository.ts`
- `api-rest/src/clients/coincidencias.ts` (el aviso de cliente parecido, puro)
- `api-rest/src/clients/razones-sociales/` (`razones-sociales.controller.ts`, `.service.ts`, `.repository.ts`, `razon-social.dto.ts`): las razones sociales de cada cliente
- `api-rest/src/clients/convenios/` (`convenios.controller.ts`, `convenio-publico.controller.ts`, `convenios.service.ts`, `convenios.repository.ts`, `convenio.dto.ts`, `convenio-plantilla.ts` puro, `convenio-salidas.ts` con el PDF y los correos, `correo-convenio.ts`, `marcas-de-convenio.ts` con el edificio de color): el convenio del cliente y sus documentos (doc 24)
- `api-rest/src/facturacion/datos-del-receptor.ts` y `referencias.ts` (los datos de una razón social: largos, limpieza y referencias del SII; gemelos de `frontend/src/constants/facturacion.ts`)
- `api-rest/src/clients/dto/create-client.dto.ts`, `update-client.dto.ts`, `client-contact.dto.ts`, `create-client-type.dto.ts`, `reorder-client-types.dto.ts`
- `api-rest/src/clients/entities/client.entity.ts`, `api-rest/src/clients/interfaces/clients.interfaces.ts`
- `api-rest/src/clients/tests/clients.controller.spec.ts`, `api-rest/src/clients/tests/clients.service.spec.ts`
- Usuarios fuera del módulo:
  - `api-rest/src/quotations/quotations.service.ts` (`createPublic`, `resolveRecipient`, `mandanteOf`, `update`)
  - `api-rest/src/quotations/quotations.repository.ts` (`resolveContactId`, `findContactById`, `findContactByName`, `findContactPortalToken`, `findPortalContact`)
  - `api-rest/src/quotations/envio-cotizacion.service.ts` (`correoDeDestino`)
  - `api-rest/src/quotations/quotations-cron.service.ts` (`sendQuotationFollowUps`)
  - `api-rest/src/consultas/consultas.service.ts` (`convertir`)
  - `api-rest/src/marketing/marketing.repository.ts`, `api-rest/src/marketing/segmento.ts`, `api-rest/src/marketing/audiencias.service.ts`, `api-rest/src/marketing/marketing.service.ts`
  - `api-rest/src/analytics/analytics.service.ts`, `api-rest/src/payments/payments.service.ts`
- Transversales: `api-rest/src/auth/roles.guard.ts`, `api-rest/src/cache/panel-invalidation.interceptor.ts`, `api-rest/src/logging/log-safe.ts`
- Migraciones:
  - `docs/migrations/0_initial_models.sql`, `33_quotation_contact_name.sql`, `34_client_contacts.sql`, `35_contacts_fields_and_backfill.sql`, `36_primary_contact.sql`
  - `40_cerrar_acceso_directo.sql`, `41_barrida_final_anon.sql`
  - `48_portal_del_mandante.sql`, `49_comprobantes_portal.sql`, `50_correos_a_personas.sql`, `52_adopcion_completa.sql`, `56_persona_principal_garantizada.sql`
  - `66_indices_de_consultas_calientes.sql`, `104_modulo_consultas.sql`
- Documentos: `docs/arquitectura/11_MODULO_DE_MARKETING.md`, `12_MODULO_DE_CONSULTAS.md`, `13_ENVIO_DE_COTIZACIONES.md`, `09_PLAN_DE_HOMOLOGACION.md`

**App**

- `frontend/src/pages/ClientsPage.tsx`
- `frontend/src/pages/ClientDetailPage.tsx`
- `frontend/src/services/clients.service.ts`, `frontend/src/services/clientContacts.service.ts`, `frontend/src/services/clientTypes.service.ts`
- `frontend/src/components/clientes/DatosDeFacturacion.tsx`, `frontend/src/services/razonesSociales.service.ts`, `frontend/src/utils/datosDeFacturacion.ts`, `frontend/src/constants/facturacion.ts` (las razones sociales, flujo G)
- `frontend/src/components/clientes/FichaDeConvenio.tsx`, `TarjetaConvenio.tsx`, `DocumentosDelCliente.tsx`, `EdificioConvenio.tsx` (con `utils/textoDelConvenio.ts`), `frontend/src/pages/portal/ConvenioPublicoPage.tsx`, `frontend/src/services/convenios.service.ts` (el convenio del cliente, flujo H)
- `frontend/src/hooks/useCrearCliente.tsx`, `frontend/src/components/clientes/AvisoClienteExistente.tsx`, `frontend/src/utils/avisoCliente.ts` (el aviso de cliente parecido)
- `frontend/src/utils/clientTypeColor.ts`
- `frontend/src/types/clients.types.ts`, `frontend/src/constants/clientTypes.ts`, `frontend/src/constants/api.routes.ts` (`CLIENTS`, `CLIENT_TYPES`, `CLIENT_TYPES_PUBLIC`, `CLIENT_CONTACTS`)
- `frontend/src/constants/permissions.ts`, `frontend/src/App.tsx` (rutas `clients` y `clients/:id`), `frontend/src/layout/Sidebar.tsx`
- Consumidores:
  - `frontend/src/pages/quotations/QuotationForm.tsx`, `frontend/src/components/RequestForm.tsx`, `frontend/src/pages/quotations/CreateQuotationPublic.tsx`
  - `frontend/src/pages/quotations/NegocioPage.tsx` (`contactoDe`), `frontend/src/pages/quotations/QuotationsPage.tsx` (`contactOf`)
  - `frontend/src/pages/postventa/PostVentaPage.tsx` (`fetchEvents`), `frontend/src/pages/consultas/ConsultasPage.tsx`
  - `frontend/src/pages/dashboard/DashboardPage.tsx`, `frontend/src/pages/dashboard/components/NewAccount.tsx`, `frontend/src/pages/analytics/components/TopClientsByQuotationsStats.tsx`, `TopClientsByRevenueStats.tsx`, `RecurringClientsStats.tsx`, `RevenueByClientTypeStats.tsx`
- Utilidades usadas: `frontend/src/utils/phone.ts`, `frontend/src/utils/searchMatch.ts`, `frontend/src/hooks/useCopiarDato.ts`, `frontend/scripts/portero-kit-de-la-casa.sh` (techos)
