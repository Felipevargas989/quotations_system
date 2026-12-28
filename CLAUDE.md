# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

A multi-tenant SaaS for event-business quotations ("cotizaciones"). A company creates
quotations/requirements for clients, builds them from fixed + variable services (optionally
grouped into reusable service groups and packages), tracks payments/refunds, and views
analytics. The product is branded **Eventia** (frontend package `eventia-cotizaciones`).
The codebase and UI are largely in Spanish.

Two independently-deployed apps in one repo:

- `api-rest/` — NestJS 11 REST API (the backend).
- `frontend/` — React 18 + Vite + TypeScript SPA, deployed on Netlify.

There is **no shared package**; the two apps communicate only over HTTP and share a Supabase
(Postgres) database.

## Commands

Run from `startApi.sh` / `startFront.sh` at the root, or directly in each subdir:

**Backend (`api-rest/`)** — Node >= 20:
- `npm run start:dev` — watch-mode dev server (port from `PORT` env, default 3000)
- `npm run build` / `npm run start:prod`
- `npm run lint` — ESLint with `--fix`
- `npm run test` — all Jest unit specs (`*.spec.ts` under `src/`)
- `npm run test:unit` — uses `testConfig/jest.unit.config.js`
- `npm run test:cov` / `npm run test:e2e`
- Run a single test file: `npm run test -- src/quotations/tests/unit/quotations.service.spec.ts`
- Run by name: `npm run test -- -t "creates a payment"`

**Frontend (`frontend/`)**:
- `npm run dev` — Vite dev server (port 5173)
- `npm run build` — `tsc && vite build` (type-checks then builds; `build:skip-ts` skips tsc)
- `npm run lint` — ESLint, `--max-warnings 0`
- There is no frontend test suite.

⚠ **The backend type-check MUST be run from inside `api-rest/`**:
`cd api-rest && npx tsc --noEmit -p tsconfig.json`. Running `npx tsc
--noEmit` from the repo root checks NOTHING and passes green — on
15-08-2026 that false green let a commit through that had deleted 18
service methods, and Railway caught it instead. The build that matters
is `npm run build` (nest build) inside `api-rest/`.

**Pre-commit** (`.pre-commit-config.yaml`) only runs Prettier `format` on each subdir plus
basic file hygiene. ESLint/type-check/test hooks are intentionally commented out, so CI does
not enforce them — run lint/tests manually before committing.

## Backend architecture

Each feature is a NestJS module under `src/<feature>/` following a strict 4-layer pattern:

- **Controller** (`*.controller.ts`) — routes, DTO validation, extracts the auth user.
- **Service** (`*.service.ts`) — business logic.
- **Repository** (`*.repository.ts`) — the ONLY layer that touches Supabase. Every repo method
  takes `companyId` and filters/scopes queries by `company_id` (see `clients.repository.ts`).
- **DTOs / entities / interfaces / types** — validated with `class-validator` + `class-transformer`.

Modules: `auth`, `companies`, `users`, `clients`, `quotations`, `payments`, `refunds`,
`services`, `service-groups`, `service-group-collections` (packages/"paquetes"), `plans`,
`calendar`, `analytics`, `super-admin`, `email`, `customer_satisfaction_survey`.

Cross-cutting:
- **Database**: `SupabaseService` (`src/supabase/`) is the single client. It uses the
  **service-role key** and bypasses RLS — therefore tenant isolation is enforced in application
  code via the `company_id` filter in repositories, NOT by the database. Preserve this when
  adding queries.
- **Auth**: `AuthGuard` (`src/auth/auth.guard.ts`) is registered globally via `APP_GUARD`. It
  validates the Supabase JWT `Bearer` token, loads the full user, and attaches
  `{ id, company_id }` to `request.user`. Every route is protected by default; mark public
  endpoints (e.g. public quotation creation, lead capture) with the `@Public()` decorator
  (`src/auth/public.decorator.ts`). Read the user in controllers via the `@User()` decorator.
- **Validation**: a global `ValidationPipe` with `whitelist`, `forbidNonWhitelisted`, and
  `transform` is set in `main.ts` — unknown body fields are rejected.
- **Logging**: `nestjs-pino` (`PinoLogger`, set context per class). Repositories log each query.
- **Cron**: `ScheduleModule` is enabled only when `NODE_ENV === 'production'`. Scheduled jobs
  live in `*-cron.service.ts` (e.g. `quotations-cron.service.ts`, `analyitics-cront.service.ts`).
- **Email**: `EmailModule` uses Resend (`RESEND_API_KEY`).

Backend env (`api-rest/.env`, see `.env.example`): `SUPABASE_URL`,
`SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_PASSWORD_RECOVERY_REDIRECT_URL`, `FRONTEND_URL`, `PORT`,
`RESEND_API_KEY`, `SUPER_ADMIN_EMAILS` (comma-separated allowlist for the super-admin area).

## Frontend architecture

- **API access**: all backend calls go through `src/services/*.service.ts`, which use the shared
  Axios instance in `src/services/api.ts`. That instance auto-attaches the Supabase JWT and
  transparently refreshes the session / retries once on 401. Endpoint paths are centralized in
  `src/constants/api.routes.ts`. Do not call `axios`/`fetch` directly from components.
- **Auth & state**: Supabase client in `src/lib/supabase.ts` (anon key). `AuthContext`
  (`src/contexts/AuthContext.tsx`) holds the session/user. Data fetching is via per-feature
  hooks in `src/hooks/`.
- **Authorization (RBAC)**: roles `recepcion | vendedor | operaciones | administrador` map to
  visible `Section`s in `src/constants/permissions.ts`. Gate UI with `PermissionGuard`.
- **Routing/layout**: pages in `src/pages/<feature>/`, shell in `src/layout/` (`Layout`,
  `Sidebar`). Some pages are public (landing page, public quotation creation, password
  recovery, public satisfaction survey).
- **Styling**: Tailwind CSS. Icons via `lucide-react`. Charts via `chart.js`/`react-chartjs-2`.
- **External data**: bulk service import reads `.xlsx` via `xlsx` (the old Google
  Sheets integration was removed 2026-07-28 — it was dead code).
## ANTES DE PROGRAMAR: LEER LA ARQUITECTURA ACORDADA

**Regla de la casa, puesta por Felipe el 14-08-2026.** Cuando un módulo
tiene una arquitectura conversada y escrita, **se lee ANTES de escribir
código** — completa, no de memoria.

Sus palabras: *"revisa la arquitectura hablada siempre antes de construir,
por si olvidas por los límites de tu memoria"*.

No es ceremonia. El mismo día que se puso la regla pasaron estas tres:

1. Se creó una tabla de cargos que **el sistema ya tenía** en otra parte —
   el frankenstein exacto que ese módulo venía a evitar.
