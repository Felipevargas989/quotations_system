# Mapa: Personas: directorio y planificación

> **Estado: verificado una vez contra el código** (commit 0de0ddb, 11-09-2026), revisada la columna de llamadores el 14-09-2026; las dos bandas por el tipo de cada jornada, al día el 22-10-2026. La silla vacía que toma el valor de su cargo (`utils/valor-del-cargo.ts`), al día el 04-11-2026. La sábana en tres secciones, todo evento del rango, el «+» antes y después, el seguro de Staff y el pago del día (doc 10 §5), al día el 09-11-2026. Las horas de la semana de planta sin la fila que la liquidación trae a un evento (doc 10 §11), al día el 10-11-2026. La ventana «Desde» al cambiar de tipo y el historial de tipo (doc 10 §12, migración 210), al día el 17-11-2026. La línea de origen del historial y «Anotar desde cuándo» (doc 10 §12.1, sin migración), al día el 19-11-2026. La gente de los otros eventos del día que la ficha de liquidación trae (doc 10 §13): invisible en la planificación, y sacar a alguien se lleva sus traídas intactas de los otros eventos, al día el 19-11-2026. Todo se achura cuando se liquida y el realizado pide confirmar (doc 10 §19, `GET /people/staff/cerrados`), al día el 03-12-2026. La sábana sin pinchar (doc 10 §20): el nombre del evento con personas y sin fecha, los días fijos arriba y el globo de cada casilla, al día el 04-12-2026. El día quitado y el día de más (doc 10 §26), al día el 10-12-2026. El formato de la hoja del Plan del día y el orden de los cargos (doc 10 §28), al día el 14-12-2026. Lo confirmado desde el link es firme (doc 10 §27.3), al día el 02-01-2027. Falta la etapa de completar lo que no quedó escrito. Parte del atlas de docs/arquitectura/mapa; el índice es 00_MAPA_DEL_SISTEMA.md. Actualizado el 05-11-2026 con los tipos de cliente de cada cargo (doc 22 §9.7): con un tipo apagado, sus eventos no aparecen en la planificación.

## 1. Qué hace

Es la mitad "de antes del pago" del módulo que en el menú se llama **Personal** (`/personas`). Guarda la **libreta de la gente que trabaja**: nombre, RUT, teléfono, datos bancarios, cargo habitual, si es de planta o freelance, sus días laborales y su horario, su situación (activa, no disponible o bloqueada) y sus evaluaciones con estrellas. Los **cargos** (garzón, cocina, cajera…) se administran acá y son solo nombres.

Encima de esa libreta vive la **Planificación**: una sábana de 28 días con todo lo que viene. Gestión (Post-Venta) pone las **sillas** de cada evento: cargo, día y valor. Acá se les pone nombre, se acuerda el monto de cada freelance y se confirma. La **planta** se carga sola un año hacia adelante según los días laborales de su ficha, y sus cambios de día se hacen desde la casilla o desde el calendario de la persona.

Solo lo usa el administrador, en tres momentos:
- **Antes del evento**: sentar gente en las sillas.
- **El día del evento**: el resumen del día, con horarios y recados.
- **Después**: las horas y la gente de esas mismas filas pasan a Liquidación, y al cerrar se evalúa.

La liquidación, las propinas, la nómina y el histórico están en el mapa 08.

## 2. Pantallas y rutas de la app

| Ruta de la app | Componente principal | Archivo | Qué hace el usuario ahí | Rol que la ve |
|---|---|---|---|---|
| `/personas` (menú "Personal") | `PersonasPage` | `frontend/src/pages/personas/PersonasPage.tsx` | Contenedor con 5 pestañas: Planificación · Liquidación · Nómina · Histórico de pagos · Staff. Abre en Planificación y recuerda la pestaña y la búsqueda en `localStorage` (`eventia_personal_pestana`, `eventia_personal_busqueda`). Los botones Cargos y Nueva persona salen solo en Staff (Felipe, 17-08) | administrador (`SECTION_ROLES.people` = `ADMIN_ONLY` en `frontend/src/constants/permissions.ts`; `PermissionGuard` en `App.tsx`; entrada del `Sidebar` con `section: "people"`) |
| `/personas` → Planificación | `SemanaTab` | `frontend/src/pages/personas/SemanaTab.tsx` | La sábana: desde el 09-11-2026, 2 semanas desde el domingo (o 30 días con el selector «2 semanas · 30 días» junto a «hoy»), con flechas de a una semana; antes, 28 días con flechas por mes. Tiene filas "evento · cargo" que cuentan sillas por día: tiene/necesita, ámbar donde falta y verde con todos confirmados. Muestra el aviso "+N sin día" y, abajo, las bandas **Personal de planta** y **Personal Staff** (con "+ cargo"). Cada jornada sin evento va a la banda de su tipo: planta arriba y freelance abajo. Un cargo con gente de los dos tipos sale en las dos (21-10-2026, `bandasDelStaff.ts`). Desde el 09-11-2026 va en **tres secciones** con su color (Eventos, Personal de planta, Personal Staff; `seccion` de `GrillaDeDias`), cada una con su título en una pestaña de color y una línea fina (`TituloDeSeccion`, igual en los bloques del resumen del día); **los eventos van en cascada**, del que parte antes al último (`compararEventos`), cada uno con su color, su número y una barra sobre sus días (`coloresDeEvento.ts`, `grupoBarra` de `GrillaDeDias`); desde el 19-11-2026 **el número del evento es un enlace** que abre su ficha de Post-Venta (`/post-venta/:id`) en pestaña nueva, igual que el Calendario, solo para quien tiene el permiso `postventa` (`barraDelEvento.ts`); con el «+» de planta en azul, el de Staff en lila y el de antes y después del evento callado en su color, sin puntitos fuera del evento, hoy en un círculo azul solo en la cabecera, el mes una vez y todo sobre blanco (`calendario` de `GrillaDeDias`); **todo evento del rango aparece**, aunque no tenga sillas (fila «Elige el cargo», que pregunta el cargo con `ElegirCargoDelEvento`); cada evento lleva su «+ cargo» (`SelectorDeCargo.tsx`), y el «+» sale en sus días (ámbar) y hasta 4 antes y 4 después (gris punteado; `eventosDeLaSabana.ts`). Al abrirse proyecta la planta una vez por sesión. Desde el 03-12-2026 (doc 10 §19, reemplaza la regla del 30-11) **todo se achura cuando se liquida**: un evento con su ficha cerrada y un día de staff o de planta con su propina resuelta (o ya pagados) salen achurados y no se abren, con «Liquidado» o «Pagado» en vez de su «+ cargo»; quién está cerrado lo dice el motor (`GET /people/staff/cerrados`, `CandadoDeNominaRepository.cerradosEnRango`) y la pantalla solo lo pinta. **Un evento realizado y sin liquidar sigue abierto**: al abrir su casilla pregunta «Este evento ya se realizó: ¿agregar igual?» (una vez por evento y visita) y el alta viaja con `confirmar_realizado`; sin eso el motor lo rechaza (`exigirConfirmacionSiRealizado`). El realizado sigue sin sumar en «Faltan» y el seguro de Staff no lo ofrece. Desde el 04-12-2026 (doc 10 §20) **la banda del evento dice el cliente y las personas** («#771 · Cliente · 120 pers.», con niños «443 pers. (120 niños)»; la fecha va al globo del nombre; `rotuloDeLaBanda.ts`), **la grilla se desplaza por dentro con la fila de los días pegada arriba** (`altoMaximo` de `GrillaDeDias`) y **toda casilla con gente lleva el globo** con nombre, horario y monto, el total del día y «Faltan N» (`GloboDeLaCasilla.tsx`, con el `Tooltip` `flotante` de la casa) | administrador |
| Planificación → pinchar una celda | `CasillaAbierta` (función interna de `SemanaTab.tsx`) | `frontend/src/pages/personas/SemanaTab.tsx` | Modal de un día + cargo + evento. Se pone gente con `AgregadorDeItems` (solo disponibles), se escribe el monto del día (`NumberInput`), se confirma, se ajusta el horario (`HorarioDelDia`, siempre editable desde el 28-11-2026, sin lápiz), se abre el mini calendario de la persona y se saca con el basurero. Ahí viven la pregunta del día extra, el freno del monto desde el 30-11-2026 **«Quitar un puesto»** (la caja ámbar «Falta N por conseguir» borra una silla vacía de ese día, igual que el «−» de Gestión) y, desde el 09-11-2026, el **seguro de Staff** (`PreguntaDelEvento.tsx`: en Personal Staff, un día con evento pregunta si la persona va para un evento) | administrador |
| Planificación → pinchar una fecha | `ResumenDelDia` | `frontend/src/pages/personas/ResumenDelDia.tsx` | Hoja de ruta del día. Muestra los eventos con sus servicios y hora (editable; es la misma hora de la Ficha de Cocina), la gente del día **agrupada por cargo** (desde el 10-12-2026, doc 10 §25: en el orden del 14-12-2026, doc 10 §28: cocina, desconches, garzón, aseo, el resto, administrador, recepción y mantención; el evento como píldora «#703» en cada fila; `TablaPorCargo.tsx`, `planPorCargo.ts`; antes eran tres tablas: eventos, planta y staff), la columna **Pago**, el subtotal de cada cargo, el costo por evento y, abajo, el **Total del día** (09-11-2026; `pagoDelDia` y `costoDeLaGente` de `eventosDeLaSabana.ts`). También los huérfanos de eventos anulados. Los recados del día salieron de la pantalla el 09-11-2026. Desde el 23-11-2026 el día abierto queda con un aro azul en la cabecera (`diaElegido` de `GrillaDeDias`) y el resumen trae «Imprimir», que abre una hoja limpia con lo mismo que se ve pero **sin dinero** (sin «Pago», subtotales ni «Total del día»: lo marcado `data-dinero`; Felipe: «me preocupa que alguien más lo vea»; y desde el 25-11-2026 sin las tarjetas de los eventos con sus servicios, con todo lo demás: la fecha, la línea de personas y horas, Personal de eventos, de planta, staff y los huérfanos), y abre solo el diálogo de imprimir o guardar en PDF, como la cotización, con el nombre «Personal - miércoles 25 de noviembre» (`utils/imprimirHoja.ts`). Desde el 14-12-2026 la hoja lleva el formato de la Ficha de Cocina, con el logo y los colores de la empresa (doc 10 §28; `utils/estiloDeLaHoja.ts`, `EncabezadoDeLaHoja.tsx`) | administrador |
| Planificación → «N por confirmar · N no puede» | `ConfirmacionesDePlanificacion` | `frontend/src/pages/personas/ConfirmacionesDePlanificacion.tsx` | Desde el 12-12-2026 (doc 10 §27): el resumen junto a «Faltan N por conseguir»; al tocarlo, la lista de los freelance de los días a la vista a quienes les falta confirmar o no pueden (§27.2), con contadores que filtran (`confirmaciones.ts`), un buscador por nombre o cargo (15-12-2026) y, por persona, copiar el link o abrir WhatsApp (`BotonesDelLink.tsx`). Quien avisó que no puede deja su casilla en rojo en la sábana. Datos: `useConfirmaciones.ts` | administrador |
| Ficha de la persona → «Link de confirmación» | `LinkDeConfirmacion` | `frontend/src/pages/personas/LinkDeConfirmacion.tsx` | El mismo link, con sus turnos de los próximos 60 días (doc 10 §27): la franja trae el estado y «Enviar», y «Copiar link» va en el encabezado, entre WhatsApp y el basurero (13-12-2026). Desde el 15-12-2026 (§27.2) «Copiar link» sale siempre para los freelance, con o sin turnos, y la franja solo si falta confirmar o no puede | administrador |
| `/t/:codigo` (pública) | `MisTurnosPage` | `frontend/src/pages/portal/MisTurnosPage.tsx` | La página de teléfono de cada freelance, en dos pestañas: «Mis turnos» (`CalendarioDeTurnos` y la lista donde responde «Confirmo» o «No puedo ir»; desde el 02-01-2027 lo confirmado no se cambia desde ahí, doc 10 §27.3) y «Mis pagos» (`MisPagos`, con clave; doc 10 §27.1) | sin sesión, con su código |
| `/personas` → Staff | rama "directorio" de `PersonasPage` | `frontend/src/pages/personas/PersonasPage.tsx` | Directorio agrupado en "Personal de planta" y "Freelance", con cargo, teléfono y promedio de estrellas. La búsqueda usa `matchesSearch` por nombre, RUT, teléfono, cargo y banco, y hay un aviso ámbar "faltan datos" para transferir. Pinchar una fila lleva a `/personas/:id`; "Nueva persona" abre `PersonaForm` dentro de `Modal` | administrador |
| Staff → Cargos | `CargosModal` | `frontend/src/pages/personas/CargosModal.tsx` | Crear, renombrar, apagar y volver a prender cargos. Pide también los apagados con `getRoles(true)` | administrador |
| `/personas/:id` | `PersonaFichaPage` | `frontend/src/pages/personas/PersonaFichaPage.tsx` | Ficha propia desde el 15-08. La cabecera trae tipo, RUT, teléfono, `ChipDeEstado` para la situación (desde el 18-11-2026 manda solo `{status}`; «Bloqueada» abre primero la casilla del motivo y viajan juntos, porque el motor no bloquea sin motivo; antes mandaba la ficha entera y el motor la rechazaba), WhatsApp, eliminar con `ConfirmInline`, motivo de bloqueo y 4 cajas (cargo, cómo trabaja, evaluación, días este mes). Junto al tipo, en ámbar, el cambio que viene («Pasa a planta el 01-11», `tipoVigente.ts`). Pestañas: **Datos** (`PersonaForm` y, debajo, `HistorialDeTipo`), **Su calendario** (`CalendarioDePersona` + `MiniCalendario`), **Pagos** (`PagosDePersona`, mapa 08) y **Evaluaciones** (`EvaluacionesDePersona`) | administrador |
| `/personas/:id` → Datos | `PersonaForm` | `frontend/src/pages/personas/PersonaForm.tsx` | Nombre, `RutInput`, teléfono, tipo de cuenta, banco (lista de `utils/bancos`), número de cuenta, cargo habitual, tipo, días que trabaja con horario por día (`HoraInput`, `SelectorColacion`) y notas. Una ficha que ya existe abre bajo llave (lápiz). Desde el 17-11-2026, en una ficha que ya existe, elegir otro tipo abre la ventana «Desde» y guardar la ficha ya no manda el tipo; los días de la semana se ven también si pasa a planta más adelante | administrador |
| `/personas/:id` → Datos → cambiar el tipo | `VentanaDesde` | `frontend/src/pages/personas/VentanaDesde.tsx` | La ventana «Desde» (doc 10 §12): fecha desde la que rige, hoy por defecto; muestra qué pasa con sus días (la cuenta la hace el motor, `getPreviaDelTipo`), en ámbar cuántos quedan sin tocar por estar liquidados o en nómina, y «Los días de eventos no cambian». Confirmar llama `cambiarTipo`. Desde el 19-11-2026, con `origen` es «Desde cuándo es planta» (doc 10 §12.1): la fecha parte vacía y es obligatoria, pasada o de hoy (`max` = hoy; una futura no se pide al motor), es solo un registro: «Solo se anota en su historial: ningún día cambia», y `textosDelOrigen` dice sin alarma cuántos días desde la fecha figuran con el otro tipo y cuántos hay antes (que quedan como están), sin el ámbar de nómina; confirmar llama `anotarOrigen` | administrador |
| `/personas/:id` → Datos (debajo) | `HistorialDeTipo` | `frontend/src/pages/personas/HistorialDeTipo.tsx` | «Historial de tipo»: cada cambio con su tipo, desde qué día, el tipo de antes, quién lo registró y cuándo; lo más nuevo arriba y lo que no rige todavía con «Pendiente». Desde el 19-11-2026 nunca se ve vacío: al final va la **línea de origen** (`lineaDeOrigen` de `tipoVigente.ts`, derivada, no se escribe): sin historial, su tipo de hoy «desde que empezó en el sistema · Sin cambios registrados», con «Anotar desde cuándo» a la derecha (abre `VentanaDesde` con `origen`); con historial, el `anterior` del primer cambio, «Hasta el cambio del …». Nunca dice «registró» | administrador |
| `/personas/:id` → Evaluaciones | `EvaluacionesDePersona` | `frontend/src/pages/personas/EvaluacionesDePersona.tsx` | Promedio simple, gráfico de tendencia, registro completo, y evaluar en cualquier momento con evento opcional | administrador |
| `/personas` → Liquidación · Nómina · Histórico de pagos | `FichasTab`, `NominaTab`, `HistoricoTab` | `frontend/src/pages/personas/` | Ver mapa 08 | administrador |

Pantallas de otros módulos que escriben o leen estas mismas filas:

| Dónde | Componente | Archivo | Qué hace con estas filas | Mapa |
|---|---|---|---|---|
| Post-Venta → Gestión → bloque Personal | `GrillaPersonal` | `frontend/src/pages/postventa/GrillaPersonal.tsx` | Crea, mueve de día, valoriza y quita **sillas vacías** (`addStaff`, `updateStaff`, `removeStaff`); enlace "Poner nombres →" a `/personas` | 04 |
| Post-Venta → Gestión (recursos) | `EventResourcesSection` | `frontend/src/pages/postventa/EventResourcesSection.tsx` | Suma el `amount` de las sillas al costo del evento (`getStaff`) | 04 / 06 |
| Post-Venta → Servicios | `ServiciosTab` | `frontend/src/pages/postventa/ServiciosTab.tsx` | La misma suma de sillas, para el margen | 04 |
| Dashboard | `DashboardPage` | `frontend/src/pages/dashboard/DashboardPage.tsx` | Costo de personal por evento (`getCostoPersonal`) | 13 |
| Personal → Liquidación | `FichasTab` (`EvaluacionesModal`, `TablaDeJornadas`) | `frontend/src/pages/personas/FichasTab.tsx` | Trae la planta al evento, edita horario, monto y "sin propina", y evalúa al cerrar | 08 |

## 3. Endpoints del motor

Todo vive en `PeopleController` (`@Controller('people')`, archivo `api-rest/src/people/people.controller.ts`). **No tiene ningún `@Roles` ni `@Public`.** Según `RolesGuard` (`api-rest/src/auth/roles.guard.ts`), una "Ruta sin @Roles → basta la sesión": cualquier usuario conectado de la empresa puede llamar estas rutas. El candado "solo administrador" existe solo en la app.

Todas usan `user.company_id`. Cada service de la tabla es `PeopleService.<método>`, y toda lectura o escritura pasa por `PeopleRepository`.

| Método y ruta | Controller y método | Service | Quién lo llama desde la app | Roles o @Public |
|---|---|---|---|---|
| GET `/people/roles?todos=true` | `findRoles` | `findRoles` (solo `type='personal'`; sin `todos`, solo los activos) | `getRoles` / `rolesQueryOptions`: `PersonasPage`, `PersonaFichaPage`, `CargosModal` | sesión |
| POST `/people/roles` | `createRole` | `createRole` (`limpiarNombre`; 23505 → "Ya existe el cargo") | `createRole`: `CargosModal` | sesión |
| PATCH `/people/roles/:id` | `updateRole` | `updateRole` (el repositorio filtra `type='personal'`) | `updateRole`: `CargosModal` (renombrar, prender) | sesión |
| DELETE `/people/roles/:id` | `deactivateRole` | `deactivateRole` (no borra: deja `is_active=false`) | `deactivateRole`: `CargosModal` | sesión |
| GET `/people/staff?evento=` | `findStaff` | `findStaff` | `getStaff`: `GrillaPersonal`, `EventResourcesSection`, `ServiciosTab`, `FichasTab` | sesión |
| GET `/people/staff?desde=&hasta=` | `findStaff` (mismo método, modo rango) | `findStaffRange` (todos los eventos y el staff del rango) | `getStaffSemana` ← `SemanaTab`, `PersonaFichaPage` (la caja de días del mes y, en `CalendarioDePersona`, el mes y un año hacia adelante para saltar al próximo día), `FichasTab` (la ventana de días de staff de Liquidación, mapa 08) | sesión |
| GET `/people/staff/cerrados?desde=&hasta=` | `cerrados` | `CandadoDeNominaRepository.cerradosEnRango` (03-12-2026, doc 10 §19): los eventos y días de staff con filas en esas fechas que están liquidados o pagados, con `motivo` (`liquidado` o `pagado`). 400 sin las dos fechas | `getCerrados` ← `SemanaTab` (achurado) | `@Permiso('personal')` |
| POST `/people/staff` | `addStaff` | `addStaff`: crea una silla vacía, sienta en una silla, revive una fila dormida o hace un alta nueva | `addStaff` ← `SemanaTab` (`poner`), `PersonaFichaPage` (pestaña Su calendario, `CalendarioDePersona.marcar`), `GrillaPersonal` (Post-Venta → Gestión) | sesión |
| POST `/people/staff/proyectar-planta` | `proyectarPlanta` | `TipoDePersonaService.ponerAlDia` (17-11-2026: el `default_kind` guardado de quien llegó a la fecha de su cambio; si falla, sigue) y después `proyectarTodaLaPlanta` → `proyectarPlanta` por persona | `proyectarPlanta`: `SemanaTab`, una vez por sesión | sesión |
| PATCH `/people/staff/:id` | `updateStaff` | `updateStaff` (sin monto no se confirma; pasar a planta borra el monto); después, `TurnosService.trasElCambio` (12-12-2026, doc 10 §27): si la persona había confirmado desde su link y cambió el día, el horario o el monto, vuelve a `por_confirmar` | `updateStaff` ← `SemanaTab` (`cambiar`), `PersonaFichaPage` (pestaña Su calendario, `CalendarioDePersona.cambiarHorario`), `GrillaPersonal` (Post-Venta → Gestión), `FichasTab` (Liquidación) | sesión |
| DELETE `/people/staff/:id?liberar=1` | `removeStaff` | `removeStaff` (libera la silla, duerme el día de patrón o borra; deshace el reparto de propina) | `removeStaff` ← `SemanaTab` (`sacar`, con `liberar` si es evento), `PersonaFichaPage` (pestaña Su calendario, `CalendarioDePersona.desmarcar`), `GrillaPersonal` (Post-Venta → Gestión). Liquidación (`FichasTab`) **no** lo llama | sesión |
| GET `/turnos?desde=&hasta=&persona=` | `TurnosController.lista` (`people/turnos/`, doc 10 §27) | `TurnosService.lista`: cada freelance con turnos en esos días, en qué quedó cada uno, su link y el WhatsApp escrito | `getConfirmaciones`: `useConfirmaciones` (ficha y planificación) | `@Permiso('personal')` |
| POST `/turnos/enlaces` | `preparar` | `TurnosService.preparar`: crea o alarga el link de quienes no lo tienen; no envía nada | `prepararEnlaces`: `useConfirmaciones` (ficha y planificación) | `@Permiso('personal')` |
| POST `/turnos/enlaces/:persona` | `linkDe` | `TurnosService.linkDe` (doc 10 §27.2): el link de una persona, con o sin turnos por venir; conserva el código vigente; no envía nada | `linkDePersona`: `CopiarLinkDeLaFicha` (ficha) | `@Permiso('personal')` |
| POST `/turnos/enlaces/:persona/enviado` | `enviado` | `marcarEnviado`: se abrió WhatsApp o se copió el link | `marcarEnviado`: `BotonesDelLink` | `@Permiso('personal')` |
| POST `/turnos-publicos/ver` | `TurnosPublicosController.ver` (30 por minuto) | `ver`: los turnos de la persona del código, de hoy en adelante, y los días que ya trabajó (sin montos); anota la primera vez que lo abre. El código va en el cuerpo para no quedar en el registro | `verMisTurnos`: `MisTurnosPage` | `@Public` |
| POST `/turnos-publicos/responder` | `responder` (20 por minuto) | `responder`: solo sí o no por turno; confirma por `PeopleService.updateStaff`. Lo ya confirmado no se deshace (409, doc 10 §27.3); lo reabre el equipo o un cambio de día, horario o monto | `responderTurnos`: `MisTurnosPage` | `@Public` |
| POST `/turnos-publicos/pagos` | `pagos` (10 por minuto, y 5 intentos por link) | `TurnosService.misPagos` → `MisPagosService.verConClave`: saldo, pendiente de pago (todo lo trabajado, liquidado o no) y pagado, solo con los 4 últimos números del RUT (doc 10 §27.1). Reusa `conFoto` de la nómina (mapa 08): si cambia, cambia lo que ve el trabajador | `verMisPagos`: `MisPagos` | `@Public` |
| GET `/people/costo-personal` | `costoPersonal` | `costoPersonal` → `costoPersonalPorEvento` del repositorio | `getCostoPersonal`: `DashboardPage` | sesión |
| POST `/people/sheets/:quotationId/traer-planta` | `traerPlanta` | `traerPlantaAlEvento` | `traerPlantaAlEvento`: `FichasTab` al abrir una ficha no cerrada | sesión |
| GET `/people/reviews?persona=` | `findReviews` | `findReviews` | `getReviews`: `PersonasPage`, `PersonaFichaPage`, `EvaluacionesDePersona` | sesión |
| POST `/people/reviews` | `createReview` | `createReview` (estrellas o nota; persona y evento de la empresa) | `createReview`: `EvaluacionesDePersona`, `FichasTab` (`EvaluacionesModal`) | sesión |
| (canal Realtime) `plan-del-dia:<empresa>:<día>` | — (no pasa por el motor) | Canal privado de Supabase Realtime, solo avisos: presence (quién mira, en qué casilla) y broadcast (tecleo, guardado). Migración 236: políticas en `realtime.messages`, misma empresa (`empresa_de_la_sesion()`); ninguna tabla en la publicación | `usePlanEnVivo` (`planEnVivo.ts`): `ResumenDelDia` → `TareasDelPlan` (doc 10 §23) | sesión |
| GET `/people/plan-del-dia/:fecha/tareas` | `tareasDelDia` (`@Permiso('personal')`) | `TareasDelDiaService.delDia` → `TareasDelDiaRepository` (`tareas_de_la_persona`, `tareas_generales_del_dia`, migración 231) | `getTareasDelDia`: `TareasDelPlan` (`ResumenDelDia`, doc 10 §21) | sesión |
| PUT `/people/plan-del-dia/:fecha/tareas/:personId` | `guardarTareasDeLaPersona` (`@Permiso('personal')`) | `guardarDeLaPersona`: Tarea AM y PM juntas; las dos vacías borran la fila; persona de la empresa; sin candado de lo liquidado (no tocan plata) | `guardarTareasDeLaPersona`: `CeldasDeTareas`, al salir de la casilla | sesión |
| PUT `/people/plan-del-dia/:fecha/generales` | `guardarTareasGenerales` (`@Permiso('personal')`) | `guardarGenerales`: una por empresa y día; vacío la borra | `guardarTareasGenerales`: `TareasGeneralesDelDia`, al salir del recuadro | sesión |
| GET `/people/day-notes?desde=&hasta=` | `findDayNotes` (el controller valida el formato `AAAA-MM-DD`) | `findDayNotes` | nadie desde el 09-11-2026 (salió «Qué hay que hacer»; las notas siguen en `day_notes`) | sesión |
| POST `/people/day-notes` | `createDayNote` | `createDayNote` (texto no vacío) | nadie desde el 09-11-2026 | sesión |
| PATCH `/people/day-notes/:id` | `updateDayNote` | `updateDayNote` | nadie desde el 09-11-2026 | sesión |
| DELETE `/people/day-notes/:id` | `removeDayNote` | `removeDayNote` | nadie desde el 09-11-2026 | sesión |
| GET `/people` | `findAll` | `findAll` (ficha completa, con banco y cuenta, más el cargo) | `getPeople` / `peopleQueryOptions`: `PersonasPage`, `SemanaTab` | sesión |
| GET `/people/:id` | `findOne` | `findOne` | `getPerson`: `PersonaFichaPage` | sesión |
| POST `/people` | `create` | `create` → `proyectarSiCorresponde` | `createPerson`: `PersonasPage` | sesión |
| PATCH `/people/:id` | `update` | `update` → `proyectarSiCorresponde`. Desde el 17-11-2026 el controller saca `default_kind` del cuerpo: si trae otro tipo, lo registra con `TipoDePersonaService.cambiarSiEsOtro` desde hoy (queda en el historial) | `updatePerson`: `PersonaFichaPage` (guardar, cambiar estado, motivo de bloqueo) | sesión |
| GET `/people/:id/tipo/previa?kind=&desde=` | `previaDelTipo` | `TipoDePersonaService.previa` (la cuenta de `planDelCambioDeTipo`, sin escribir) | `getPreviaDelTipo`: `VentanaDesde` | `@Permiso('personal')` |
| POST `/people/:id/tipo` | `cambiarTipo` | `TipoDePersonaService.cambiar`: cambia sus días de staff, registra en `historial_de_tipo`, guarda el tipo de hoy y proyecta | `cambiarTipo`: `VentanaDesde` | `@Permiso('personal')` |
| GET `/people/:id/tipo/origen/previa?desde=` | `previaDelOrigen` | `TipoDePersonaService.previaDelOrigen` (19-11-2026, doc 10 §12.1): solo informa, sin escribir: `distintos` (sus días de staff desde la fecha que figuran con el otro tipo, contados con `planDelCambioDeTipo` sin aplicarlo, lo liquidado incluido) y `antes` (`TipoDePersonaRepository.cuantosDiasDeStaffAntes`). 400 si ya tiene historial o la fecha es futura | `getPreviaDelOrigen`: `VentanaDesde` (`origen`) | `@Permiso('personal')` |
| POST `/people/:id/tipo/origen` | `anotarOrigen` | `TipoDePersonaService.anotarOrigen`: SOLO registra la fila en `historial_de_tipo` (`kind` = su tipo de hoy, `anterior` = el otro, `desde`, quién). No toca ningún día, ni `default_kind`, ni proyecta | `anotarOrigen`: `VentanaDesde` (`origen`) | `@Permiso('personal')` |
| DELETE `/people/:id` | `remove` | `remove` (rechaza si la persona tiene jornadas) | `deletePerson`: `PersonaFichaPage` | sesión |

Del mismo controller, pero documentados en el **mapa 08**:
- `GET /people/sheets`, `POST /people/sheets` y `POST /people/sheets/cerrar`.
- Las rutas `/people/pools*` y `POST /people/staff/del-evento-al-dia`.
- Las rutas `/people/payrolls*`.
- `GET /people/historico/graficos`, `GET /people/dias/mas-viejo`, `GET /people/pagado-por-mes` y `GET /people/:id/historial`.

El orden de declaración importa: `roles`, `staff`, `day-notes`, `:id/historial` y `:id/tipo/previa` se declaran antes de `@Get(':id')`. Así Nest no lee "roles" o "staff" como si fueran el id de una persona (lo dicen los comentarios del controller).

## 4. Tablas de la base de datos

| Tabla | Qué guarda | Lee o escribe | Migración que la crea o modifica |
|---|---|---|---|
| `people` | La persona. Datos: `name`; `rut` limpio y único por empresa (índice parcial `people_company_rut_uniq`); `phone`, `email`. Banco: `bank_code` (código CMF de 3 dígitos), `account_type`, `account_number` (texto de 5 a 20 dígitos). Trabajo: `default_role_id` → `management_resources`, `default_kind` (planta/freelance), horario habitual (`default_starts_at`, `default_ends_at`, `default_break_minutes`), `days_off` (0=domingo…6=sábado), `turno_rotativo` (jsonb `{trabaja, descansa, desde, hasta}`, doc 10 §24: dentro de su ventana manda el ciclo; fuera, los días fijos; la regla es `esDiaLibre`, con su gemela en la pantalla), `weekly_schedule` (jsonb por día). Situación: `status` + `blocked_reason` (un check exige motivo al bloquear) y `notes` | Lee y escribe | `68_personas.sql` (crea, con GRANT y RLS), `69_cargos_fusionados_con_recursos.sql` (FK del cargo), `75_horario_habitual_de_la_persona.sql`, `76_dias_libres_del_personal.sql`, `80_horario_por_dia_de_la_semana.sql`, `237_turno_rotativo.sql` |
| `management_resources` (solo `type='personal'`) | Los **cargos**: nombre e `is_active`. Es la misma tabla de arriendos y servicios externos; Personal no lee ni escribe sus precios | Lee y escribe (solo las filas `personal`) | `69_cargos_fusionados_con_recursos.sql` (índice único por `company_id`, `type` y nombre). La tabla es del mapa 06 |
| `job_roles` | Nada: nació en la 68 y la 69 la borró al fusionar los cargos con los recursos | — | `68_personas.sql`, `69_cargos_fusionados_con_recursos.sql` |
| `event_staff` | **La tabla central**: una fila por persona por día. Valores NULL con significado: `quotation_id` NULL = día de staff (el "restaurante", evento permanente); `person_id` NULL = silla vacía; `day` NULL = silla "por ubicar" (solo en eventos). Además: `role_id`, `kind`, horario, `break_minutes`, `status`, `amount`, `notes`, `no_tip`, `tip_amount`, `tip_pool_id`, `payroll_id`, `tip_payroll_id`, `solo_propina`, `ajuste` ('trabaja'/'descansa') y `puesto_en`. Llaves: `person_id` con `ON DELETE RESTRICT`, `quotation_id` con `ON DELETE CASCADE`. Únicos: (`quotation_id`, `person_id`, `day`) y, en staff, (`company_id`, `person_id`, `day`) | Lee y escribe | `71_asignacion_de_personas_por_dia.sql` (crea), `74_restaurante_como_evento_permanente.sql`, `77_ciclo_propinas_nomina.sql`, `82_sin_propina_por_persona.sql`, `84_las_sillas.sql`, `85_sillas_sin_dia_al_primer_dia.sql`, `88_jornada_solo_propina.sql`, `89_cambio_de_dia_de_planta.sql`, `90_puesto_en.sql` |
| `historial_de_tipo` | Cada cambio de tipo (doc 10 §12): `kind`, `anterior`, `desde` (pasado o futuro), `registrado_por`, `registrado_por_nombre`, `registrado_en`. El tipo de un día se deriva de acá (`utils/tipo-vigente.ts`); `PeopleRepository.findAll`/`findOne` la leen y dejan `default_kind` en el tipo de hoy, con `historial_tipo` colgado. Solo `SELECT` e `INSERT` | Lee e inserta | `210_historial_de_tipo.sql` |
| `person_reviews` | Evaluaciones: persona, evento opcional, `stars` de 1 a 5 (opcional) y `note`. No tiene índice único por persona y evento | Lee y escribe | `77_ciclo_propinas_nomina.sql` (crea), `79_cascada_de_las_tablas_nuevas.sql` (cascada con la cotización) |
| `enlaces_de_turnos` | El link personal para confirmar turnos: uno por persona, con su código, hasta qué día sirve, y cuándo se envió y se abrió (doc 10 §27). `clave_fallos` y `clave_bloqueada_hasta` cuentan los intentos de «Mis pagos» por la función `gastar_intento_de_clave` (§27.1). Solo el motor | Lee y escribe | `246_confirmar_turnos.sql`, `247_clave_de_mis_pagos.sql` |
| `respuestas_de_turnos` | Lo que respondió por cada jornada, con la foto y la firma de lo que vio. Se borra si la jornada cambia | Lee y escribe | `246_confirmar_turnos.sql` |
| `day_notes` | Recados de un día: `day`, `quotation_id` opcional (NULL = recado del día completo), `text` y `done` | Lee y escribe | `78_notas_del_dia.sql`, `79_cascada_de_las_tablas_nuevas.sql` |
| `tip_pools` | Pozos de propina (mapa 08). Este lado solo lo toca de rebote: `removeStaff` limpia el reparto y deja `distributed_at` en NULL | Escribe de rebote | `77_ciclo_propinas_nomina.sql` |
| `quotations` | Solo lectura: que la cotización sea de la empresa (`esCotizacionDeLaEmpresa`) y qué días dura (`diasDeEvento`, para traer la planta) | Lee | Mapa 18 |
| `event_resources` | Ya **no** guarda personal: la 84 convirtió sus cupos de tipo `personal` en sillas y los borró. Queda solo con arriendos | — (antes sí) | `70_recursos_con_dia.sql`, `81_recursos_sin_dia_de_eventos_de_un_dia.sql`, `84_las_sillas.sql` |

Todas las migraciones se aplican a mano en Supabase (mapa 18). No verifiqué cuáles están aplicadas en cada base.

## 5. Flujos principales

### 5.1 Cargar, editar, bloquear o borrar a una persona

1. **Pantalla**: Staff → "Nueva persona" (`PersonasPage` abre `PersonaForm` en `Modal`), o `/personas/:id` → Datos.
2. **App**: `createPerson` o `updatePerson` en `frontend/src/services/people.service.ts`. Al guardar se invalida la clave `["people"]`.
3. **Endpoint**: `POST /people` o `PATCH /people/:id`, validado por `CreatePersonDto`:
   - el RUT pasa por `RutChileno`;
   - la cuenta, de 5 a 20 dígitos, y el banco, de 3;
   - `blocked_reason` es obligatorio si `status='bloqueada'`.
4. **Motor**: `PeopleService.create` o `update` → `prepararDatos` → `limpiarNombre`.
   - `prepararDatos` deja el RUT en forma limpia con `normalizarRut`.
   - Si la cuenta es `cuenta_rut`, el número pasa a ser el RUT sin dígito y `bank_code` queda en '012'.
   - Al crear, si no vienen, pone `default_kind='freelance'` y `status='activa'`.
   - Al desbloquear, borra `blocked_reason`.
5. **Repository**: `PeopleRepository.create` o `update` sobre `people`. Si el RUT choca (23505), `errorDeRutRepetido` responde "Ese RUT ya está cargado en <nombre>".
6. **Efecto automático**: `proyectarSiCorresponde` → `proyectarPlanta` (flujo 5.2). Si falla, solo queda en el log: la ficha ya se guardó.
7. **Situación**: el `ChipDeEstado` de la cabecera manda la ficha completa con el nuevo `status`. El motivo de bloqueo se guarda al salir del campo.
8. **Borrar**: `ConfirmInline` → `DELETE /people/:id` → `remove` cuenta las jornadas con `cuantasJornadas`. Si hay alguna, responde 400: "No se puede borrar: ya trabajó N días… Márcala no disponible".

### 5.2 La planta se carga sola, un año hacia adelante

1. **Disparo**: se proyecta en dos momentos.
   - Al abrir Planificación: `useEffect` de `SemanaTab` con la llave `planta-proyectada` en `sessionStorage`, así que corre una vez por sesión.
   - Al crear o editar una persona (5.1). Quien deja de ser planta o se desactiva se limpia al guardar su ficha, no al abrir la sábana.
2. **Endpoint**: `POST /people/staff/proyectar-planta` → `proyectarTodaLaPlanta`. Toma a la gente `activa` que es o será de planta (`esPlantaDesde`: de planta hoy o con un cambio a planta por venir) y proyecta a todos en paralelo.
3. **Motor**: `proyectarPlanta` corre por cada persona, desde hoy (hora de Santiago) hasta 365 días más, sobre sus filas de `findDePersonaDesde`:
   - Se salta cualquier día que tenga `ajuste` (cambio de día hecho a mano).
   - Un día **debe venir** si la persona está activa, es planta **ese día** (desde el 17-11-2026 el tipo de cada día sale del historial: `leTocaPlanta` de `utils/tipo-vigente.ts`), no es su día libre (`esDiaLibre`: `days_off` o el turno rotativo, doc 10 §24) y ese día no la mandaron a un evento (`laMandaronAUnEvento`).
   - Si debe venir y no hay fila, crea una jornada `planta`, `confirmado`, con `amount` NULL, el cargo de la ficha y el horario de `horarioDelDia`.
   - Si hay fila pero el horario o el cargo no calzan con la ficha, la corrige. Solo lo hace si `laPuedeQuitarLaProyeccion` lo permite (sin plata ni nómina).
   - Si no debe venir, quita la fila, con la misma condición.
4. **Repository**: `addStaffEnLote` y `removeStaffEnLote` hacen un solo viaje cada uno; las correcciones van de a una con `updateStaff`.
5. **Tabla**: `event_staff`, filas con `quotation_id` NULL.
6. **App**: si `creadas > 0`, vuelve a pedir la semana.

### 5.3 Gestión pone las sillas; Planificación les pone nombre (evento)

1. **Gestión (mapa 04)**: `GrillaPersonal` llama `addStaff` sin `person_id`.
   - `PeopleService.addStaff` exige `quotation_id` y `role_id`, y crea una silla vacía: `freelance`, `por_confirmar`, `amount` = valor estimado.
   - Si llega sin valor, nace con el de su cargo en el evento (`valorDeLaSillaNueva` → `valorDelCargo`: el de una silla vacía con monto, si no el de una persona freelance del cargo; el mismo orden que el «Valor c/u» de la grilla). Y toda fila freelance de un evento que recibe monto (`addStaff` y `updateStaff` con `amount`) se lo da a las sillas vacías SIN monto de su cargo (`valorizarVacias` → `valorizarVaciasSinMonto`). Felipe, 04-11-2026, con la 522.
   - Sin evento responde "El staff no lleva sillas vacías…"; sin cargo, "Una silla vacía necesita su cargo".
2. **Sábana**: `SemanaTab` arma una fila por evento y cargo con las filas de `event_staff` del rango, más los cargos sumados con el «+ cargo» del evento, y una fila «Elige el cargo» para cada evento del rango que no tenga ninguna (09-11-2026: antes un evento sin sillas no aparecía).
   - Deja fuera la planta traída por la ficha y las filas dormidas o solo-propina (`esPlanificacion`).
   - `necesita` cuenta todas las sillas del día, con y sin nombre.
   - Las sillas sin día suman al aviso "+N sin día" y se reparten en Gestión.
3. **Casilla**: `CasillaAbierta` ofrece en `AgregadorDeItems` solo a gente `activa` que no esté ya en la casilla ni ocupada ese día. En un evento tampoco ofrece a la planta que, según su patrón, tiene turno ese día (`conTurnoDeRestaurante`), salvo que ese día se lo hayan quitado (fila dormida, `tieneElDiaQuitado`, doc 10 §26): ahí se ofrece y entra como freelance. **La hoja impresa del día** (28/29-11-2026, doc 10 §16): agrupada por cargo con el evento «#703» en cada fila (doc 10 §25; el cargo abreviado de cada fila salió el 10-12-2026), un nombre y un apellido, horario, colación, Tareas AM y PM en blanco para escribir a mano y una casilla «Llegó» (`ResumenDelDia`, columnas `data-solo-hoja`; `hojaDelDia.ts`). **La casilla no baila** (28-11-2026): al poner a alguien ya no hay aviso arriba ni gris en todo el modal; la fila nueva nace de su tamaño final con «guardando…» y sus controles apagados (`fieldset disabled` mientras su id es negativo). **Varios días de una vez** (28-11-2026, solo en las filas de un evento): se aprieta una casilla y se arrastra por la fila; al soltar se abre UNA casilla con esos días (`casilla.dias`). La lista ofrece solo a quien está libre en todos; ponerla, cambiarle monto, estado u horario, o sacarla, va a sus jornadas de todos esos días (`cambiarEnLosDias`, `sacarDeLosDias`); quien no está en todos lleva «en N de M días». Un clic sin arrastrar es el de siempre. El buscador mira el nombre **y el cargo** (28-11-2026: escribir «aseo» o «garzón» trae a todos los de ese cargo, de planta y staff); el cargo va en `buscar` de la opción porque el agregador no busca en el apunte gris.
4. **App**: la mutación `poner` revisa y pinta antes de llamar al motor.
   - Revisa el cruce: nadie puede estar en staff y en un evento el mismo día.
   - Si la persona es de planta y va a un evento, avisa con un `toast` que ese día se paga aparte.
   - Pinta una fila provisoria (freelance, en eventos) y llama `addStaff` con `amount: null`.
5. **Motor**: `addStaff` pide a la vez `findOne` (persona), `findDormida` (solo sin evento) y `sonDeLaEmpresa` con `Promise.all` (16-09-2026: medido en producción, cada viaje a Supabase podía trabarse 1 a 3 s y eran cuatro en fila), y después `findSillaVacia`.
   - `findSillaVacia` busca primero una silla del mismo cargo y día; si no hay, una sin día.
   - Si la encuentra, **la ocupa**: `updateStaff` sobre esa fila con la persona, `puesto_en`, `kind` (freelance si `esJornadaExtra`), el monto de la silla, `por_confirmar` y el horario.
   - Si no hay silla, inserta una fila nueva: pusiste 4 donde había 3, y ahora son 4.
6. **App**: la respuesta del servidor reemplaza a la fila provisoria en su lugar, sin volver a pedir la semana (25-08). Después:
   - el monto se escribe con `cambiar` → `PATCH amount`. Mientras la fila sigue provisoria (id negativo) la casilla entera queda gris con "Guardando…" y solo se puede cerrar (Felipe, 16-09: "que quede como en gris todo mientras carga"); además `cambiar` frena con "Esa fila se está guardando todavía" y, ante cualquier error, además de restaurar la foto de antes re-pide la semana (16-09-2026: editar durante el alta mandaba el PATCH al id provisorio, el motor respondía 404 y la foto vieja borraba la fila real);
   - se confirma con `PATCH status='confirmado'`, que el motor rechaza si no hay monto.
7. **Sacar**: basurero → `sacar` → `DELETE /people/staff/:id?liberar=1` → `removeStaff`.
   - La fila vuelve a ser silla vacía (sin persona, sin horario, sin propina) y el cupo queda.
   - Si la persona tenía fila solo-propina ese día, se borra, y el pozo del día vuelve a quedar sin repartir.
   - Desde el 19-11-2026 la ruta pasa por `PropinaDeOtrosEventosService.sacar`: después de `removeStaff`, borra sus filas solo-de-propina de ese día en los OTROS eventos (las que la ficha de liquidación trajo, doc 10 §13) si quedaron sin origen y nadie las tocó (sin monto, sin propina, sin sello, «sin propina» marcado), salvo en una ficha cerrada. Vale igual al sacar a alguien del staff.
8. **Efecto en otros módulos**: el costo del evento en Gestión, Servicios y Dashboard es la suma del `amount` de esas mismas filas.

### 5.4 El día de staff: poner, preguntar, cobrar y quitar

1. **Puertas**: hay dos, y se comportan igual.
   - La casilla de las bandas de `SemanaTab`. La banda "Personal de planta" solo ofrece gente de planta de ese cargo; para traer a alguien de fuera está "Personal Staff". La banda la decide el tipo de la jornada (21-10-2026): lo que se pone como freelance se queda en Personal Staff, y si en la pregunta del día extra se elige planta, la jornada sube a Personal de planta.
   - La pestaña "Su calendario" de `/personas/:id` (`CalendarioDePersona` → `MiniCalendario`).
2. **El seguro de Staff** (09-11-2026): en la banda Personal Staff, si ese día tiene evento (`eventosDelDia`), `CasillaAbierta` abre `PreguntaDelEvento` antes de todo: un botón por evento y «No, es staff del día». Si va a un evento, `onPonerEnEvento` lo pone en ese evento con el cargo de la fila (la mutación `poner`, con su cruce) y la casilla salta a la del evento para el monto. Vale también al marcar otro día en su mini calendario.
3. **La pregunta**: si la persona es de planta y el día no le corresponde (`esDiaExtra`: su día libre o un cargo que no es el suyo), se abre `PreguntaDiaExtra`: "¿Este día va como planta o como freelance?".
   - **Planta**: viaja `kind='planta'` con `ajuste='trabaja'`; nace confirmada y sin monto.
   - **Freelance**: viaja `kind='freelance'`; nace por confirmar y sin monto.
   - Desde la ficha, un planta en su día normal va como planta con `ajuste='trabaja'`.
   - También se pregunta, en las dos puertas, cuando vuelve a un día suyo que le habían quitado y la semana queda con un día de más (`semanaConUnDiaDeMas`, doc 10 §26).
3. **Motor**: `addStaff` sin evento busca primero una fila dormida con `findDormida` y, si existe, la revive con `cambiosParaRevivir`; si no, inserta. El `status` por defecto: la planta en su jornada normal (o con `ajuste='trabaja'`) nace `confirmado`; lo demás, `por_confirmar`.
4. **El freno del monto**: `intentarCerrar` de `CasillaAbierta` no deja cerrar mientras haya un freelance sin monto; la cajita vibra y avisa (04-09). En el motor, `updateStaff` rechaza confirmar sin monto.
5. **Horas**: `HorarioDelDia` (casilla) y el editor del `MiniCalendario` cambian `starts_at`, `ends_at` y `break_minutes`.
   - `AdvertenciaHorasSemana` avisa si la semana de planta queda sobre la jornada definida.
   - `diasConExceso` pinta el reloj rojo en los días que se pasaron.
6. **Quitar**: `removeStaff` decide en el motor.
   - Día de staff, `planta` y sin `ajuste='trabaja'` → la fila se **duerme** (`ajuste='descansa'`) para que la proyección no la recree.
   - Día agregado a mano (`trabaja`) o freelance → se borra, salvo en un día de su patrón (`esSuDiaDePatron`, doc 10 §26): ahí vuelve a quedar dormido como planta sin monto, para que la proyección no le devuelva la jornada sola.
   - Si ya tenía propina → `clearTips`, y el pozo vuelve a quedar sin repartir.
   - Si la jornada está en una nómina → 400 "Esa jornada ya está en una nómina".

### 5.5 Resumen del día y recados

1. **Pantalla**: en `SemanaTab`, pinchar la fecha de una columna abre `ResumenDelDia` debajo de la grilla.
2. **Eventos del día**: son los que caen en esa fecha o los que tienen gente puesta ese día (preparativo, desarme).
   - Por cada evento se piden `getQuotationById` (los `items`) y `getEventServiceTimes` (de `logistics.service`).
   - `serviciosDelDia` arma las categorías con la **misma clave** de la Ficha de Cocina.
   - `setEventServiceTime` guarda la hora, y queda igual en las dos pantallas.
3. **Gente** (doc 10 §25, 10-12-2026): una sola tabla agrupada por cargo (`TablaPorCargo`, `planPorCargo`), con la cobertura "n de m" de cada cargo sumada entre los eventos del día desde `coberturaDelDia` en `SemanaTab` (cuenta solo a la gente con nombre). Antes eran tres: Personal de eventos, de planta y staff. La gente puesta en un evento que ya no está aceptado ni realizado sale como huérfana, para desconvocarla.
4. **Pago** (09-11-2026): la columna Pago (`pagoDelDia`: el monto; la planta en blanco salvo un adicional; la silla vacía, «Falta por conseguir» con su estimado), el subtotal de cada cargo (`costoDeLaGente`), el costo por evento (`costoPorEvento`, 10-12-2026) y abajo el Total del día. Los huérfanos no suman.
5. **Recados**: salieron de la pantalla el 09-11-2026 (Felipe). Las notas siguen en `day_notes` y las rutas `/people/day-notes` siguen en el motor, sin llamador.

### 5.6 Evaluar a una persona

1. **Al cerrar una ficha (mapa 08)**: `EvaluacionesModal`, dentro de `FichasTab`, recorre a la gente con nombre. Por cada persona con estrellas o nota llama `createReview` con el evento, y al final `cerrarFicha`. Se puede saltar a cualquiera.
2. **Desde la ficha**: `/personas/:id` → Evaluaciones → `createReview` con evento opcional (un `SelectWithSearch` sobre `eventosQueryOptions` de `FichasTab`).
3. **Motor**: `createReview` exige estrellas o nota ("Una evaluación lleva estrellas o nota"). Comprueba la persona con `findOne` y el evento con `sonDeLaEmpresa`, y guarda en `person_reviews`.
4. **Lectura**: `getReviews` da el promedio simple, calculado solo sobre las evaluaciones con estrella. Se muestra en `PersonasPage` (lista) y `PersonaFichaPage` (cabecera). `Estrellas` muestra "sin evaluar" en vez de cero.

### 5.7 Cambiar el tipo con la ventana «Desde» (doc 10 §12, 17-11-2026)

1. **Pantalla**: `/personas/:id` → Datos → Tipo. En una ficha que ya existe, elegir el otro tipo abre `VentanaDesde` (la ficha no cambia el tipo al guardar).
2. **Vista previa**: con cada fecha, `GET /people/:id/tipo/previa` → `TipoDePersonaService.previa` → `planDelCambioDeTipo` (`utils/cambio-de-tipo.ts`) sobre sus días de staff desde esa fecha (`TipoDePersonaRepository.diasDeStaffDesde`) y los días liquidados (`PeopleRepository.diasLiquidados`). Devuelve `aPlanta`, `aFreelance`, `quitan`, `sinTocar` y `futuro`; la ventana los dice con `textosDeLaVentana`.
3. **Confirmar**: `POST /people/:id/tipo` → `TipoDePersonaService.cambiar`, en este orden:
   - cambia los días (`cambiarDias`, un viaje por grupo) y quita los que tocan (`removeStaffEnLote`);
   - registra la fila en `historial_de_tipo` con `anterior` (el tipo que regía en esa fecha) y quién;
   - guarda en `people.default_kind` el tipo de HOY (con fecha futura, sigue el de antes);
   - corre `proyectarPlanta` de esa persona, que lee el tipo de cada día.
4. **Qué les pasa a los días** (solo los de staff, `quotation_id` NULL, sin la fila solo-de-propina):
   - a planta: el día freelance pasa a `planta`, sin monto, `confirmado` y con `ajuste='trabaja'` (para que la proyección no lo borre si cae en su día libre);
   - a freelance: lo que puso el sistema y todavía no llega (después de hoy, sin ajuste, sin plata) se quita, igual que el día dormido que viene; lo trabajado hasta hoy y lo puesto a mano pasa a `freelance`, `por_confirmar` si no tiene monto;
   - lo que tiene `payroll_id`, `tip_payroll_id` o cae en un día liquidado no se toca y se cuenta en `sinTocar`;
   - el pasado no se rellena: un día sin fila no se inventa. Los días que faltan de hoy en adelante los pone la proyección.
5. **Volver a intentarlo**: los días van antes que el historial, así que si algo se corta, registrar el mismo cambio de nuevo termina el trabajo. Si el tipo ya es ese en esa fecha, responde 400 «Ya es de planta el 01-11-2026».

### 5.8 Anotar desde cuándo tiene su tipo (doc 10 §12.1, 19-11-2026)

1. **Pantalla**: `/personas/:id` → Datos → «Historial de tipo». Sin historial, la línea de origen trae «Anotar desde cuándo», que abre `VentanaDesde` con `origen` («Desde cuándo es planta»). Con historial no aparece: se corrige con un cambio normal.
2. **Vista previa**: `GET /people/:id/tipo/origen/previa` → `TipoDePersonaService.previaDelOrigen` → `armarOrigen`: la fecha existe y no es futura; la persona no tiene historial; `kind` = su tipo de hoy (`tipoALaFecha` sin historial = `default_kind`), `anterior` = el otro. Cuenta, sin aplicar nada, `distintos` (lo que un cambio normal habría tocado desde la fecha: `planear` → `planDelCambioDeTipo`) y `antes` (sus días de staff antes de la fecha). La ventana lo dice sin alarma y aclara que quedan como están («3 días desde el 01-11 figuran como freelance: quedan como están»); si no hay ninguno, calla. Sin el aviso ámbar de nómina.
3. **Confirmar**: `POST /people/:id/tipo/origen` → `anotarOrigen`: **solo** `TipoDePersonaRepository.registrar` (revisión del 19-11-2026). No llama a `cambiarDias` ni a `removeStaffEnLote`, no guarda `default_kind` y no proyecta. Por qué: un planta puede tener desde esa fecha días freelance legítimos con monto (el día extra en su día libre, `esJornadaExtra`), y no se distinguen de un resto de antes del cambio; pasarlos a planta borraría plata por pagar.
4. **Por qué es otra puerta**: el cambio normal sigue rechazando «Ya es de planta el …» cuando corresponde; la regla general (`tipoALaFecha`) no se aflojó.
5. **Efecto en la lectura**: con la fila nueva, `tipoALaFecha` de un día anterior a `desde` da el otro tipo, pero nada del motor reescribe filas pasadas al leer el historial (`conTipoVigente` solo deriva `default_kind` = tipo de hoy, que no cambia) y la proyección de planta solo mira de hoy en adelante (`findDePersonaDesde(hoy)`), así que no cambia. Lo prueba `cambio-de-tipo.spec.ts`.

## 6. Reglas de negocio acordadas

### Los tipos de cliente de cada cargo (doc 22 §9.7, 05-11-2026)
- **Con un tipo de cliente apagado, sus eventos no aparecen en la planificación**: las sillas por rango de fechas y las fichas traen solo los eventos que el cargo ve; las sillas de un día de restaurante (sin evento) quedan. Las puertas de un evento (sillas, fichas, «traer la planta») llevan `@DelEvento`. La liquidación, la propina, la nómina y el histórico no cambian: pagarle a la gente no depende del tipo de cliente.

**La persona y el cargo**

- **Planta o freelance, y el cargo, son valores por defecto de la persona; los del día se guardan en la jornada.** Camila Ganga fue Recepción el 2 de agosto y Garzón el 6. Evidencia: `docs/arquitectura/10_MODULO_DE_PERSONAS.md` §2 "La persona"; comentario de `EventStaff` en `api-rest/src/people/entities/person.entity.ts`; `71_asignacion_de_personas_por_dia.sql`.
- **Un cargo es solo un nombre.** No lleva porcentaje de propina (Felipe, 14-08) ni precio (Felipe, 17-08: *"si eso lo asignaremos día a día, caso a caso"*). Vive en `management_resources` con `type='personal'` desde la fusión (Felipe, 14-08: *"FUSIONALO ES LO MISMO TODO"*). Evidencia: `CreateJobRoleDto` y `UpdateJobRoleDto` en `dto/job-role.dto.ts`; `69_cargos_fusionados_con_recursos.sql`; `CLAUDE.md` ("Se creó una tabla de cargos que el sistema ya tenía").
- **Un cargo se apaga, no se borra**, para no dejar fichas apuntando a la nada. Además, `updateRole` solo toca filas `personal`: así nadie renombra un arriendo creyendo que es un cargo. Evidencia: `PeopleController.deactivateRole`, `PeopleService.deactivateRole`, `PeopleRepository.updateRole`.
- **El RUT se revisa de verdad.** Se revisan la forma, el dígito verificador (módulo 11) y la K mayúscula. Se rechazan los reservados que pasan la matemática: el `55555555-5` del SII y los de un dígito repetido. Se guarda limpio y no se repite en la empresa; si choca, el error dice de quién es. Al crear, es opcional. Evidencia: `RESERVADOS` y `revisarRut` en `api-rest/src/people/utils/rut.ts`; `RutChileno` en `dto/create-person.dto.ts`; índice `people_company_rut_uniq`; `errorDeRutRepetido`; doc §4 y §10.8.
- **CuentaRUT: el número es el RUT sin dígito y el banco es siempre BancoEstado (012).** Sin RUT no se puede elegir. Evidencia: `PeopleService.prepararDatos`; comentario "La CuentaRUT se llena sola" en `PersonaForm`.
- **El número de cuenta es texto, de 5 a 20 dígitos**: hay cuentas que parten en `0051`. Evidencia: `CreatePersonDto.account_number`; check `people_account_number_chk` (68).
- **El nombre se limpia de espacios**: "Valentina Salgado" y "Valentina Salgado " eran dos personas en el Excel. Evidencia: `limpiarNombre` en `people.service.ts`.
- **Bloquear exige motivo, no impide pagar, y al desbloquear el motivo se borra.** "No disponible" no es una mala nota. Evidencia: `CreatePersonDto.blocked_reason`; check `people_bloqueada_con_motivo`; `PeopleService.update`; `utils/estadoPersona.ts` ("No llamar más. Igual se le paga lo trabajado"); doc §4 "Las estrellas y los estados".
- **Quien ya trabajó no se borra: se marca no disponible** (revisión del 16-08). Evidencia: `PeopleService.remove`; FK `ON DELETE RESTRICT` de `event_staff.person_id` (71).
- **El nombre y el color de cada estado de persona viven en un solo lugar.** Evidencia: `utils/estadoPersona.ts`; regla "estado de persona escrito a mano", con techo 0, en `frontend/scripts/portero-kit-de-la-casa.sh`.

**Horario y proyección de la planta**

- **El horario baja por una escalera**: lo escrito ese día > el horario de ese día de la semana (`weekly_schedule`) > el horario único de la ficha > 09:00–19:00 con 1 hora de colación. Evidencia: `horarioDelDia` en `utils/alta-de-jornada.ts` y su gemelo `horarioHabitual` en `MiniCalendario.tsx`; migraciones 75 y 80.
- **En la ficha se marcan los días que trabaja; en la base se guardan los libres** (`days_off`). Evidencia: comentario de `PersonaForm` (corrección de Felipe, 15-08: "es más intuitivo"); doc §2.
- **La planta se proyecta a 12 meses** (Felipe, 15-08: *"no es mejor proyectarlo doce meses por una sola vez cuando defino el horario de la gente"*). Corre en lote (18-08: "se demora como 12 segundos"), en paralelo (18-08: la sábana tardaba 3,1 segundos) y una vez por sesión (18-08: "la navegabilidad está más lenta"). El pasado nunca se toca. Evidencia: `proyectarPlanta`, `proyectarTodaLaPlanta`, `addStaffEnLote`; `useEffect` de `SemanaTab`.
- **La proyección solo borra lo que ella misma puso**: jornadas de planta sin monto, sin propina y sin nómina. El 16-08, guardar la ficha de un freelance para cargarle el RUT le borró días con propina ya repartida. Evidencia: `laPuedeQuitarLaProyeccion`.
- **La planta que la ficha de liquidación trae a un evento no sale del staff.** El 18-08 la proyección borró el turno de cuatro personas. Evidencia: `laMandaronAUnEvento`.
- **El cargo de la ficha manda en los días que puso la máquina** (18-08: Camila pasó de Cocina a Administrador y sus 260 días seguían en Cocina). Evidencia: `cargoDistinto` en `proyectarPlanta`.
- **El cambio de día es sagrado**: si la fila tiene `ajuste`, la proyección no la crea, no la borra ni la corrige (24-08, migración 89). Evidencia: `proyectarPlanta` (`if (yaEsta?.ajuste) continue`); `cambio-de-dia.spec.ts`.
- **Quitar un día vale igual desde cualquier puerta.** La regla vive en el motor: duerme el día de patrón y borra el día agregado a mano o el freelance (04-09). Antes, el día quitado desde el modal resucitaba. Evidencia: `PeopleService.removeStaff`; doc §11; `alta-de-jornada.spec.ts`.
- **En staff, toda alta revive la fila dormida** en vez de chocar con "esa persona ya está puesta ese día" (04-09). Evidencia: `findDormida` + `cambiosParaRevivir` en `addStaff`.

**El tipo con su fecha (doc 10 §12, 17-11-2026)**

- **El tipo de un día se deriva del historial**, sin reloj (Felipe: *"la ventana desde desarrollemos en el laboratorio"*). El último cambio con `desde` <= ese día manda; antes del primero, su `anterior`; sin historial, `default_kind`. Evidencia: `tipoALaFecha` en `utils/tipo-vigente.ts`; `tests/cambio-de-tipo.spec.ts`.
- **Lo liquidado o en nómina no se toca al cambiar el tipo**, y la ventana dice cuántos días quedan así. Evidencia: `planDelCambioDeTipo` (`sinTocar`).
- **Los días de eventos no cambian con el tipo.** Evidencia: `planDelCambioDeTipo` (salta `quotation_id`); `diasDeStaffDesde` pide solo staff.
- **El historial nunca se ve vacío y no hay carga masiva** (Felipe, 19-11-2026: *"la gente de planta toda está (a excepción de Sofía) desde que empezamos con el sistema"*). La línea de origen se deriva; no hay script ni migración que rellene `historial_de_tipo`. Evidencia: `lineaDeOrigen` en `frontend/src/pages/personas/tipoVigente.ts`; `HistorialDeTipo`.
- **Anotar desde cuándo es solo un registro**: solo sin historial, con fecha pasada o de hoy, por su propia puerta, y no toca ningún día (revisión del 19-11-2026: el día extra freelance con monto es legítimo). El «Ya es de planta» del cambio normal sigue vivo. Evidencia: `TipoDePersonaService.armarOrigen` y `anotarOrigen`; `tests/cambio-de-tipo.spec.ts`.
- **El tipo de una ficha que ya existe solo se cambia con fecha.** Un PATCH que trae otro tipo queda en el historial desde hoy. Evidencia: `PeopleController.update` → `cambiarSiEsOtro`; `PersonaForm` (no manda `default_kind` al guardar una ficha que existe).

**La jornada del día**

- **La pregunta del día extra** (Felipe, 04-09: *"creo que las reglas están mal, quizás es más fácil preguntar"*). En staff, cuando un planta viene en un día que no le corresponde, se pregunta si va como planta o como freelance. `esJornadaExtra` quedó solo como detector de cuándo preguntar. En eventos, el refuerzo sigue naciendo freelance, con aviso. Evidencia: doc §11; `PreguntaDiaExtra.tsx`; `addStaff` (`dto.kind ?? …`).
- **La jornada normal de planta nace confirmada; el día extra, por confirmar** (Felipe, 18-08: "no es una oferta, es su turno"). El cambio de día también nace confirmado (24-08). Evidencia: el `status` por defecto en `addStaff`; `jornada-extra.spec.ts`.
- **Sin monto no se confirma** (Felipe, 15-08). Lo ataja la casilla con un `toast` y el motor con un 400. Además, la casilla no se cierra mientras haya un freelance sin monto (04-09: "sin salida"). Evidencia: `PeopleService.updateStaff`; `intentarCerrar` en `CasillaAbierta`.
- **Pasar a planta borra el monto**, salvo que venga uno en el mismo cambio: esa es la asignación extra (Felipe, 18-08). Evidencia: `updateStaff`.
- **La jornada de planta no lleva monto**; la caja de monto solo aparece en freelance. Evidencia: `CasillaAbierta` (Felipe, 15-08).
- **El tipo del día es una etiqueta, no un botón** (Felipe, 15-08: "tampoco se nota que se puede cambiar"). Evidencia: `CasillaAbierta`.
- **La semana laboral y el reloj rojo.** Solo suman las jornadas `planta` de la planificación; el freelance es un acuerdo aparte. La marca queda en el día que causó el exceso (04-09). Desde el 10-11-2026 tampoco suma la fila de planta que la liquidación trae a un evento, porque repite el turno del día de staff. La casilla de Planificación pasa las jornadas crudas y le daba a Sofía 128 h en una semana de 51; el cálculo filtra con `esPlanificacion`, como ya lo hacía la ficha. Evidencia: `resumenSemanaDePlanta` y `diasConExceso` en `AdvertenciaHorasSemana.tsx`; `AdvertenciaHorasSemana.test.ts`.
- **El tope de 12 horas es informativo**: avisa, no frena. Evidencia: `HorarioDelDia` en `SemanaTab.tsx`.

**Sillas y planificación**

- **El plan y la realidad viven en una sola tabla** (Felipe, 17-08: *"una tabla que primero se rellena parcialmente solo con cargos, días, valor, y luego en planificación se le pone apellido a esos cargos"*). Una silla vacía necesita evento y cargo. Al sentar a alguien se usa primero la silla de ese día y después una por ubicar; si no queda ninguna, nace otra. Sacar a alguien desde Planificación **libera** la silla. Evidencia: `addStaff`, `findSillaVacia`, `removeStaff(liberar)`; `84_las_sillas.sql`; doc §2 "Las sillas".
- **El costo es uno solo, por construcción**: las sillas con nombre cuentan al monto acordado y las vacías al estimado, nunca con propina. Evidencia: `costoPersonalPorEvento`; comentario de `EventResourcesSection`.
- **La silla vacía vale lo que vale su cargo** (Felipe, 04-11-2026: *"como estamos solamente planificando… debe sumar el total y multiplicarlo por el valor de cada uno"*). Una silla vacía sin monto toma el valor de su cargo en el evento, al nacer y cuando el cargo recibe valor por cualquier puerta; un estimado escrito y lo acordado con una persona no se pisan, y la planta no da valor. Antes, en la 522, la grilla mostraba «Valor c/u $28.000» y el subtotal, el margen y el Dashboard sumaban esas sillas en $0. Evidencia: `utils/valor-del-cargo.ts`; `tests/valor-del-cargo.spec.ts`.
- **Una silla vacía jamás llega a liquidación ni a nómina**, y al cerrar la ficha las vacías se retiran (mapa 08). Evidencia: `cerrarFicha` → `deleteSillasVacias`; comentario de `person_id` en la 84.
- **En un evento, lo planificado es siempre freelance.** Por eso `kind='planta'` en un evento significa "traída por la ficha, solo para liquidación", y la sábana, Gestión y el calendario la esconden. Medido en producción el 18-08: 4 filas, las 4 del #423. Evidencia: `esPlanificacion` en `frontend/src/pages/personas/estadoDelPago.ts`; doc §2 "La planta que la ficha trae a un evento".
- **Traer la planta a un evento se puede repetir sin duplicar.** Trae a los citados al restaurante esos días que no estén dormidos (desde el 22-09-2026 también a quien vino como staff, que entra como fila solo-de-propina con "sin propina" marcado; antes solo `kind = 'planta'`), y no repite a quien ya está; nace `confirmado` y sin monto. El 04-09 el imán trajo a Soledad un día que descansaba y le repartió propina. Evidencia: `traerPlantaAlEvento`; `plantaEnDias` (`.or('ajuste.is.null,ajuste.neq.descansa')`; se llama `citadosEnDias` desde el 22-09). **Desde el 19-11-2026 trae también a la gente anotada en los otros eventos de esos días** (doc 10 §13), como filas solo-de-propina: no son planificación (`esPlanificacion` las deja fuera de la sábana, Gestión, el calendario de la persona y las horas de la semana), no sacan a nadie del restaurante (`laMandaronAUnEvento` ignora `solo_propina`) y no cuestan mientras no tengan monto. Su monto, si Felipe escribe uno, es un adicional del evento y no le da valor al cargo (`daValorAlCargo`, `valorDelCargo`). Evidencia: `utils/propina-de-otros-eventos.ts`; `propina-de-otros-eventos.spec.ts`.
- **La sábana muestra 2 semanas por defecto, o los próximos 30 días, desde el domingo** (Felipe, 09-11-2026; reemplaza la vista mensual fija del 15-08). Las flechas mueven una semana. Evidencia: `DIAS_DE_LA_VISTA`, `PASO_DE_LAS_FLECHAS` y `diasDeDatos` en `eventosDeLaSabana.ts`; `domingoDe` en `SemanaTab`.
- **Todo evento del rango se ve, tenga o no gente, y su «+» llega hasta 4 días antes y 4 después** (Felipe, 09-11-2026, tras el caso de la #460 del 29-10, que no aparecía y cuya gente quedó en Staff). El tope es el mismo de Gestión (`TOPE_DIAS_EXTRA`). Evidencia: `eventoEnRango`, `diasConMas` en `eventosDeLaSabana.ts` y su prueba.
- **El seguro de Staff**: en Personal Staff, un día con evento pregunta si la persona va para un evento (Felipe, 09-11-2026: *"ok me parece con seguro"*). Evidencia: `PreguntaDelEvento.tsx`; `intentarPoner` en `CasillaAbierta`.
- **Los colores de la sábana**: verde solo si están todos y todos confirmados; ámbar mientras alguien esté por confirmar; lila el refuerzo por día y azul la planta (15-08 y 17-08). Desde el 09-11-2026 las tres secciones llevan esos mismos colores, y el resumen del día también (`coloresDeSeccion.ts`). Evidencia: `renderCelda` en `SemanaTab`.
- **La casilla solo ofrece a los disponibles** (Felipe, 18-08: *"si el de planta tiene turno no debería mostrármelo"*). Los bloqueados y los no disponibles no aparecen, pero no se borran. Evidencia: `disponibles` en `CasillaAbierta`.
- **La casilla ordena por llegada** (Felipe, 25-08: *"que el personal que voy agregando vaya quedando en el último lugar"*), usando `puesto_en`. Evidencia: `enCasilla` en `SemanaTab`; `90_puesto_en.sql`.
- **En el calendario de la persona, el staff freelance confirmado queda cerrado** (se cambia desde la casilla), y los días de evento son de solo lectura (17-08). Evidencia: `staffCerrado` y `soloLectura` en `MiniCalendario`.
- **Sacar a alguien no deja plata en el aire**: si tenía propina, el pozo vuelve a quedar sin repartir. Lo que ya está en una nómina no se saca (revisión del 16-08). Evidencia: `removeStaff`.
- **En pantalla se dice "día de staff", no "día de restaurante"** (Felipe, 08-09). Por dentro, el código sigue diciendo restaurante. Evidencia: doc §2 "Los tres estados".

**Evaluaciones y recados**

- **Estrellas o nota.** La nota puede ir sin estrella, se muestra el promedio simple y "sin evaluar" no significa malo. Evidencia: `createReview`; comentarios de `EvaluacionesDePersona.tsx`; doc §4.
- **Los recados son del día**, opcionalmente de un evento, y se marcan como hechos sin borrarlos. Evidencia: `78_notas_del_dia.sql`; `createDayNote` (texto no vacío).
- **El módulo es solo del administrador**, porque ahí viven las cuentas bancarias (14-08). Evidencia: comentario de `"people"` en `permissions.ts`; comentario de la ruta en `App.tsx`. Ver el riesgo 8.

## 7. Conexiones con otros módulos

**Quién lo usa**

- **Post-Venta → Gestión (mapa 04)**: `GrillaPersonal` escribe las sillas en `event_staff`. `EventResourcesSection` y `ServiciosTab` suman el `amount` de esas filas al costo y al margen del evento. Un monto acordado en Planificación mueve el margen que ven Gestión y Servicios.
- **Dashboard (mapa 13)**: `GET /people/costo-personal` alimenta el costo de personal por evento. `pagado-por-mes` es del mapa 08.
- **Liquidación, Nómina e Histórico (mapa 08)**: leen las mismas filas, y la jornada que se liquida es la que se planificó acá.
  - Al abrir una ficha no cerrada, llaman a `traer-planta`.
  - `cerrarFicha` borra las sillas vacías.
  - `TablaDeJornadas` edita horario, monto y `no_tip` con el mismo `updateStaff`; la colación es la misma fila (`SelectorColacion`, según `CLAUDE.md`).
  - Los sellos `payroll_id` y `tip_payroll_id` bloquean `removeStaff`.

**A quién usa**

- **Cotizaciones (mapas 01 y 02)**: `SemanaTab` pide `getQuotations` con los estados `ACEPTADA` y `REALIZADA`, y `ResumenDelDia` pide `getQuotationById`. El motor lee `quotations` para saber a qué empresa pertenece cada evento y qué fechas tiene.
- **Logística e inventario (mapa 06)**:
  - Los cargos son filas de `management_resources`; en esa pantalla, `RecursosTab` esconde las de tipo `personal`.
  - `SemanaTab` lee el catálogo con `getManagementResources`, no con `/people/roles`.
  - `ResumenDelDia` lee y escribe los horarios de servicio con `getEventServiceTimes` y `setEventServiceTime`, compartidos con la Ficha de Cocina (mapa 04).
- **Kit de la casa (mapa 17)**:
  - Piezas: `AgregadorDeItems`, `SelectWithSearch`, `NumberInput`, `HoraInput`, `SelectorColacion`, `RutInput`, `Estrellas`, `Modal`, `ConfirmInline`, `ChipDeEstado`, `IconoWhatsApp`, `GrillaDeDias`, `Toast`, `PageSkeleton`.
  - Utilidades: `utils/rut`, `utils/bancos`, `utils/estadoPersona`, `utils/phone`, `utils/searchMatch`, `utils/dates` (`hoyEnChile`), `utils/apiErrors`.
- **Acceso (mapa 15)**: en la app, `SECTION_ROLES.people`, `PermissionGuard` y `Sidebar`; en el motor, `AuthGuard` y `RolesGuard`.

**Efectos automáticos y cascadas**

- **No hay relojes ni correos**: no existe ningún `*-cron.service.ts` en `api-rest/src/people`. Lo único automático es la proyección de la planta, que se dispara al guardar una persona y al abrir la sábana.
- **Borrar una cotización** borra en cascada sus filas de `event_staff` (71) y de `staff_sheets`, `tip_pools`, `person_reviews` y `day_notes` (79).
- **Anular una cotización o volverla a pre-venta no limpia nada**: la gente queda puesta, y `ResumenDelDia` la muestra como huérfana para desconvocarla.
- **Guardar una persona de planta vuelve a proyectar su año**, y eso cambia lo que muestran la sábana, su calendario y Liquidación.

## 8. Zonas de riesgo: si tocas esto, cuidado con aquello

1. **Si tocas** `proyectarPlanta`, `laPuedeQuitarLaProyeccion` o `laMandaronAUnEvento`, **se afectan** los días de staff con propina o nómina, los cambios de día y la planta traída a eventos, **porque** la proyección crea y borra en lote cada vez que se guarda una ficha o se abre la sábana. Ya pasó dos veces: el 16-08 borró días con propina de un freelance al cargarle el RUT, y el 18-08 borró el turno de cuatro personas de planta del #423. Evidencia: `api-rest/src/people/people.service.ts` (`proyectarPlanta`, `laPuedeQuitarLaProyeccion`, `laMandaronAUnEvento`); `tests/proyeccion-no-borra-lo-ajeno.spec.ts`, `tests/cambio-de-dia.spec.ts`.
2. **Si tocas** el significado de `kind='planta'` dentro de un evento, o `esPlanificacion`, **se afectan** la sábana, la grilla de Gestión, el calendario de la persona, la fila provisoria de `poner` y la proyección, **porque** `kind` es la única marca que separa a la planta traída por la ficha (solo para liquidación) de lo planificado. El 18-08 la sábana mostró a la planta del #423 como cupos. El 25-08 la fila provisoria con `kind` de planta quedaba invisible. Evidencia: `frontend/src/pages/personas/estadoDelPago.ts` (`esPlanificacion`); `onMutate` de `poner` en `SemanaTab.tsx`; `laMandaronAUnEvento`.
3. **Si tocas** `removeStaff`, **se afectan** el pozo de propina del día (se desreparte), la fila solo-propina y la proyección, **porque** esa función decide entre liberar la silla, dormir el día de patrón o borrar. Si borra un día de patrón, la proyección lo recrea: pasó con el modal hasta el 04-09. Evidencia: `PeopleService.removeStaff`; `tests/alta-de-jornada.spec.ts`; commit `41b38c3`. Desde el 19-11-2026 la ruta `DELETE /people/staff/:id` llama a `PropinaDeOtrosEventosService.sacar`, que envuelve a `removeStaff` y además borra las traídas sin origen de esa persona en los otros eventos ese día: quien llame a `removeStaff` directo desde otro servicio se salta esa limpieza (la recupera la ficha al abrirse).
4. **Si tocas** `addStaff` o `findSillaVacia`, **se afecta** el costo del evento en Gestión, Servicios y Dashboard, **porque** sentar a alguien debe consumir una silla. Si no la consume, el plan se infla: el QA del 17-08 lo pilló en la cotización 415 ("3 × $27.000 = $81.000" con 4 personas y dos tarifas). Evidencia: `addStaff`, `PeopleRepository.findSillaVacia`, `costoPersonalPorEvento`; `84_las_sillas.sql`.
5. **Si tocas** una función gemela, **se afecta** su pareja del otro lado, **porque** están duplicadas a mano y tienen que decir lo mismo:
   - `horarioDelDia` (`utils/alta-de-jornada.ts`) ↔ `horarioHabitual` (`MiniCalendario.tsx`); el comentario lo advierte: "si cambia uno, cambia el otro".
   - `esJornadaExtra` (`people.service.ts`) ↔ `esDiaExtra` (`PreguntaDiaExtra.tsx`).
   - `minutosTrabajados` (motor) ↔ `horasTrabajadas` (`components/inputs/HoraInput`); con estas horas se reparte la propina (mapa 08).
6. **Si tocas** el candado de `updateStaff` o `intentarCerrar` de `CasillaAbierta`, **se afecta** la nómina, **porque** una jornada freelance confirmada sin monto llega a pagarse sin saber cuánto. El caso Alejandra/Soledad (04-09) nació de una regla que hacía nacer confirmada la jornada y se saltaba el candado. Evidencia: `updateStaff`; doc §11; `alta-de-jornada.spec.ts`.
7. **Si agregas** una ruta GET con texto fijo en `PeopleController` después de `@Get(':id')`, **se afecta** esa ruta, **porque** Nest resuelve las rutas en orden y la leerá como el id de una persona. Evidencia: comentarios "Van ANTES de las rutas con :id" en `people.controller.ts`.
8. **Si confías** en que el motor protege el módulo por rol, **se afectan** los RUT y las cuentas bancarias de toda la gente, **porque** `PeopleController` no tiene `@Roles`. Cualquier usuario con sesión, recepción incluida, puede llamar `GET /people` y recibir las fichas completas. El "solo administrador" vive solo en la app. Evidencia: `api-rest/src/auth/roles.guard.ts`; cero `@Roles` en `people.controller.ts`; `SECTION_ROLES.people` en `permissions.ts`.
9. **Si tocas** `updateStaff` o `update` de persona, **se afecta** el aislamiento por empresa, **porque** `sonDeLaEmpresa` no se llama en ninguno de los dos. Se llama en `addStaff`, `traerPlantaAlEvento`, `createReview`, `createDayNote` y en métodos del mapa 08. `updateStaff` acepta `role_id` y `update` acepta `default_role_id` sin revisar a qué empresa pertenecen: un id de cargo de otra empresa entraría igual. Es el mismo hueco que la revisión del 16-08 cerró en `addStaff`. Evidencia: `PeopleService.sonDeLaEmpresa` y sus llamadas. PLAUSIBLE, no probado.
10. **Si tocas** `PeopleService.remove`, **se afecta** el borrado de una persona evaluada pero sin jornadas, **porque** `remove` solo cuenta filas de `event_staff`. En cambio, `person_reviews.person_id` y `payroll_people.person_id` apuntan a `people` sin `ON DELETE` (77). La base rechazaría el borrado con 23503 y saldría un 500 genérico: el mismo síntoma que la revisión del 16-08 quiso evitar. Hoy se puede evaluar sin evento desde `EvaluacionesDePersona`. PLAUSIBLE, no probado.
11. **Si tocas** el cruce de `poner` en `SemanaTab`, **se afecta** la doble asignación, **porque** el motor no impide que la misma persona esté en staff y en un evento el mismo día. Los índices únicos son por evento o por staff, y la 74 lo permite a propósito. `GrillaPersonal` o una llamada directa no pasan por ese cruce. Además, el error de choque no dice dónde está la persona (ítem 2 del cajón del doc). Evidencia: `poner.mutationFn`; `74_restaurante_como_evento_permanente.sql`; `PeopleRepository.addStaff`.
12. **Si creas** una tabla nueva para este módulo, **se afecta** la pantalla, que se queda cargando para siempre, **porque** sin `GRANT` a `service_role` el motor recibe el error 42501. Y si su FK a `quotations` no lleva `ON DELETE CASCADE`, la cotización ya no se puede borrar. Evidencia: comentarios de `68_personas.sql`, `77_ciclo_propinas_nomina.sql` y `79_cascada_de_las_tablas_nuevas.sql`.
13. **Si agregas** líneas a `people.service.ts`, a `FichasTab.tsx` o a un archivo cerca de las 800 líneas, **se afecta** el CI, **porque** el portero congela `people.service.ts` en 2040 líneas (hoy 2036, 19-11-2026) y `FichasTab.tsx` en 1599 (hoy 1578). Además, hay exactamente 27 archivos sobre 800 líneas con techo 27: cualquier archivo nuevo que cruce ese umbral hace fallar el CI. Evidencia: `congelar` y `techoGrandes` en `frontend/scripts/portero-kit-de-la-casa.sh`.
14. **Si cambias** la clave `["people", "staff-semana", domingo, RANGO]`, o `RANGO`, en una sola pantalla, **se desincronizan** `SemanaTab` y `PersonaFichaPage`, **porque** las dos usan esa misma clave de caché para mostrar los cambios al instante. Desde el 09-11-2026 la sábana ve 14 o 30 días, pero pide al menos 28 (`RANGO_DATOS`, `diasDeDatos`) para seguir compartiendo la clave de 28 con la ficha; las filas se arman solo con los días visibles. Evidencia: `clave` en `CalendarioDePersona`; `refrescar` en `SemanaTab`.

3. **Si tocas** las filas provisorias de `SemanaTab` (`poner` las crea con id negativo y `onSuccess` las reemplaza por la real), **se afectan** `cambiar` y `sacar`, **porque** los dos frenan por `id < 0` y `cambiar` re-pide la semana ante error para no pisar el reemplazo. El 16-09 el alta tardó 4 s (Supabase lento) y editar en ese rato devolvía "No existe esa asignación" en cada intento. Evidencia: `mutationFn` de `cambiar` y `sacar` en `SemanaTab.tsx`; log de producción del 16-09 (PATCH `/people/staff/-331257633` × 5 → 404).

## 9. Pruebas que lo protegen

**Motor** (Jest, en `api-rest/src/people/tests/`; corre en CI con `npx jest --silent`):
- `alta-de-jornada.spec.ts`: sin monto no se confirma y la planta no lo necesita; sacar un día de patrón lo duerme; el día `trabaja` y el freelance se borran; `cambiosParaRevivir` como planta y como freelance.
- `jornada-extra.spec.ts`: `esJornadaExtra` (día libre, cargo ajeno, evento; un freelance nunca es día extra), el `status` con que nace la jornada, y `laMandaronAUnEvento`.
- `cambio-de-dia.spec.ts`: `proyectarPlanta` no borra el día `trabaja`, no recrea ni corrige el `descansa`, y sin ajuste quita el domingo que puso la máquina.
- `proyeccion-no-borra-lo-ajeno.spec.ts`: `laPuedeQuitarLaProyeccion` con freelance, monto, propina, nómina, una fila vieja sin `kind` y monto cero.
- `rut.spec.ts`: dígito verificador, RUT reservados, limpiar y mostrar.
- Son del mapa 08 pero tocan estas filas: `invitados-del-evento.spec.ts`, `reparto-por-puntos.spec.ts`, `consolidar-por-rut.spec.ts`, `nomina-solo-lo-liquidado.spec.ts`, `reabrir-liquidacion.spec.ts`, `graficos-historico.spec.ts`, `pagado-por-mes.spec.ts`.

**App** (Vitest; corre en CI con `npm run test`):
- `frontend/src/pages/personas/estadoDelPago.test.ts`: `esPlanificacion` en tres casos (staff, planta en evento, freelance en evento). El `estadoDelPago` del mismo archivo es del mapa 08.
- `frontend/src/pages/personas/eventosDeLaSabana.test.ts` (09-11-2026): los días de un evento y sus 4 de antes y después, qué evento cae en el rango y cuáles nombra el seguro, y lo que cuesta el día (el caso del 29-10: staff $130.000, la planta en blanco).
- `frontend/src/pages/personas/AdvertenciaHorasSemana.test.ts` (10-11-2026): `resumenSemanaDePlanta` y `diasConExceso` con la semana real de Sofía. La jornada definida da 42 h y la semana, 51 h; la planta que la liquidación trae a los eventos no suma (antes daba 128 h). Tampoco suman el freelance, la fila solo-propina ni el día que descansa. El reloj rojo marca solo su día libre trabajado, y una semana corta no se marca.
- `frontend/src/components/inputs/RutInput.test.tsx` y `frontend/src/utils/rut.test.ts`: el campo de RUT y la CuentaRUT.
- `frontend/src/utils/bancos.test.ts`: la lista de bancos.
- `frontend/src/components/inputs/HoraInput.test.tsx`: normalizar y guardar la hora.
- `frontend/src/components/personas/TablaDeJornadas.test.tsx` y `frontend/src/pages/personas/porConcepto.test.ts`: del mapa 08.

**Lo importante que NO está cubierto:**
- `addStaff` con sillas: sentar en la silla del día o en una por ubicar, crear una silla de más, rechazar sillas sin evento o sin cargo.
- `removeStaff`: el modo `liberar=1`, el desreparto del pozo al sacar a alguien con propina y el borrado de la fila solo-propina al salir de un evento.
- `traerPlantaAlEvento`: que no duplique y que ignore a las dormidas.
- `create`, `update` y `remove` de persona: `prepararDatos` (CuentaRUT), `limpiarNombre`, `errorDeRutRepetido`, el motivo que se borra al desbloquear y el rechazo por jornadas.
- `proyectarPlanta`: el salto de los días con evento, la corrección de cargo y horario, y la limpieza del futuro de quien deja de ser planta o se desactiva.
- Cálculos de horario y horas: `horarioDelDia` y su gemelo `horarioHabitual`, y `esDiaExtra`. `resumenSemanaDePlanta` y `diasConExceso` tienen prueba desde el 10-11-2026.
- `esPlanificacion` con `solo_propina` o con `ajuste='descansa'` (los nombres de sus pruebas no los mencionan).
- Las pantallas `SemanaTab`, `CasillaAbierta`, `MiniCalendario` y `PersonaFichaPage`: el armado de filas y "necesita", la lista de disponibles, el cruce, el freno del monto y las filas provisorias.
- `costoPersonalPorEvento`, las notas del día, `createReview`, el orden de rutas y la falta de roles del controller.

- `api-rest/src/people/tests/cambio-de-tipo.spec.ts` (17-11-2026, doc 10 §12): el tipo de un día (`tipoALaFecha`, `conTipoVigente`, `proximoCambio`, `esPlantaDesde`); `planDelCambioDeTipo` con fecha pasada, lo que está en nómina o liquidado (no se toca y se cuenta), los eventos y la fila solo-de-propina intactos, de planta a freelance y fecha futura; la proyección con el tipo de cada día (fecha futura y de planta a freelance desde mañana) y la sábana que proyecta a quien pasa a planta más adelante; `TipoDePersonaService` (registra con quién, guarda el tipo de hoy, la vista previa no escribe, rechaza el mismo tipo y una fecha que no existe, el PATCH con el mismo tipo no registra y `ponerAlDia`). Desde el 19-11-2026 (§12.1), anotar desde cuándo: es solo un registro (no toca ningún día, ni `default_kind`, ni proyecta, aunque haya un día extra freelance con monto); la vista previa cuenta lo que figura con el otro tipo (lo de nómina incluido, sin eventos ni la fila solo-de-propina) sin escribir; un freelance sin historial; rechazo con historial y con fecha futura; el «Ya es de planta» del cambio normal sigue vivo; la proyección con un origen pasado crea y quita exactamente lo mismo que sin historial y nunca mira el pasado; y leer a la persona con su historial solo deriva el tipo.
- App (17-11-2026): `frontend/src/pages/personas/tipoVigente.test.ts` (el próximo cambio y los textos de la ventana), `VentanaDesde.test.tsx` (la ventana: hoy por defecto, la cuenta del motor, el aviso de nómina, confirmar con la fecha, el error que no deja confirmar; y `HistorialDeTipo`) y `PersonaForm.test.tsx` (elegir otro tipo abre la ventana, el cambio que viene a la vista, guardar no manda el tipo). Desde el 19-11-2026: la línea de origen con y sin historial, «Anotar desde cuándo» y la ventana en modo `origen` (fecha obligatoria, la futura no se pide, «ningún día cambia», lo que figura con el otro tipo y los días de antes sin ámbar, calla si no hay nada, `anotarOrigen`); `lineaDeOrigen` y `textosDelOrigen` en `tipoVigente.test.ts`.
- `api-rest/src/people/tests/propina-de-otros-eventos.spec.ts` (19-11-2026, doc 10 §13; detalle en el mapa 08): la ficha trae a los anotados en otros eventos del día como solo-de-propina, sin cadena, y sacar a alguien se lleva sus traídas intactas; el adicional de una traída no valoriza las sillas.
- `api-rest/src/people/tests/alta-en-paralelo.spec.ts` (16-09-2026): las tres miradas previas del alta salen juntas, un cargo ajeno sigue frenando sin insertar, la fila dormida se revive, y en un evento no se busca dormida.

## 10. Deuda y rarezas conocidas

**Archivos gigantes**
- `api-rest/src/people/people.service.ts`: 2036 líneas (19-11-2026; congelado en 2040). Lo de los otros eventos del día también vive aparte: `propina-de-otros-eventos.service.ts`, `.repository.ts` y `utils/`. La ventana «Desde» vive aparte por eso: `tipo-de-persona.service.ts` y `tipo-de-persona.repository.ts`. Mezcla directorio, planificación, liquidación y nómina.
- `frontend/src/pages/personas/FichasTab.tsx`: 1549 líneas (congelado en 1599; mapa 08).
- `SemanaTab.tsx`: 1693 líneas (09-11-2026). No está congelado por nombre, pero cuenta entre los 27 archivos sobre 800, igual que `people.repository.ts` (1233) y `NominaTab.tsx` (949). Trae adentro `CasillaAbierta` y `HorarioDelDia`, candidatos naturales a extraer cuando se toque; `SelectWithSearchCargos` salió el 09-11-2026 como `SelectorDeCargo.tsx`.

**Duplicaciones**
- Los gemelos del riesgo 5.
- `sumarDias`/`diaMas`, `domingoDe` y `rotulo` están escritos de nuevo en `SemanaTab`, `PersonaFichaPage`, `MiniCalendario`, `AdvertenciaHorasSemana`, `people.service.ts` y, desde el 09-11-2026, `eventosDeLaSabana.ts`. El tope de 4 días extra también vive en tres lugares (`GrillaPersonal`, `EventResourcesSection` y `eventosDeLaSabana.ts`).
- El filtro de la fila dormida se repite en el repositorio (`findPlantaDelDia`, `plantaEnDias`) y en la app (`esPlanificacion`, `semanaDePlanta`).

**Código muerto o sin uso**
- `PeopleRepository.findPlantaDesde` no tiene llamadas: era la "marca de agua" de la carga hacia adelante, que reemplazó la proyección a 12 meses.
- `deactivateRole` calcula `countPeopleWithRole` solo para escribirlo en el log.
- `POST /people/sheets` (`upsertSheet`) no tiene ninguna llamada desde la app (mapa 08).
- `PersonasPage` conserva una rama de edición (`editando ? updatePerson(...) : createPerson(...)`), pero la lista ya navega a `/personas/:id`: el modal solo se abre para crear.
- En `SemanaTab`, `GrillaDeDias` recibe funciones vacías: `onQuitarDia={() => {}}` y `onCambiar: () => {}`.

**Comentarios desactualizados**
- `SemanaTab`: el comentario "MOVER DE DÍA… la asignación se muda con su horario y todo" no calza con el código (ver sección 11). El de `refrescar` dice que las necesidades "viven en Recursos", pero desde la 84 son sillas. La cabecera habla de "la semana", pero `RANGO = 28`.
- `PeopleRepository` dice "El precio del cargo es solo una SUGERENCIA", y el 17-08 se decidió que "Un cargo NO lleva precio".
- El portero dice "Techo 1 A PROPÓSITO" para `type="time"`, pero el techo real es 0.
- `68_personas.sql` apunta a la ruta vieja `00_DOCUMENTACION/10_MODULO_DE_PERSONAS.md`.
- `89_cambio_de_dia_de_planta.sql` conserva la "Regla de origen", retirada el 04-09 (el doc lo aclara).

**Tipos que mienten**
- `EventStaff` en `person.entity.ts` declara `quotation_id: string`, `person_id: number` y `day: string` como obligatorios, pero la base los acepta NULL desde las migraciones 74 y 84.

**Consultas pesadas**
- `PersonaFichaPage` pide `getStaffSemana(hoy, hoy+365)` de **toda la empresa** solo para saber el próximo día de una persona.
- `GET /people` entrega la ficha completa, con cuenta bancaria, a pantallas que solo necesitan nombres, como `SemanaTab`.
- `proyectarTodaLaPlanta` recorre 365 días por persona en la primera apertura de cada sesión.

**Pendientes y huecos**
- Del "cajón" del doc siguen abiertos dos pendientes de este lado:
  - El choque de personas no dice dónde está la persona: el mensaje sigue siendo "Esa persona ya está puesta ese día", en `PeopleRepository.addStaff` y `updateStaff`.
  - `traer-planta` no corre una sola vez por ficha: `FichasTab` lo llama cada vez que abre una ficha abierta.
- El cruce vive solo en la app: la regla "una persona, una cosa por día" está en `poner.mutationFn` y usa `staff` ya filtrado por `esPlanificacion`, así que no ve a la planta traída por la ficha.
- El motor no hace cumplir la lista cerrada de bancos: `CreatePersonDto.bank_code` acepta cualquier código de 3 dígitos.

## 11. Contradicciones entre documento y código

1. **Cómo se carga la planta.**
   - Doc §2 (15-08): *"Al abrir la sábana o mover el rango, el backend extiende la planta activa hacia adelante hasta el final visible… desde hoy o desde el último día ya cargado de cada persona — así que un día borrado a mano no se recrea."*
   - Código: `proyectarPlanta` proyecta 365 días desde hoy, al guardar la ficha y una vez por sesión al abrir `SemanaTab`. Crea cualquier día de patrón sin fila. Lo que evita recrear un día quitado es `ajuste='descansa'` (`removeStaff`), no una marca de agua. `findPlantaDesde` quedó sin uso.
   - El §2 del doc sí recoge la regla del 24-08; el párrafo del 15-08 quedó sin actualizar.
2. **Mover de día.**
   - Doc §2 (15-08): *"cada asignado lleva un botón de calendario… se pincha el nuevo y la asignación se muda con su horario y todo. Los libres de la persona salen en ámbar, y si en el día de destino ya estaba, el backend lo rechaza."*
   - Código: en `CasillaAbierta`, ese botón abre `MiniCalendario` para **marcar y desmarcar** días. `onPonerEnDia` llama `addStaff` con el horario habitual y `onSacarDelDia` llama `removeStaff`; ni `SemanaTab` ni `PersonaFichaPage` hacen `PATCH day`. En eventos el calendario es de solo lectura (17-08), y la leyenda de `MiniCalendario` dice "En gris, sus días libres". El `PATCH day` solo lo usa `GrillaPersonal`, para mover sillas.
3. **Semana o mes.**
   - Doc §5 "Las DOS grillas": *"La semanal corre de domingo a sábado… Felipe se sienta a llenar la semana."*
   - Código: `SemanaTab` usa `RANGO = 28` ("LA SÁBANA ES MENSUAL Y FIJA", Felipe, 15-08).
4. **Cambiar el tipo en la casilla.**
   - Doc §5, tabla de las dos grillas: en Personas se puede *"cambiar planta/freelance del día"*.
   - Código: en `CasillaAbierta` el tipo es una etiqueta, no un botón (Felipe, 15-08). El tipo solo se elige al poner a la persona (`PreguntaDiaExtra`) o lo decide una regla del motor.
5. **Monto de la planta traída.**
   - Doc §2: la planta entra *"con monto en cero (la asignación extra)"*.
   - Código: `traerPlantaAlEvento` inserta `amount: null`.
6. **Una evaluación por persona por evento.**
   - Doc §4: *"Se evalúa al cerrar la ficha, una evaluación por persona por evento, con botón de saltar."*
   - Código: `person_reviews` no tiene índice único (77) y `createReview` no revisa duplicados. `EvaluacionesDePersona` permite evaluar en cualquier momento, con evento opcional ("Evaluar desde acá, sin esperar a cerrar una ficha").
7. **Orden de los campos bancarios.**
   - Doc §4: *"nombre → RUT → banco → tipo de cuenta → número de cuenta."*
   - Código: `PersonaForm` pide nombre → RUT → teléfono → **tipo de cuenta** → **banco** → número de cuenta.
8. **Horas trabajadas guardadas.**
   - Doc §2 "El día": cada asignación guarda *"horas trabajadas"*.
   - Código: `event_staff` no tiene esa columna (71 y siguientes). Las horas se calculan con `horasTrabajadas` (app) y `minutosTrabajados` (motor).
9. **Pestañas.**
   - Doc §8, estado al 15-08: *"Pestañas de Personal: Planificación · Fichas · Nómina · Directorio."*
   - Código: `PersonasPage` tiene Planificación · Liquidación · Nómina · Histórico de pagos · Staff. El propio doc lo actualiza el 24-08; solo la línea de estado quedó vieja.
10. **"Solo administrador".**
    - Doc §7: para decidir quién ve el módulo pide solo `PermissionGuard`. Los comentarios de `permissions.ts` y `App.tsx` dicen que el módulo es "SOLO de administrador" por las cuentas bancarias.
    - Código: el motor no lo aplica (`PeopleController` no tiene `@Roles`).
    - No choca con el doc, pero sí con la intención escrita en el código. Ver el riesgo 8.
11. **Pruebas del frontend** (documento fuera de `docs/arquitectura`: `CLAUDE.md`).
    - `CLAUDE.md`: *"There is no frontend test suite."*
    - Código: `frontend/package.json` tiene `"test": "vitest run"`, y el CI corre "Pruebas (vitest)" con pruebas de este módulo.

## 12. Preguntas abiertas

- ¿Es intencional que las rutas `/people` no tengan `@Roles` (siguiendo el "se van marcando rutas por etapas" de `roles.guard.ts`), o falta ponerle `ADMIN_ONLY` al controller? Hoy un usuario de recepción podría leer RUT y cuentas a través de la API.
- ¿"Una evaluación por persona por evento" debe ser una regla dura (índice único), o basta con el flujo de cierre?
- ¿El motor debería impedir que una persona esté en staff y en un evento el mismo día? El doc del 24-08 dice que "el cruce del 15-08 sigue", pero la migración 74 lo permite a propósito ("pasa en el Excel: Soledad Molina el 1 de mayo").
- ¿Qué migraciones del paquete 68→90 están aplicadas en producción y en el laboratorio? Varias cabeceras dicen "PRODUCCIÓN: pendiente", y no se revisó la base.
- ¿La gente puesta en eventos anulados o vueltos a pre-venta debería limpiarse sola? Hoy solo aparece como huérfana en `ResumenDelDia`.
- `ResumenDelDia` usa `getEventServiceTimes` y `setEventServiceTime` de `logistics.service`. No verifiqué el endpoint ni la tabla del motor: el nombre `event_service_times` sale del comentario de `serviciosDelDia.ts` (mapas 04 y 06).
- ¿"Mover de día" (una fila que se muda) se reemplazó a propósito por "marcar y desmarcar días", o se perdió en una reescritura? El comentario de `SemanaTab` todavía describe lo primero.

## 13. Archivos clave

**Motor**
- `api-rest/src/people/people.controller.ts`: las rutas `/people` (cargos, staff, proyección, evaluaciones, notas del día, personas).
- `api-rest/src/people/people.service.ts`:
  - Personas: `create`, `update`, `remove`, `prepararDatos`.
  - Jornadas: `addStaff`, `updateStaff`, `removeStaff`, `proyectarPlanta`, `proyectarTodaLaPlanta`, `traerPlantaAlEvento`.
  - Otros: `createReview`, notas del día, `deactivateRole`.
  - Funciones puras: `esJornadaExtra`, `laMandaronAUnEvento`, `laPuedeQuitarLaProyeccion`.
- `api-rest/src/people/people.repository.ts`: `people`, los cargos en `management_resources`, `event_staff` (`findSillaVacia`, `findDormida`, `plantaEnDias`, `costoPersonalPorEvento`, `addStaffEnLote`), `person_reviews` y `day_notes`.
- `api-rest/src/people/utils/alta-de-jornada.ts`: `horarioDelDia`, `cambiosParaRevivir`.
- `api-rest/src/people/utils/rut.ts`: `revisarRut`, `normalizarRut`, `RESERVADOS`.
- La ventana «Desde» (doc 10 §12): `api-rest/src/people/tipo-de-persona.service.ts` (`previa`, `cambiar`, `cambiarSiEsOtro`, `ponerAlDia`; desde el 19-11-2026, §12.1, `previaDelOrigen` y `anotarOrigen`), `tipo-de-persona.repository.ts`, `utils/tipo-vigente.ts` (`tipoALaFecha`, `leTocaPlanta`, `esPlantaDesde`, `conTipoVigente`), `utils/cambio-de-tipo.ts` (`planDelCambioDeTipo`) y `dto/cambio-de-tipo.dto.ts`.
- DTOs en `api-rest/src/people/dto/`: `create-person.dto.ts`, `update-person.dto.ts`, `event-staff.dto.ts`, `job-role.dto.ts` y `etapas.dto.ts` (`CreateReviewDto`, `CreateDayNoteDto`, `UpdateDayNoteDto`).
- `api-rest/src/people/entities/person.entity.ts`: `Person`, `Cargo`, `EventStaff`, `PersonReview`, `DayNote`.
- `api-rest/src/people/people.module.ts` y `api-rest/src/auth/roles.guard.ts`.
- Pruebas en `api-rest/src/people/tests/`: `alta-de-jornada.spec.ts`, `jornada-extra.spec.ts`, `cambio-de-dia.spec.ts`, `proyeccion-no-borra-lo-ajeno.spec.ts`, `rut.spec.ts`.
- Migraciones en `docs/migrations/`: `210_historial_de_tipo.sql` (doc 10 §12), `68_personas.sql`, `69_cargos_fusionados_con_recursos.sql`, `71_asignacion_de_personas_por_dia.sql`, `74_restaurante_como_evento_permanente.sql`, `75_horario_habitual_de_la_persona.sql`, `76_dias_libres_del_personal.sql`, `77_ciclo_propinas_nomina.sql`, `78_notas_del_dia.sql`, `79_cascada_de_las_tablas_nuevas.sql`, `80_horario_por_dia_de_la_semana.sql`, `84_las_sillas.sql`, `85_sillas_sin_dia_al_primer_dia.sql`, `89_cambio_de_dia_de_planta.sql`, `90_puesto_en.sql`.

**App**
- `frontend/src/pages/personas/PersonasPage.tsx`: el contenedor, las pestañas y el directorio Staff.
- `frontend/src/pages/personas/SemanaTab.tsx`: la sábana, `CasillaAbierta`, `HorarioDelDia` y la proyección por sesión.
- `frontend/src/pages/personas/bandasDelStaff.ts`: las filas sin evento en dos bandas por el tipo de cada jornada (`filasSinEvento`) y qué jornada va en qué fila (`vaEnLaFila`), con su prueba.
- `frontend/src/pages/personas/MiniCalendario.tsx`: el calendario de la persona y `horarioHabitual`.
- `frontend/src/pages/personas/PersonaFichaPage.tsx`: la ficha `/personas/:id` y `CalendarioDePersona`.
- `frontend/src/pages/personas/PersonaForm.tsx`: datos, banco y jornada semanal.
- `frontend/src/pages/personas/VentanaDesde.tsx`, `HistorialDeTipo.tsx` y `tipoVigente.ts`: la ventana «Desde» y el historial de tipo (doc 10 §12).
- `frontend/src/pages/personas/CargosModal.tsx`: los cargos.
- `frontend/src/pages/personas/EvaluacionesDePersona.tsx`: las evaluaciones de una persona.
- `frontend/src/pages/personas/ResumenDelDia.tsx` y `serviciosDelDia.ts`: el resumen y los recados del día.
- `frontend/src/pages/personas/PreguntaDiaExtra.tsx` (`esDiaExtra`) y `AdvertenciaHorasSemana.tsx` (`diasConExceso`).
- `frontend/src/pages/personas/estadoDelPago.ts` (`esPlanificacion`) y `estadoDelPago.test.ts`.
- `frontend/src/services/people.service.ts` y `frontend/src/types/people.types.ts` (`Persona`, `Asignacion`, `datosParaPagarCompletos`).
- Utilidades: `frontend/src/utils/estadoPersona.ts`, `frontend/src/utils/rut.ts`, `frontend/src/utils/bancos.ts`.
- Piezas: `frontend/src/components/inputs/RutInput.tsx`, `HoraInput.tsx`, `SelectorColacion.tsx`, y `frontend/src/components/Estrellas.tsx`.
- Rutas y permisos:
  - `frontend/src/constants/permissions.ts` (`people`)
  - `frontend/src/constants/api.routes.ts` (`PEOPLE`, `PEOPLE_ROLES`, `PEOPLE_STAFF`)
  - `frontend/src/App.tsx` (rutas `personas` y `personas/:id`)
  - `frontend/src/layout/Sidebar.tsx`
- Pantallas de otros módulos que escriben o leen las filas: `frontend/src/pages/postventa/GrillaPersonal.tsx`, `EventResourcesSection.tsx` y `ServiciosTab.tsx`; `frontend/src/pages/dashboard/DashboardPage.tsx`.
- `frontend/scripts/portero-kit-de-la-casa.sh`: los techos de RUT, bancos, estado de persona, hora y tamaño de archivos.

## Módulos propios (14-09-2026, rama `pruebas`, paso 3 del roadmap de venta)

Este módulo **no se vende**: es de Valle del Sol. Cada empresa guarda en
`companies.modulos_propios` (migración 111) qué módulos propios tiene; la
empresa 1 nace con `personal` y `marketing`. La app esconde el ítem del menú
y la ruta (`Sidebar.canAccess`, `PermissionGuard` con `modulo`), y el motor
niega todas sus rutas con `ModulosPropiosGuard` (`@ModuloPropio` en el
controller), salvo las que otras pantallas usan y se abren con
`@ModuloPropio(null)`. Detalle en 15_ACCESO_EMPRESA_USUARIOS_Y_PLANES.md.

En Personal quedan **abiertas sin el módulo** siete rutas: leer, crear, editar y borrar sillas (`/people/staff`), leer fichas (`GET /people/sheets`), y las dos del Dashboard (`costo-personal`, `pagado-por-mes`). Así Post‑Venta valoriza el personal por cargo y monto, y el margen queda completo, sin nombres. El enlace "Poner nombres →" de `GrillaPersonal` solo aparece con el módulo.