2. Se preguntó de nuevo si la cantidad de un recurso era por día o total,
   **cuando ya estaba decidido y escrito** ("se necesitan diez personas,
   pero no diez personas el mismo día").
3. Se inventó una regla —"el precio decide si un cargo se contrata"— que
   contradecía algo ya acordado: que planta o freelance es un atributo de
   **la persona**, no del cargo.

Las tres se habrían evitado leyendo el documento.

| Módulo | Documento |
|---|---|
| Gestión de Personas | `docs/arquitectura/10_MODULO_DE_PERSONAS.md` — incluye el capítulo 10 con lo que enseñó el Excel tras horas de análisis, y el §12 (17-11-2026): la ventana «Desde» al cambiar entre planta y freelance, con el tipo de cada día derivado de `historial_de_tipo` (migración 210). Rama `feature/personas-desde`. Y el §12.1 (19-11-2026): el «Historial de tipo» nunca se ve vacío (la línea de origen, derivada) y «Anotar desde cuándo» para quien no tiene historial, que es SOLO un registro en `historial_de_tipo` (no toca ningún día, ni `default_kind`, ni proyecta); sin migración ni carga masiva. Rama `feature/personas-origen-del-tipo`. Y el §13 (19-11-2026): la ficha de liquidación de un evento trae también a la gente anotada en los otros eventos de esos días, con «sin propina» marcado y la caja «evento 522» (sin migración). Rama `feature/propina-otros-eventos`. Y el §14 (19-11-2026): la propina no se deshace a medias — bajar el pozo a $0 y «sin propina» borran lo repartido (nunca lo que está en nómina) y reabrir con propina adentro avisa y pide confirmar (`PropinaRepartidaService`, sin migración). Rama `fix/propina-deshacer-completo`. Y el §15 (20-11-2026): el candado a lo pagado — un día o evento con algo en nómina queda congelado (`CandadoDeNominaRepository`, en todas las escrituras de jornadas de `PeopleRepository`), y el §15.1: la foto de lo pagado — al sellar se guarda lo pagado y la nómina suma la foto (migración 213, `foto_reconstruida` en las selladas antes). Rama `fix/candado-dias-pagados`. Y el §22 (05-12-2026): el pago sigue al banco — «Seleccionada en el banco» no paga; «Pagos procesados» paga a las seleccionadas con la hora de la aprobación y «Se cayó el banco» las devuelve a pendiente (`PagoEnElBancoService`, migración 233). Rama `feature/pago-seleccionadas-en-el-banco`; **EN PRODUCCIÓN desde el 05-12-2026** (PR #479; la 233 en las dos bases) |
| Facturación electrónica (boletas, facturas y notas por facturacion.cl) | `docs/arquitectura/19_FACTURACION_ELECTRONICA.md` — plan v2 del 04-11-2026 (§9, con las decisiones E1 a E5 de Felipe): la factura la arma BelIA desde el evento y manda la OC (referencia 801, y la nota de pedido 802 si el cliente la pide); las boletas de las cabañas desde recepción; la anulación en cadena con notas de crédito y de débito; solo el resultado de facturacion.cl, y Eventia nunca guarda el certificado. Rama `feature/facturacion-electronica`. Paso 1a (migración 184: datos de facturación del cliente, `ordenes_de_compra` y `documentos_tributarios`) en el laboratorio desde el 04-11; los pasos 1 a 4 se construyen con facturacion.cl simulado. El paso 2 (la pestaña «Facturación» de Post-Venta: las OC del evento, «✨ Leer con BelIA» el PDF de la OC y la factura armada por BelIA con su vista previa y «Emitir» simulado, §9.14 y §9.15) en el laboratorio desde la noche del 04-11. El paso 3 (las boletas de recepción, §9.16, migración 187: «Por boletear» repartido por cabaña, y la boleta suelta con su tarifario aparte) y el paso 4 (la lista de Facturación con la cadena de anulaciones y las notas de crédito y de débito, §9.17) construidos el 05-11; el paso 5a (la conexión de verdad por el SOAP de facturacion.cl, dormida hasta que Felipe cargue las credenciales en Railway, con los candados de los ambientes, §9.18) construido el 05-11, y ese mismo día una sola sección «Facturación» con pestañas por cargo (§9.19); desde el 07-11 todo se factura en esa sección (§9.23): la pestaña del evento en Post-Venta salió, recepción emite boletas y facturas con el tarifario y operaciones y el administrador facturan los eventos («Facturar eventos»); esa tarde (§9.24), «Ya está facturado» en «Por facturar» para lo facturado fuera de Eventia (migración 191) y la boleta solo a un particular, con las boletas en pausa hasta que facturacion.cl las habilite; **EN PRODUCCIÓN desde el 07-11-2026** (PR #310; migraciones 184, 187, 189 y 191 en las dos bases); **conectado a facturacion.cl en producción desde la noche del 07-11** (Felipe cargó las credenciales en Railway; facturas desde la N° 381); el plan de «Recibidos» (las facturas de los proveedores) y del RUT que llena los datos del cliente, en §9.25, aprobado esa noche; y esa noche (§9.26) la OC que se sube a Documentos la lee BelIA sola, «Por facturar» dice «Pendiente», «Parcial» o «Facturado» con «Con OC» y cada OC, y «Qué parte» factura el 50 %, el 30 % u otro %; y en la madrugada del 08-11 (§9.27, migración 192) el RUT que llena todo: la nómina del SII (1,7 millones de empresas, «Cargar la nómina del SII») y `CamposDelReceptor` que llena lo vacío con lo de Eventia o del SII; y «Recibidos» con el Libro de Compras de facturacion.cl (§9.28, migración 193; el acuse espera otro OK); **los tres en producción desde el 08-11-2026** (PR #312; migraciones 192 y 193 en las dos bases; la nómina, cargada esa mañana; «Recibidos» espera el módulo WSPANELDTE de facturacion.cl, que se contrata aparte y lo decide Felipe); y esa misma madrugada (§9.29, migración 194, en el laboratorio) tus facturas anteriores: «Leer mis facturas anteriores» baja una vez los PDF de facturacion.cl y el RUT se llena con lo de su última factura, antes que con el SII; y (§9.30, migración 195, en el laboratorio) aceptar o reclamar lo recibido desde «Recibidos», solo el administrador y dentro de los 8 días de la ley; y ese día (§9.27 «El RUT arriba», §9.31 a §9.33) el RUT primero con lo que trae achurado, «Por facturar» con el buscador y la revisión una por una, «Corregir» con la pieza de «Nuevo DTE» y la fecha de emisión elegida hasta el último día del mes, dos pasos para emitir, el PDF que llega solo y el XML con su botón, **en producción desde el 08-11-2026** (PR #314, sin migración) |
| Robot de órdenes de compra (la OC que llega por correo) | `docs/arquitectura/23_ROBOT_DE_ORDENES_DE_COMPRA.md` — 09-11-2026: la rutina de correo de la empresa manda cada OC a `POST /robot/ordenes-de-compra` (llave propia `ROBOT_OC_KEY`, solo la empresa de `ROBOT_OC_EMPRESA`). El motor elige la cotización (cliente por RUT, correo o dominio; el contacto primero y después el total exacto; con duda no sube) y la deja en Documentos → «Órdenes de compra» como «OC N° · Cliente · $monto» para que BelIA la lea (doc 19 §9.26). Rama `feature/robot-oc` |
| Convenio del cliente y sus documentos | `docs/arquitectura/24_CONVENIO_DEL_CLIENTE.md` — 19-11-2026: en la ficha de un cliente que no es particular, «Convenio» (enviar por correo, aceptar en línea por un enlace personal con su constancia y PDF, o subir el firmado en papel) y «Documentos del cliente». La plantilla y sus beneficios cuelgan de la empresa (`convenio_plantillas`; sin plantilla no hay tarjeta); migración 211. Rama `feature/convenio-del-cliente`, en el laboratorio |
| Compras con IA (Proveedores → Costos) | `docs/arquitectura/25_COMPRAS_CON_IA.md` — 23-11-2026: sale el modal «Confirmar la compra»; se suben facturas, boletas, guías o pantallazos, Sonnet lee cada línea, sugiere el insumo y propone el COSTO, y nada cambia sin el check; cortes y marcas equivalentes como nombres de un insumo (`insumo_equivalentes`), definidos solo al cargar la factura; costos por proveedor. La bodega se construyó y salió el mismo día (D16). 24-11: la pestaña pasa a «Costos» con los insumos vigilados (estrella) y el stock en pausa (D18). 24-11: confirmar antes de provisionar (modal de solo lectura, D20) y «Ninguno» para las compras puntuales (D19). Migración 214. Rama `feature/provision-con-ia`. **EN PRODUCCIÓN desde el 24-11-2026** (PR #401; la 214 en las dos bases) |
| Aloha y las boletas de las cabañas | `docs/arquitectura/26_ALOHA_Y_LAS_BOLETAS_DE_CABANAS.md` — 30-11-2026: lo pagado en Aloha (el sistema de las cabañas) aparece en «Por boletear», por cualquier canal, solo la diferencia contra lo boleteado. Paso 1: `POST /aloha/avisos` recibe los webhooks de Aloha, revisa la firma y los guarda en `avisos_de_aloha` (migración 220; variables `ALOHA_EMPRESA` y `ALOHA_WEBHOOK_SECRET`). Paso 2: la pestaña «Cabañas» de Facturación (`reservas_de_aloha` y `aloha_reserva_id`, migración 221; variables `ALOHA_API_KEY` y `ALOHA_PROPIEDAD`): recepción solicita y los demás emiten. Paso 3 (doc 26 §5.3, migración 223): aparecía al registrarse el pago; desde el 02-12-2026 (§5.6, sin migración) aparece al check-in en Aloha, y la pagada sin check-in al día siguiente de su llegada con «Sin check-in». Paso 4 (doc 26 §5.4, migración 224, variable `ALOHA_TARIFA_GRUPOS`): al aceptar una cotización con alojamiento, el modal «Cerrar cabañas en Aloha» crea una reserva a $0 por cabaña en la tarifa «Eventia · grupos» y la puede liberar. Rama `feature/aloha-avisos`. «Registrar pago» en recepción (§7, 16-12-2026, migración 251, PR #529, EN PRODUCCIÓN): según quién cobra cada canal (`cobro_por_canal`), lo registrado entra a la caja abierta; el canal cobra el alojamiento y recepción los extras (P10, rama `feature/cabanas-extras-del-canal`); la OTA la anota una tarea en la nube a las 07:30, porque la API de Aloha no la trae. Recepción en tres bloques (§7.1, 16-12-2026, rama `recepcion-tres-bloques`, sin migración, en el laboratorio): check-in hoy, pendientes de boleta o factura y próximos check-in; el pago registrado pasa solo a «Pendientes» sin sumarse dos veces. El pago y su boleta o factura en un paso (§7.2) y «Movimientos de tu turno» (doc 19 §9.87), 16-12-2026, rama `pago-y-documento`, sin migración, en producción desde el 17-12-2026. «Qué se cobró» (§7.3, 17-12-2026, migración 253, misma rama, en producción desde el 17-12-2026): la ventana separa lo pendiente en Aloha (solo se nombra) de lo que compró en recepción (del tarifario, se suma aparte), con su línea en la boleta o factura. Una sola pantalla de «Cabañas» para recepción y quien emite (§7.4, 17-12-2026, rama `cabanas-una-pantalla`, sin migración, en producción desde el 17-12-2026): mismos bloques y estados, y lo solicitado se emite desde la fila de su cabaña. Los pagos entran solos desde Aloha a la caja (§7.5, 28-12-2026, rama `caja-pagos-de-aloha`, migración 288, variable `ALOHA_PAGOS_DESDE`, en producción desde el 28-12-2026): el efectivo y la transferencia solos; en la tarjeta recepción marca débito o crédito; lo que cambia con la caja cerrada lo decide quien revisa |
| Comunicaciones (en el código, `conversaciones`): Bela atiende a los clientes (Messenger, Instagram, WhatsApp, el correo, §78, y los canales de Aloha) | `docs/arquitectura/28_CONVERSACIONES_CON_BELIA.md` — 21-12-2026; EN PRODUCCIÓN desde el 23-12-2026, primero solo para Felipe y con BelIA sugiriendo (§28; migraciones 256 a 264): una sección «Conversaciones» dentro de Eventia con la misma BelIA; el semáforo para el cliente (🟢 responde, 🟡 prepara y una persona aprueba, 🔴 nunca), cuándo pasa a una persona, el pago que sigue al banco (Clay), las tablas, las herramientas, la escalera de la autonomía (§5.6), el estudio previo con los casos borde (§10) y el roadmap en fases con trámites, sprints, decisiones y riesgos (§11); el laboratorio usa canales de prueba de Meta. Rama `feature/belia-conversaciones` |
| Contabilidad y caja (resultado, caja y balance por mes, con lo que viene) | `docs/arquitectura/29_CONTABILIDAD_Y_CAJA.md` — 28-12-2026, migraciones 286 y 287, en producción, reservado al súper administrador: los libros vienen de Clay con las mismas cuentas durante 2026; una sola línea de tiempo (real, en curso, forecast); el forecast que se calcula solo (§3.1); las etapas para desconectarse de Clay (§6) |
| Monto cerrado (lo que se cobra no se mueve aunque cambien los servicios) | `docs/arquitectura/27_MONTO_CERRADO.md` — 17-12-2026, migración 254, rama `feature/monto-cerrado`, en producción desde el 17-12-2026: para licitaciones con precio adjudicado; solo administración; la diferencia sale sola, nunca un servicio inventado para cuadrar |
| Homologación de piezas | `docs/arquitectura/09_PLAN_DE_HOMOLOGACION.md` |
| Oportunidades (licitaciones y compras ágiles) | `docs/arquitectura/17_MODULO_DE_OPORTUNIDADES.md` — plan del 16-10-2026: radar con base propia, lectura con Haiku 5.5, "Generar documentos" y "Generar cotización". Rama `feature/oportunidades-radar`. En el laboratorio desde el 17-10: el radar (sprint 1a), la pantalla (sprint 2, con Se viene y competidores), quién ganó y el año anterior (sprint 1b), las bases y anexos que se suben a mano, el análisis de bases con Opus 5.5 y el panel de detalle. También en el laboratorio desde el 17-10 en la tarde (migraciones 126, 127 y 129): Mi empresa (oferente, firma, carpeta), Validar documentos y el paso 4 (la IA llena los anexos del comprador sin firma y crea la propuesta técnica; «Firmar» pone la foto de la firma después de revisar; con ejecución de código y la habilidad de Word, en `generacion/`). El sprint 4 (cotización) se ve en otro chat. En producción desde el 17-10-2026 (PR #144; migraciones 122 a 127 y 129 en las dos bases; el bot de GitHub, apagado ese día). Lo de la noche del 19-10 (la cotización de la postulación con «¿Calza el precio?», «Seguir» una licitación con su acta y su resumen de negocio, y la bandeja con un color por significado), en producción desde el 19-10 (PR #166; migraciones 144 y 145 en las dos bases). La tarde del 19-10 (decisiones 33 a 36: los respaldos de experiencia que se leen solos, «Armar postulación» —un botón con el precio—, un archivo por formulario con la firma junta y en PDF al firmar, «Firmar todos», el ZIP para Mercado Público y la cotización de una licitación de solo lectura), en producción desde las 14:59 del 19-10 (PR #169; migraciones 150 y 151 en las dos bases). Al final de esa tarde, «Bases y criterios» en dos listas (decisión 37: las exigencias con ✓ Lo tengo / ✗ No puedo y «Desistir», y los documentos a presentar cruzados con la carpeta), en producción desde el 19-10 (PR #173; migración 152 en las dos bases). Esa noche, el ZIP con «4. Otros» (lo general para contratar) y lo de UTP «No aplica» (decisión 38), en producción desde el 19-10 (PR #174, sin migración); después «Lo que tienes que conseguir» (decisión 39, PR #179), el anexo de calidad con todo el detalle (decisión 40, PR #180) y la comparación de ofertas (decisión 41, PR #181, migración 153 en las dos bases); después la propuesta técnica valorizada sin formulario técnico (42), los contactos en «Mi empresa» (43, migración 154), el anexo de experiencia con sus respaldos en un PDF (44), los respaldos que el motor busca en Post-venta al armar la postulación (45), el Word que se lee y se firma sin descargarlo (46) la página web desde Configuración de empresa (47) una sola lista de documentos para postular (48) «Volver a armar» que respeta lo firmado y reemplaza los borradores (49) la foto de la firma que se limpia sola (50), el formulario de calidad ordenado (51) la experiencia solo de los últimos 24 meses con respaldo (52) «las 10 de siempre» (53, reemplazada por la 56), las normas de la casa para llenar el formulario del comprador (54), los tickets de respaldo de Mercado Público (55), los respaldos de mayor a menor monto con «No usar» (56) un solo ítem «Subcontratar» con las variaciones al comentario interno y solo el PDF firmado a la vista (57) el Word que se borra al firmar (58), el reclamo desde la comparación de ofertas (59), la base de lo que aprendemos de las comisiones, que solo usa la comparación para predecir (60) el respaldo de la patente que va siempre con ella en el ZIP (61) «Se viene» con el semáforo de la bandeja (62, migración 156) en «Se viene», si se repite según la IA y «Descartar» (63, migración 157) la prioridad como lo de tu rubro en tu zona, sin importar el monto (64) y «Traer los documentos», las bases que llegan solas por Licify (65, variable `APIFY_TOKEN`) un solo enlace a Mercado Público, el de la cabecera (66) y «Pregúntale a la IA» sobre las bases, con caché de contexto (67, migración 159), una sola memoria por licitación: lo aclarado manda (68, migración 161) y la cotización del catamarán: se crea siempre, en sus fechas, editable y con lo que falta en rojo (69) y «Tus competidores»: con quién compite de verdad según las actas de adjudicación, los parecidos en sus compradores (Haiku), «Seguir» y «No es mi competidor» (70, migración 162) y el mapa de la competencia: solo los que compitieron contigo, la ficha como estudio de mercado, «Quién gana en tu zona» solo tu rubro y las actas que se leen solas (71, migración 163) y el rojo es reciclaje: el color es el de la IA, lo que rechaza de tu zona y tu rubro queda rojo y el resto del rojo es la basura, con su botón gris (72, sin migración) y vincular una cotización sin reescribirla, con las fechas de las bases ya puestas (73) y el catálogo manda: la IA no cambia productos por precio y «¿Calza el precio?» compara con las líneas que se postulan (74) y la experiencia la fijan las bases: respaldos de cualquier fecha, todos juntos de mayor a menor monto, y Post-venta lee primero los eventos más grandes (75) y el proceso estricto de la experiencia: la IA la propone según las bases, de las órdenes de Mercado Público de «Mi empresa» primero y de Eventia después, solo con los clientes que se pueden mostrar, y la empresa la confirma antes de armar (76, migración 164) y sin duplicados al subir la experiencia: lo que ya está en «Mi empresa» o en Post-venta se avisa y no se guarda (77) y el Word se edita en Eventia: «Editar» escribe encima del mismo Word del comprador y guarda solo los párrafos que cambiaron (78, migración 165) y «Mi postulación» en tres pasos: el precio, tus documentos con lo que falta bajo cada uno, y subir a Mercado Público (79, en producción desde el 26-10, sin migración) y «Bases y criterios» relacionado: cómo te evalúan con cómo vas, lo que te deja fuera con su estado, lo que tienes que ofrecer con un solo estado por exigencia, lo que tienes que presentar y las preguntas a la IA como bloque 5, con lo de consulta plegado al final (80, en producción desde el 26-10, sin migración; en el motor, un solo pedido al proveedor) y los avisos de cada formulario al día: arriba del documento solo los de ese formulario, y lo corregido se va solo (81, en producción desde el 26-10, solo pantalla) y la letra del formulario manda: lo que la IA escribe sin letra toma la del formulario, al llenarlo y al guardar desde el editor, y Calibri solo si el Word no dice ninguna (82, en producción desde el 26-10, solo motor) y «Validar todo» revisa el ZIP entero contra las bases: cada archivo que va, también lo de «Mi empresa» y los respaldos, leído por dentro con su carpeta, y lo que no se puede leer se avisa sin cortar (83, en producción desde el 26-10, motor y pantalla, sin migración) y todas las salvedades en «Validar todo»: lo de cada documento, con la firma que falta, ya no va bajo él en «Tus documentos» sino en el paso 3 (84, en producción desde el 26-10, solo pantalla) y grave en rojo, menor en amarillo: la IA marca cada hallazgo y lo que falta en el ZIP sale arriba sin validar (85, en producción desde el 27-10, motor y pantalla, sin migración) y «Armar postulación» es solo el precio: sin lista de formularios ni pasos, y la experiencia la elige y confirma la IA al armar, con un aviso solo si no alcanza (86, en producción desde el 27-10, motor y pantalla, sin migración) y «Validar todo» avisa solo lo que importa y revisa siempre los precios: cada celda de precio de la oferta económica, en neto si lo piden, y ya no la ortografía de los PDF y de lo de terceros, los nombres de archivo, lo que no va con la oferta ni los consejos (87, en producción desde el 27-10, solo motor, sin migración) y «Validar todo» es el contralorito: lee de «Mi empresa» lo que habilita a la empresa aunque no vaya en el ZIP y revisa siempre que pueda hacer por ley lo que ofrece, como preparar alimentos con resolución sanitaria (88, en producción desde el 27-10, solo motor, sin migración) y «Validar todo» revisa toda la documentación de la empresa, vaya o no en el ZIP: vigencia, antigüedad que piden las bases, deudas en la TGR, morosidades en el DICOM, multas en el F30, quiebra y datos, con dos tipos nuevos en «Mi empresa», TGR y DICOM (89, en producción desde el 27-10, motor y pantalla, sin migración) y el ZIP lo arma la sección 4: «Validar todo» lee solo el ZIP, el ZIP toma de «Mi empresa» lo que la sección 4 pide con la oferta y la vigencia la fijan las bases, no la fecha de «Mi empresa» (90, en producción desde el 27-10, motor y pantalla, sin migración) y en una compra ágil el precio y el plazo de entrega van en el formulario de Mercado Público, no en los documentos, y la sección 4 reconoce lo que hizo la IA, no solo lo subido (91, en producción desde el 27-10, motor y pantalla, sin migración) y el resultado de lo que postulaste llega solo: media hora después de cada pasada del radar se mira si el comprador ya eligió o adjudicó (el radar revisa las licitaciones postuladas en cada pasada, y las seguidas una vez al día), en una compra ágil las ofertas se comparan con el criterio de «Cómo te evalúan» (ahí, la ley: gana el menor precio), la postulada queda ganada o perdida con a quién y por cuánto, y Oportunidades lo avisa (92, en producción desde el 27-10, motor y pantalla, sin migración) y en una compra ágil, por ley gana el menor precio: «Cómo te evalúan» lo dice arriba y lo que agrega el comprador va debajo (93, en producción desde el 27-10, solo pantalla, sin migración) y una compra ágil sin formularios no tiene anexos: «Armar postulación» arma solo la propuesta técnica valorizada, sin la línea roja de los anexos (94, en producción desde el 27-10, motor y pantalla, sin migración) y los criterios de una compra ágil son los de la solicitud y, si no trae, el de la ley: el análisis los guarda y «Cómo te evalúan», «Validar todo» y la comparación usan el mismo (95, en producción desde el 27-10, motor y pantalla, sin migración) y las ofertas de la competencia llegan solas: al ganar o perder una licitación sin la competencia subida, sus anexos se traen del «Resumen de ofertas» público, uno por uno y sin clave (96, en producción desde el 27-10, solo motor, sin migración) y por qué perdimos: en las perdidas, debajo de la predicción de «Comparación de ofertas», la IA explica por qué y si era razonable, con el criterio de «Cómo te evalúan» (97, en producción desde el 27-10, motor y pantalla, migración 166 en las dos bases) y con el criterio de la ley, «Cómo te evalúan» ya no muestra «Ver cómo se calcula cada uno» (98, en producción desde el 27-10, solo pantalla, sin migración) y con todo firmado, «Armar postulación» dice «anexos: ya firmados» y no el rojo «No alcanzó a partir» (99, en producción desde el 28-10, motor y pantalla, sin migración) y las ganadas en su pestaña «Ganadas», al lado de «Mis licitaciones», con las por cumplir arriba y las cumplidas abajo (100, en producción desde el 28-10, motor y pantalla, sin migración) y el mercado de todo Chile desde los datos abiertos de ChileCompra: un cargador nocturno baja mes a mes 3 años de licitaciones con sus ofertas y de compras ágiles, las de eventos y alimentación con sus cotizaciones y el resto en totales por unidad de compra (101, en producción desde el 28-10, solo motor, migración 168 en las dos bases, tablas `mercado_*` fuera del respaldo diario) y el programa de integridad vale con la firma del representante legal y del coordinador: «Validar todo» no pide fecha ni las firmas del resto del personal y «Bases y criterios» reconoce la certificación dentro del programa (102, en producción desde el 28-10, motor y pantalla, sin migración) y las bases pueden pesar hasta 40 MB: en «Analizar bases» y «Pregúntale a la IA», lo que pasa de 22 MB se sube antes a la Files API y vence solo a las 2 horas (103, en producción desde el 28-10, solo motor, sin migración) y la cotización de una ganada: se crea o se vincula desde ahí (sin «Qué ofreces», la IA lo arma primero) y queda aceptada con una cuota por el total a 30 días del último día del servicio, también la ya vinculada al salir ganada, sin el correo del plan al comprador y con la tarea roja «Validar servicios contra licitación» en su hilo de seguimiento (104, en producción desde el 28-10, motor y pantalla, sin migración) y en «Validar todo» el rojo es solo lo que puede dejarte fuera de la postulación: lo que cuesta puntaje, como la firma del coordinador en el programa de integridad, sale en amarillo (105, en producción desde el 28-10, solo motor, sin migración) y «Se viene» y los competidores desde el mercado de todo Chile, con «Se viene» solo de lo que supera el umbral de cotización grande de Mi empresa (106, en producción desde el 28-10, solo motor, migración 169 en las dos bases) y los números de las pestañas cuentan lo que queda por hacer: «Mis licitaciones», las por postular que siguen abiertas, y «Ganadas», las que aún no se realizan, sin contar el día del servicio (107, en producción desde el 28-10, solo pantalla, sin migración) y la base ordenada del mercado: sobre las `mercado_*`, una capa limpia y resumida que leen «Se viene» y los competidores (`mercado_compras`, el gasto de cada comprador y lo que gana cada proveedor por mes), con el RUT sin puntos, la región y la comuna por su código oficial y un control de calidad por mes, que la base rearma apenas se carga un mes; la historia por la API apagada y «quién ganó el año anterior» desde el mercado; el radar a las 8, 12, 15 y 18 h con un ticket de mañana y otro de tarde; preguntas con nombre con su diccionario, y el rubro de cada empresa por categorías de ChileCompra (109, en el laboratorio y en producción desde el 29-10, motor y pantalla, migraciones 172 y 173 en las dos bases) y «Se viene» en la ventana de Felipe, 3 semanas atrás y 4 adelante, sin lo que el mismo comprador ya publicó este año, sea licitación o compra ágil (110, en el laboratorio y en producción desde el 29-10, motor y pantalla, sin migración); las categorías de ChileCompra no filtran: el rubro es siempre «la marca» (111 sacada por la 112 el mismo 29-10, en el laboratorio y en producción; la 174 queda en la base para un indicador de transparencia); y el ciclo de aprendizaje del semáforo: cada decisión queda anotada con el color de la IA y al descartar un modal pregunta el porqué (113, sprint 1, en el laboratorio y en producción desde el 29-10, con la migración 175 en las dos bases); el índice del año anterior hizo cargar de nuevo la bandeja (176, en el laboratorio y en producción desde el 29-10, solo la base) y «Me interesa» trae los documentos y analiza las bases por detrás, sin repetir un análisis listo o en curso (114, en el laboratorio y en producción desde el 04-11, solo motor, sin migración) y la primera pregunta después del análisis lee lo que este dejó en la caché: los dos piden el mismo formato de respuesta (115, en el laboratorio y en producción desde el 04-11, solo motor, sin migración) y las «Me interesa» que cierran sin postular se descartan solas con el porqué «No alcanzo», con el cierre de la bandeja a la derecha y en rojo (116, en el laboratorio y en producción desde el 04-11, motor y pantalla, sin migración) y, si las bases piden otro lugar, «Lo que te deja fuera» lo dice arriba en burdeo, «No es para ti», con «Desistir» de un clic (117, en el laboratorio y en producción desde el 04-11, solo pantalla, sin migración) y, en una compra ágil, el ZIP lleva solo lo que piden las bases, en una sola carpeta «Compra ágil»: la ley no pide adjuntar nada y lo general de «Mi empresa» ya no va, la patente y sus respaldos solo si la piden (118, en el laboratorio y en producción desde el 07-11, PR #309, motor y pantalla, sin migración) y «Armar postulación» arma todo desde la cotización vinculada, que se puede vincular antes de armar: la oferta sale de ella y, si las bases piden una cotización, el motor arma la cotización detallada con el plazo y los datos bancarios, con el logo y los colores de la marca; la cotización manda en los servicios y el precio que se escribe, en la plata: se reparte en la misma proporción sobre sus precios, con el redondeo en el salón, y las mismas cifras van a la cotización y a los formularios que piden precio por ítem (119, partes 1 y 2 en el laboratorio y en producción desde el 07-11, PR #309, motor y pantalla, sin migración; la parte 3a, las preguntas antes de armar y «Lo que Eventia sabe de tu empresa» en «Mi empresa», en el laboratorio y en producción desde el 07-11, PR #311, motor y pantalla, migración 190 en las dos bases; la 3b, quién hace cada papel que piden las bases (Eventia, el portal o la empresa, con el porqué) y las declaraciones sin formato en el formato de la casa, sin IA, en el laboratorio y en producción desde el 08-11, PR #313, motor y pantalla, sin migración) y los dos casos de negocio (120: «cuando yo busco el mercado», sin cotización vinculada, la cotización que piden las bases sale de lo postulado en memoria, sin crear nada en Eventia y con el precio repartido sobre el catálogo, que no cambia; «cuando el mercado me busca», se vincula y manda ella; la oferta en cuatro, igual, parecido, subcontratar y particular; el precio que parte del presupuesto; el modal sin papeles; y la ganada que avisa qué comprar o subcontratar, en el laboratorio y en producción desde el 08-11, PR #316, motor y pantalla, sin migración) y lo que pidió la 2656-97-LE26 (121: un «No puedo» vale solo para lo que se preguntó, la IA de los anexos lee la carpeta de «Mi empresa» y el representante guarda nacionalidad y profesión; en el laboratorio y en producción desde el 09-11, PR #333, motor y pantalla, migración 197 en las dos bases) y una licitación que cierra con documentos firmados no se descarta sola: «Mis licitaciones» la deja arriba con «¿La subiste?», «Sí, la postulé» y «No alcancé» (122, en el laboratorio y en producción desde el 09-11, motor y pantalla, sin migración) y «Traer las ofertas»: en «Comparación de ofertas» de una licitación, un botón trae a pedido los anexos de los demás oferentes del cuadro público de Mercado Público, sin esperar a que quede ganada o perdida y sin repetir lo que ya está (123, en el laboratorio desde el 10-11 y en producción desde el 11-11, PR #359, motor y pantalla, sin migración) y una postulada que sale desierta o revocada queda perdida sola, con «Quedó desierta: nadie fue adjudicado.» en la tarjeta (124, en el laboratorio y en producción desde el 10-11, motor y pantalla, sin migración) y la comparación de ofertas por línea: en una licitación un solo botón, «Traer y comparar»; la IA lee las bases y todo lo que quepa de cada oferta, compara cada línea por separado, cita las bases antes de marcar una falta y no afirma lo que no vio (125, en el laboratorio y en producción desde el 11-11, PR #361, motor y pantalla, sin migración) y las bases en Excel se leen: la IA abre el .xlsx como texto, igual que el Word, en el análisis, las preguntas y «Validar todo», y el .xls antiguo se avisa (126, en el laboratorio y en producción desde el 11-11, PR #362, solo motor, sin migración) y la comparación de ofertas también lee los Excel, con el mismo lector (127, en el laboratorio y en producción desde el 11-11, PR #363, solo motor, sin migración) y el reclamo va después de la resolución: sale de las tarjetas a la sección «Reclamos» del final de la pestaña, solo en una perdida, con el texto hecho para el formulario de reclamos de Mercado Público (3.500 caracteres) y los plazos; salen «El resumen de la IA» y «Para la próxima»; y el acta de evaluación llega y se lee sola desde la adjudicación publicada (128, en el laboratorio y en producción desde el 11-11, PR #364, motor y pantalla, sin migración) y la segunda vuelta del semáforo: el monto mínimo de la empresa pinta rojo lo que pide menos (Valle del Sol, $700.000) y el catering servido donde el comprador pasa a «Qué no vende» (129, sprint 1 en el laboratorio y en producción desde el 11-11, PR #365, motor y pantalla, migración 204; el sprint 2, las nuevas verdes y amarillas que se preparan solas después de cada pasada del radar y el montón «No es para ti», en el laboratorio desde el 11-11 y en producción desde el 12-11, PR #366, motor y pantalla, migración 205) y en «Cómo te evalúan», cuando el peso cambia por línea, en la columna va solo el peso con que parte y lo demás baja a una línea chica (130, en el laboratorio desde el 11-11 y en producción desde el 12-11, PR #367, solo pantalla, sin migración), y la prueba de la lectura corta de las bases con Haiku, «¿es para la empresa?», escrita solo en su tabla (132, la prueba en producción desde el 12-11, PR #368, solo motor, migración 206; la v1 botó 2 de las 8 postuladas; la v2, con el criterio del análisis y Sonnet a pedido, en producción desde el 12-11, PR #369, botó 1; la v3, en producción desde el 12-11, PR #370, donde solo Sonnet pasó la vara; el flujo, que en cada pasada lee las nuevas verdes y amarillas con la lectura corta en Sonnet, una sola constante, en vez de Opus y muestra el cuadro «Bases leídas solas», en el laboratorio); lo que Mercado Público no entrega se reintenta hasta 4 veces, lo que igual falta queda «sin traer» y se avisa en ámbar, y cada oferente del cuadro entra a la comparación con su total (163, en el laboratorio desde el 06-12, motor y pantalla, sin migración); su mapa es `mapa/24_OPORTUNIDADES.md` |
| Evia, la IA de Eventia (la ventanilla de chat) | `docs/arquitectura/20_EVIA_LA_IA_DE_EVENTIA.md` — plan del 03-11-2026: actúa con el usuario que escribe, solo herramientas cerradas, propone y la persona aprueba; el semáforo de lo que puede hacer, las cotizaciones aceptadas y el tope de US$ 100 al mes. Se llama BelIA (por Bela). En la rama `feature/evia-asistente`: la fase 1 (consultas, migración 180) en el laboratorio desde el 03-11, y la fase 2 (las propuestas con «Sí, aplicar», migración 181, y lo que hay que comprar con la cuenta de Compras, que se mudó al motor como `@consolidacion`) en el laboratorio desde el 03-11 en la noche; las dos fases, con la respuesta en vivo, los avisos y «Crear evento», en producción desde el 04-11-2026 (PR #288, main `cc03e22d`; migraciones 180 y 181 en las dos bases); la firma «BelIA» con su carita en la bitácora, la conversación guardada por persona (solo la ve esa persona; parte de cero si cambia el cargo) y BelIA para recepción, sin montos y solo requerimientos, en producción desde la tarde del 04-11 (§13, migración 182 en las dos bases); las mejoras de esa tarde (la «×» que guarda, clientes sin tildes y de a varios, fichas al día, personas del evento y descuento con tope), en producción desde ese mismo día (§14), y «una sola IA» (§15: Felipe decidió el 04-11; todo lo que escribe la IA de Eventia firma BelIA, también «Generar seguimiento»; las rutinas de correo de la empresa van aparte), BelIA para todas las empresas con un cupo de US$ 10 (§16, migración 183 en las dos bases), en producción desde la tarde del 04-11; el cerebro común de la IA de Eventia (`api-rest/src/cerebro/`, §15 etapa 2), en producción desde la tarde del 04-11; y las seis mejoras del §17 (el micrófono, el cliente abierto, la fecha, el seguimiento desde el chat, lo que aprende de las correcciones con la migración 185 y el cerebro común en Oportunidades), en producción desde la noche del 04-11; y (§18, 10-11-2026, rama `feature/belia-guia`, migración 202) la «Guía de la casa» en Mi empresa, que escribe solo administración y lee toda la IA de la empresa en su cerebro, y BelIA que muestra de las cotizaciones lo mismo que la pantalla según los tipos de cliente de cada cargo; su mapa es `mapa/25_BELIA.md` |
| Recepción cotiza a los particulares | `docs/arquitectura/21_RECEPCION_COTIZA_PARTICULARES.md` — plan del 04-11-2026 (Felipe: *"perfecto todas tus indicaciones"*): recepción ve, crea, edita y envía las cotizaciones de clientes particulares, con su seguimiento y BelIA con esos montos; sin descuento, sin aceptar ni cobrar. Una sola regla en el motor, `AlcanceDeRecepcion`; migración 186 (`client_types.es_particular`). Rama `feature/recepcion-particulares`; R1 (el motor) y R2 (la pantalla) escritos el 04-11 en la noche. El calendario de recepción sigue solo mirando: pide `vista=calendario` y lo que no es de particulares le llega sin plata. R3, primera parte (05-11): BelIA le da completo lo de un particular (marca `particular: true`, red `taparPlata`) y se lo deja cotizar (`propuestas/de-recepcion.ts`); recepción lee el catálogo. R3, segunda parte (05-11): BelIA avisa los clientes mal clasificados y propone corregirlos (`mal-clasificados.ts`, `cambio-de-cliente.ts`, tarjeta «Corregir el cliente»). El 05-11, el filtro por tipo de cliente del tablero, para todos (a recepción, solo los tipos particulares; mapa 02 §6). **En producción desde el 05-11-2026** (PR #302, main `a2a935ed`; la 186 en las dos bases) |
| Permisos por cargo (los interruptores) | `docs/arquitectura/22_PERMISOS_POR_CARGO.md` — 05-11-2026 (la maqueta, aprobada: *"si me parece perfecto"*): una pestaña en Gestión de usuarios con un interruptor por permiso y por cargo. Lo de fábrica es lo de hoy, lo cumple el motor (`@Permiso` y `@DentroDe` junto al `@Roles` de cada puerta), el administrador nunca queda afuera y el plan manda arriba. Catálogo aprobado el 05-11-2026, con el Calendario del vendedor prendido. **EN PRODUCCIÓN desde el 06-11-2026** (PR #304, `main` 54d150b6, web 6aed463f; migración 188 en las dos bases); el commit de Facturación 977c490b llegó a producción con Facturación el 07-11-2026 (PR #310); una puerta nueva tiene que decir de qué sección es (`auth/tests/permisos-de-fabrica.spec.ts`). Los tipos de cliente de cada cargo (§9, aprobados el 05-11: *"si vamos"*): un interruptor por tipo y por cargo en la misma tabla (`tipo_cliente:<id>`, sin migración); de fábrica, recepción los particulares y los demás todos; la tanda 1 (pantalla, Cotizaciones, Calendario y BelIA, que ahora marca `trabaja: true`) en el laboratorio desde el 05-11 y la tanda 2 (Post-Venta: listas filtradas y `@DelEvento` en cada puerta de un evento, con `TipoDelEventoGuard`; la lista que las nombra es `clients/tests/del-evento.spec.ts`) en el laboratorio esa noche, la tanda 3 (Compras y la planificación de Personal, §9.7) en el laboratorio después, y la tanda 4 (Clientes, Encuestas y Dashboard, §9.8; Análisis se calcula en el motor para un cargo con un tipo apagado) programada al final: las cuatro, sin migración. Las 9 puertas «más abiertas que sus pantallas» (§4.3), decididas el 06-11-2026 (*"si hazlo si"*): seis pasan a la sección de su pantalla y se borran tres que nadie llamaba, entre ellas el calendario viejo (`GET /calendar/events`, con el módulo `calendar`); en el laboratorio y **en producción desde el 06-11-2026** (PR #307, rama `feature/puertas-mas-abiertas`) |

Viven **dentro del repo** desde el 14-08: antes estaban solo en la carpeta
maestra, sin versionar y fuera de los respaldos — un solo archivo en un solo
disco, con horas de análisis adentro. En la carpeta maestra quedó un puntero.

**Si el documento contradice lo que uno cree recordar, manda el
documento.** Y si la conversación cambia una decisión, **se actualiza el
documento en el mismo movimiento** — un acuerdo que solo vive en el chat
se pierde en la próxima sesión.

## EL MAPA DEL SISTEMA Y EL GRAFO — ANTES DE TOCAR CÓDIGO

**Regla de la casa desde el 11-09-2026.** Felipe: *"ya está tan grande el
sistema que me asusta pedirte cambios y tocar cosas, y mi memoria ya no sabe
bien todo cómo está hecho"*. Existe un atlas verificado contra el código y un
grafo de dependencias. Antes de cambiar algo, en este orden:

1. Leer `docs/arquitectura/mapa/00_MAPA_DEL_SISTEMA.md` y el mapa del módulo
   que se va a tocar, con su sección **Zonas de riesgo**.
2. Si el cambio altera un proceso de negocio, leer su recorrido en
   `docs/arquitectura/mapa/flujos/`.
3. Revisar en `docs/arquitectura/mapa/21_INCIDENTES_Y_LECCIONES.md` qué se
   rompió antes en esa zona, y en `20_CONEXIONES_Y_ZONAS_DE_RIESGO.md` qué
   otros módulos dependen de ella.
4. Preguntarle al grafo qué se afecta: `graphify affected "NombreDeLaPieza"`
   (con `export PATH="$HOME/.local/bin:$PATH"`; el grafo vive en
   `graphify-out/`, no se versiona y se rehace solo después de cada commit).

**Esto tiene GRILLETE desde el 19-09-2026** (`.claude/hooks/guardian-del-atlas.py`,
enganchado en `.claude/settings.json`): antes de escribir en
`api-rest/src` o `frontend/src`, la sesión tiene que haber leído algún
capítulo de `docs/arquitectura/mapa/` **o** haber consultado el grafo.
Basta una vez por sesión; documentos, migraciones y pruebas pasan libres.
**Vigila también los cambios por consola** (heredoc de python, `sed -i`,
`cat >`), que es como se editan la mayoría de los archivos: la primera
versión solo miraba Edit/Write y no habría frenado ni uno de los cambios
de ese mismo día. Leer nunca se bloquea, y formatear (`prettier --write`)
tampoco: no decide nada.
Felipe lo pidió textual —*"dejemos algún grillete para que siempre leas el
atlas o el grafo antes de tocar algo"*— el mismo día en que quedó a la
vista que tres sprints completos se construyeron sin abrir el grafo ni una
vez. Mismo principio que el portero del kit de la casa: **un cartel es un
cartel, un portero es un portero.** Si el grafo no encuentra piezas
recientes está atrasado: `PYTHONHASHSEED=0 GRAPHIFY_SKIP_HOOK=1 graphify update .`
y después el guardián de nombres (`atlas_pendiente/mantener_nombres_del_grafo.py`);
el gancho de post-commit lo rehace solo, pero deja el trabajo a medias si
la sesión se cierra antes de que termine.

**El mapa se mantiene en el mismo commit que el código.** Todo cambio que
altere un flujo, una regla de negocio, un endpoint o una tabla actualiza el
mapa del módulo (y el flujo, si aplica) y renueva su línea de estado. Un mapa
desactualizado es peor que no tener mapa. Si la cabecera de un mapa dice
"BORRADOR SIN VERIFICAR", verificarlo contra el código antes de construir
encima. Los documentos de arquitectura por módulo (09 a 13) siguen mandando
sobre el atlas si se contradicen; la contradicción se anota en ambos.

## The house kit — REUSE BEFORE YOU WRITE UI

**Rule: before writing any piece of interface, check `src/components/` and
`src/utils/` first.** These pieces already solved the edge cases — a
hand-rolled copy will rediscover them one bug report at a time. This is not
a style preference: on 13-08-2026 a dropdown was hand-rolled next to an
existing one and cost four rounds of corrections (search arguments
inverted, an empty bordered box, the panel pushing the modal's buttons,
and no close-on-click-outside) — every one of them already handled inside
`SelectWithSearch`.

| Piece | Use it for | In |
|---|---|---|
| `components/selects/SelectWithSearch` | **pick ONE value** — arrows/Enter/Escape with the marked option kept in view, typing marks the first match so Enter picks it (06-10-2026), opens up when there's no room below, sizes itself against the nearest scroll container, closes on outside click, optional `group` (section headers), `hint`, `dotClass`, `tamano`, `mostrarConteo`, `aspecto="texto"` with its own `claseTexto` colour; shows the saved label even when it left the catalog | 17 screens |
| `components/selects/AgregadorDeItems` | **ADD several to a list** — never shows the selection, stays open with the cursor in the search box, marks the first row for type+Enter, tall list, always opens downward, controlled `abierto`/`onAbiertoChange` so the screen owns open/close | 4 |
| `components/selects/SelectorDeFiltro` | **a filter with few options** (24-12-2026): compact two-line box, what it filters on top and the choice below, blue only when it differs from `sinFiltrar`; several sit side by side in one row. Keyboard, colour dot (`punto`), amber count (`cantidad`, and `aviso` visible while closed). `grande` for a row with room (Contabilidad). No search box: long lists and form fields stay with `SelectWithSearch` | 1 |
| `hooks/useListaBuscable` | the shared engine of both: filtering, keyboard, keep-in-view, close-on-outside-click. **Fix it here and both pieces get it** | — |
| `components/MultiSelect` | multiple choice with chips. `compacto` (05-11-2026) makes it a filter chip the size of the board's sort chip: blue when something is picked, the whole list in view, a colour dot (`dotClass`) and a count (`cantidad`) per option, «Ver todos» instead of Select/Clear all | 8 |
| `components/inputs/NumberInput` | any numeric field (Chilean decimal comma, dot→comma) | 16 |
| `components/inputs/SelectorColacion` | the meal break (30 min / 1 h, never zero). Same `event_staff` row in Planning and in Liquidación — editing it in one shows in the other; there is no second copy to keep in sync | 4 |
| `components/toast/Toast` | every notice — **never `alert()`/`confirm()`** | 18 |
| `components/ConfirmInline` | confirmations anchored to the button, no browser popups | 10 |
| `components/QuantitySelector` | quantity steppers | 3 |
| `components/grilla/GrillaDeDias` | day-columns grid with per-day counters + 3 value columns; FIXED shared widths so two stacked grids align column-to-column. Optional `seccion` (09-11-2026): a section title over several bands, drawn as a solid colour tab with a thin line (`TituloDeSeccion`, also used by the day summary) — Planificación uses it for Eventos / Personal de planta / Personal Staff; optional `grupoBarra`: a one-line band in its own colour with a bar over its days, its colour line running down all its rows (each event, in cascade); optional `anchoTitulo` (Planificación 22rem, Gestión keeps w-56); optional `calendario` (white card, month shown once); `resaltarDia` puts today's number in a blue circle | 3 |
| `hooks/useArrastreDeArchivos` | **drag-and-drop of files** — lights up only for FILES, depth counter (no flicker over children, Safari included), window-level safety net so a file dropped outside never navigates the tab. Spread `zona` on the receiving element. Since 20-10-2026 it also powers `pages/postventa/FormularioDeRegistro` (the one form of «Registrar pago» and «Registrar reembolso», blue or red). `SeguimientoPanel` and three other screens still carry hand-rolled copies: move them when you touch them | 2 |
| `components/Estrellas` | star ratings (display avg or click-to-rate); "sin evaluar" is NOT zero stars | 2 |
| `components/Modal` | any dialog: anchored top, capped height, header always visible, Escape + backdrop close. `lado="derecha"` (17-10-2026) opens it as a full-height side panel, like Licify's summary. A hand-rolled centred modal that scrolls its own overlay loses its header off-screen when tall (Cargos, 17-08) — do not hand-roll. Personal has zero hand-rolled modals since 18-08; **known debt** (older, in production, untouched): `PhotoPopup`, `CelebracionRealizada`, `GestionTab`, `FixedServicesBySection`, `VariableServicesByCategory` — migrate when you touch them (`FileViewLink` moved on 19-10-2026; `EditRegistroModal` became `pages/postventa/RectificarPagoModal` on `Modal` on 11-12-2026) | 9 |
| `components/FileViewLink` | **see a stored file without downloading** — «Ver» + the shared viewer: PDF in the browser's own viewer, images, and since 19-10-2026 Word `.docx` drawn in place (`VisorDeWord`: docx-preview loaded only on first use, inside a shadow DOM, no embedded HTML, links limited to http(s)/mailto). Asks the engine for a signed link each time it opens; optional `acciones` beside Descargar (Firmar in «Mi postulación»); since 06-11-2026 an optional `boton` replaces the «Ver» trigger (the eye in the Facturación list), and `storage.service.descargarArchivo` downloads directly without the viewer; since 08-11-2026 `abrirAlMontar` also opens it when the request arrives after it mounted (the Facturación list fetches a missing PDF first), and `alCerrar` lets the caller forget the request | 5 |
| `components/MenuDeAcciones` | **the «⋯» menu of a card** (15-12-2026): actions used once in a while go here so the card stays for reading. `acciones` with `texto`, `icono`, `alElegir`, `desactivada` + `motivo`; closes on pick, Escape and outside click. NOT for choosing a value (`SelectWithSearch`) | 1 |
| `components/Tooltip` | read-only detail on hover (CSS only, opens upward, dark). Also sets `title` so the browser shows it when the panel is clipped. NOT for choosing values — that is `SelectWithSearch` | 1 |
| `components/FijoDeCategoria` | the amber «fijo» seal of a fixed-section item, with its one exception: remove it ONLY in this quotation, behind a ConfirmInline (Felipe, 09-09-2026: 99 % of the time the item must stay; CCU #408 was the 1 %). The catalog is untouched and the next box brings it back. Same piece in the cotizador and in Post-Venta Servicios | 2 |
| `components/servicios/PrecioDeLaCotizacion` | **the price card of a quotation** (17-12-2026, doc 27): discount (% or $, capped by role) or «Monto cerrado», plus the summary lines. Cotizador and Post-Venta → Servicios | 2 |
| `components/ListaDeNotas` | **a list of notes** (05-12-2026): each note a line with its amber ■ and an «x»; the box adds with Enter or «+ Agregar» and saves at once; notes are not edited, deleted and rewritten. Variants `evento` (box on top), `dia` (box below); `compacta` (smaller ■, lower rows), `largoMax`, `soloLectura`. Kitchen sheet (event and day notes) and Plan del día (Notas del día; the AM/PM tasks keep their own «•» list, `ListaDeTareas`) | 2 |
| `components/ChipDeEstado` | status pill that opens the other statuses, each in its own colour | 1 |
| `components/IconoWhatsApp` | the real WhatsApp logo | 2 |
| `components/PageSkeleton` | loading state of a whole page | 3 |
| `components/PermissionGuard` | gate a route by its `section`: since 05-11-2026 (doc 22) the section's **permiso por cargo**, from the list the engine sends in the profile (`useAuth().permisos`) — the same question the menu asks. `permiso` overrides it (Consultas), `derecho` adds the plan lock | 28 routes |
| `components/Interruptor` | **any on/off switch** (05-11-2026, doc 22): `role="switch"` + `aria-checked`, Space/Enter, `candado` with its `motivo` (the lock is drawn inside the knob since 24-12-2026, so every switch keeps the same width and column), `ocupado` while saving. Never a checkbox for prendido/apagado | 1 |
| `components/servicios/BandasPorDia` | **service boxes grouped by day** (20-11-2026, in the lab, not in production): with more than one event day the boxes fall into bands «Día N · lunes 23-11» (UTC date) with meal chips (desayuno amber, almuerzo green, cena violet, alojamiento cyan; «falta …» dashed grey; «+ Extra» pink — the meal comes from the saved-menu/box name first, then the category; «Almuerzos & Cenas» fills the first missing one), box count, day total, fold per day and «Plegar todos los días», «+ Agregar al Día N». The screen still draws each box with its usual `.map` as `children`; with ONE day nothing changes. `resaltar` (from `resaltarA(indice)`) unfolds, lights and scrolls a box whose day changed. Its pure helpers live in `utils/serviciosPorDia` (`moverDentroDelDia` for ▲▼ within the day, `insertarEnDia`, `contarDiasDelEvento`, `rotuloCortoDeDia`), and `utils/repartirPaquetePorDia` puts each box of a loaded package on its day. Cotizador and Post-Venta → Servicios | 2 |

Utilities worth knowing before reinventing: `utils/searchMatch`
(`matchesSearch(query, ...targets)` — **query first**, accent/order
insensitive), `utils/dates` (`formatISOUTCDateToString` — event and
due dates are UTC midnight; `new Date()` shifts them a day in Chile),
`utils/phone` (Chilean canonical `+56XXXXXXXXX`), `utils/quotationMoney`
(the single source of truth for quotation totals), `utils/apiErrors`
(`humanizeApiError`), `utils/eventoCongelado` (a realized event is frozen),
`utils/circuloDeMarca` (the company logo of the public form, the
quotation document and the kitchen sheet: the logo alone, no circle, when
there is one; a brand-colour circle with initials when there is none — a
transparent logo in the brand colour vanished on 22-09-2026).

**A guard enforces this — `npm run portero`, and a CI step.** Prose in a
doc is a sign, not a barrier: the Calendar filter was hand-rolled next
to `MultiSelect` by someone who never read this section. The guard lives
in `frontend/scripts/portero-kit-de-la-casa.sh` and works like the
backend's lint ceiling — it does not judge today's code, it only stops
each number from GROWING.

It is **generic on purpose**: one `revisar` line per piece, so a new
house component is protected from day one by adding a line — never by
writing a second guard. Ceilings measured 13-08-2026:

| Rule | Ceiling | Reuse instead |
|---|---|---|
| hand-rolled dropdown with a search box | **0** | `SelectWithSearch` / `AgregadorDeItems` |
| native `<select>` | 0 | `SelectWithSearch` |
| hand-rolled floating panel (any) | 15 | `SelectWithSearch` / `MultiSelect` |
| `alert()` | 0 | `Toast` |
| `confirm()` | 0 | `ConfirmInline` |
| native `type="number"` | 0 | `NumberInput` |
| hand-rolled `role="switch"` (05-11-2026) | 0 | `Interruptor` |
| hand-rolled day bands («Agregar al Día», «Plegar todos los días») (20-11-2026) | 0 | `BandasPorDia` |

Since 26-08-2026 the guard also enforces **file size** (both apps,
api-rest included): the count of files over 800 lines must not grow
(ceiling 27, measured that day), and the 7 giants (QuotationForm,
PostVentaPage, DashboardPage, ServiciosTab, people.service, ComprasTab,
FichasTab) are frozen by name at their measured size +50 slack. When
touching a giant, extract the piece you came to add into its own file
(strangler style — never a big-bang rewrite); when one shrinks, lower
its ceiling in the same commit.

**Lowering a ceiling is part of migrating, not a follow-up.** The guard
prints the new numbers when the debt drops; apply them in the same
commit or the ground gained is left free to lose again.

The floating-panel rule is deliberately wider than the others: it is
what would have caught the Calendar multi-select, which has no search
box. It also counts legitimate action menus — that a new panel forces a
moment's pause is the point.

The guard strips comments (with multi-line block state) before
counting, so the half-dozen comments that *mention* `confirm()` or
`<select>` are not miscounted as debt. When adding a rule, only add one
whose hand-rolled form is recognisable by a reliable regex — a guard
with false alarms gets ignored, and then it protects nothing.

When it stops you and neither piece fits, **grow the shared piece** so
all its screens benefit — do not write a copy.

Known debt, measured 13-08-2026 (an earlier count in this file was
wrong — it double-counted a tab bar and missed a dead file):

- **6 hand-rolled dropdowns with search** — `QuotationForm` ×3,
  `ServiciosTab` ×3. These are the literal copies; this number should
  reach zero.
- **1 hand-rolled multi-select** — `Calendar`'s status filter. Its home
  is `MultiSelect`, not `SelectWithSearch`.
- ~~1 dead file — `CategorySelector.tsx`~~ — buried 04-09-2026 (lint
  lote 1b); the floating-panel ceiling dropped 14 → 13 with it.

As of 13-08 `SelectWithSearch` carries every feature the copies had
(that is why `group`, `hint`, `dotClass` and `keepOpenOnSelect` exist),
so migrating one is now a straight win rather than a trade-off. Do it
when you touch those screens, validating each, and lower the ceiling in
the guard when you do — otherwise the ground gained is silently
available to lose again.

- **Route-level code splitting**: pages behind login are `React.lazy` in `App.tsx`
  (Suspense fallback `PageLoader`). New authenticated pages must be lazy too.

Frontend env (`frontend/.env`, see `.env.example`, all `VITE_` prefixed): `VITE_SUPABASE_URL`,
`VITE_SUPABASE_ANON_KEY`, `VITE_EVENTIA_API_REST` (backend base URL).

## Database & migrations

Supabase/Postgres is the single source of truth, shared by both apps. There is **no automated
migration runner** — SQL is applied manually in Supabase. `docs/migrations/0_initial_models.sql`
and `frontend/databaseSchema/database_schema.sql` are context-only snapshots of the full schema
(not meant to be executed). When you change tables, also update the relevant entities/interfaces
in both apps.

**Every DB change MUST be recorded as a migration.** Rules:

- Add a new file under `docs/migrations/` following the existing numbered naming convention:
  `<next-number>_<kebab-or-snake-descriptive-name>.sql` (e.g. `5_add-discount-column.sql`).
  Look at the highest existing number and increment it.
- If the migration needs existing rows to be populated/updated to remain consistent (new
  non-null column, denormalized field, data reshape, etc.), also add a **backfill script**
  alongside the migration whenever it is necessary. Keep it in the same `docs/migrations/`
  folder (e.g. `5_add-discount-column.backfill.sql`) so the schema change and its data fix
  travel together.
- Migrations are **NOT run by this repo or by the app** — they must be executed manually in the
  external DB provider (Supabase). After creating a migration, **explicitly tell the user (or
  the AI running the task) that they must run the SQL command in the DB provider.** Never assume
  a migration has been applied.

## Git & PR workflow

- **Never commit or merge directly to `main`.** All work happens on a feature branch following
  common conventions: `feature/<short-descriptive-name>` (e.g. `feature/add-service-discounts`).
- **Prefix every commit message with the area of the change** in square brackets:
  `[database]`, `[backend]`, or `[frontend]` — e.g. `[database] add migration for service discounts`.
  If a commit spans multiple areas, prefer splitting it; otherwise list the areas.
- When a feature is ready, **open a PR from the feature branch targeting `main`** (follow common
  PR conventions). Merging into `main` always goes through a PR — direct merges are not allowed.
