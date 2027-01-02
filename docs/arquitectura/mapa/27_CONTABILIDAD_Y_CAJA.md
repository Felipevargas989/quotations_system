# Mapa 27 · Contabilidad y caja

Estado: verificado contra el código el 02-01-2027 (en producción desde el 28-12-2026; los libros, solo en el laboratorio). Manda el doc 29.

## 1. Piezas

| Pieza | Qué hace |
|---|---|
| `frontend/src/pages/contabilidad/ContabilidadPage.tsx` | La pantalla: período, tarjetas, gráfico y pestañas Resultado, Caja y Balance |
| `frontend/src/pages/contabilidad/TablaPorMes.tsx` | Grupo → línea → cuenta → nombres (o cabañas, o cargos), con la columna del color de su estado |
| `frontend/src/pages/contabilidad/mesesYMontos.ts` | Estado del mes y detalle por nombre (con pruebas) |
| `frontend/src/pages/contabilidad/periodos.ts` y `SelectorDePeriodo.tsx` | Qué período se mira, sus flechas y cómo se juntan los meses en trimestres o años (con pruebas; doc 29 §3.3) |
| `frontend/src/pages/contabilidad/LibroMayor.tsx`, `LibroDiario.tsx`, `PiezasDeLibro.tsx`, `libros.ts` y `useBusca.ts` | El Libro Mayor y el Libro Diario, el asiento abierto y el Excel (doc 29 §3.6; `libros.ts`, con pruebas) |
| `frontend/src/pages/contabilidad/BalanceDe8Columnas.tsx` y `balance8.ts` | El Balance de 8 Columnas (doc 29 §3.7; `balance8.ts`, con pruebas) |
| `frontend/src/pages/contabilidad/CierreContable.tsx`, `cierre.ts` y `api-rest/src/contabilidad/cierres.ts` | El Cierre y Apertura por mes (doc 29 §3.8; `cierre.ts`, con pruebas) |
| `frontend/src/pages/contabilidad/AsientoDeApertura.tsx` y `api-rest/src/contabilidad/apertura.ts` | El asiento de apertura: la propuesta, guardarla y eliminarla (doc 29 §3.9; `apertura.ts`, con pruebas) |
| `frontend/src/pages/contabilidad/PlanDeCuentas.tsx` y `plan.ts` | El Plan de Cuentas (doc 29 §3.10; `plan.ts`, con pruebas) |
| `api-rest/src/contabilidad/libros.ts` | Limpia lo que se busca en los libros (con pruebas) |
| `api-rest/src/contabilidad/panel.ts` | Arma las tres tablas, sin base (con pruebas) |
| `api-rest/src/contabilidad/forecast.ts` | El forecast, sin base (con pruebas); reglas en el doc 29 §3.1 |
| `api-rest/src/contabilidad/cuentas.ts` y `PorCobrarYPorPagar.tsx` | Lo por cobrar y lo por pagar, por nombre (doc 29 §3.2) |
| `api-rest/src/contabilidad/forecast.service.ts` | Junta eventos, saldos, cabañas, turnos y libros, y guarda la proyección; `forecast-cron.service.ts`, cada día a las 05:30 |
| `api-rest/src/contabilidad/lineas.ts` | Qué cuentas van en cada línea del negocio (doc 29 §3.4) |
| `api-rest/src/contabilidad/lineas-de-evento.ts` | A qué línea va lo por facturar de un evento, según los servicios de su cotización (doc 29 §3.5) |
| `api-rest/src/contabilidad/reparto.ts`, `reparto.service.ts` y `reparto.repository.ts` | El hospedaje por cabaña (reservas de Aloha) y el staff por cargo (personas y turnos) |
| `api-rest/src/contabilidad/contabilidad.repository.ts` | Llama las funciones de la base |
| `api-rest/src/banco/` (`propuesta.ts`, `banco.service.ts`, `banco.repository.ts`) | El banco y sus cruces (doc 29 §8); `propuesta.ts`, sin base, con pruebas. En el laboratorio |
| `frontend/src/pages/banco/` (`BancoPage`, `CruzarMovimiento`, `Cruzados`, `FacturasRecibidasPage`, `textos.ts`) | Las pantallas Banco y Facturas recibidas |
| `frontend/src/pages/configuration/Conexiones.tsx` | Mi empresa → Conexiones: bancos por archivo, facturacion.cl y folios |
| `api-rest/src/impuestos/` (`calculo.ts`, `archivo.ts`) | El F29 de cada mes (doc 29 §9); el cálculo, sin base y con pruebas. En el laboratorio |
| `frontend/src/pages/impuestos/` (`ImpuestosPage`, `DeDondeSale`, `lineas.ts`) | La pantalla Impuestos |

## 2. Endpoints (administrador, permiso y módulo `contabilidad`)

| Puerta | Quién | Qué hace |
|---|---|---|
| `GET /contabilidad/panel` | permiso `contabilidad` | Las tres tablas, un valor por mes |
| `GET /contabilidad/detalle` | permiso `contabilidad` | Los nombres de una cuenta o de una línea de caja (`tipo`, `clave`); con `por` (`cabana` o `cargo`), el reparto del doc 29 §3.4 |
| `PATCH /contabilidad/pagos` | permiso `contabilidad` | El mes en que se paga a un proveedor (`clave`, `mes`; vacío, sin fecha) |
| `GET /contabilidad/cuentas` | permiso `contabilidad` | El plan de cuentas, para elegir una en el Mayor |
| `GET /contabilidad/mayor` | permiso `contabilidad` | Los movimientos de una cuenta con su saldo (`cuenta`, `desde`, `hasta`, `busca`, `limite`, `salto`) |
| `GET /contabilidad/diario` | permiso `contabilidad` | Los asientos en orden de fecha (`desde`, `hasta`, `busca`, `limite`, `salto`) |
| `GET /contabilidad/balance8` | permiso `contabilidad` | Lo movido en cada cuenta (`desde`, `hasta`, `provisiones`: `si` o `no`) y el saldo de los bancos |
| `GET /contabilidad/asientos/:id` | permiso `contabilidad` | Un asiento entero |
| `GET /contabilidad/cierres` | permiso `contabilidad` | Los meses cerrados, el historial y lo que la última carga traía distinto en ellos |
| `POST /contabilidad/cierres` | permiso `contabilidad` | Cierra o abre un mes (`mes`, `cerrar`) y calcula el forecast de nuevo |
| `GET /contabilidad/apertura` | permiso `contabilidad` | La propuesta del asiento de apertura de un año (`anio`) y el guardado, con si sigue al día |
| `POST /contabilidad/apertura` | permiso `contabilidad` | Guarda la propuesta de ese momento (`anio`); si ya había una, la reemplaza |
| `DELETE /contabilidad/apertura` | permiso `contabilidad` | Elimina el asiento de apertura (`anio`) |
| `GET /contabilidad/plan` | permiso `contabilidad` | El plan de cuentas entero, con sus cuatro niveles |
| `POST /contabilidad/libros` | permiso `contabilidad` | Reemplaza los libros de Clay con un archivo |
| `GET /banco` | permiso `contabilidad` | Los saldos y lo que falta cruzar, con su propuesta |
| `GET /banco/por-pagar` | permiso `contabilidad` | Las facturas recibidas con saldo |
| `GET /banco/cruzados` | permiso `contabilidad` | Lo cruzado de un mes (`mes`) |
| `POST /banco/cruces` | permiso `contabilidad` | Cruza un movimiento (`movimiento`, `clase`, `facturas`, `detalle`) |
| `DELETE /banco/cruces/:grupo` | permiso `contabilidad` | Deshace un cruce, sin borrarlo |
| `PATCH /banco/movimientos/:id` | permiso `contabilidad` | Lo deja esperando su factura |
| `POST /banco/cargar` | permiso `contabilidad` | Carga movimientos, facturas y cruces de un archivo |
| `GET /impuestos` | permiso `contabilidad` | Los meses calculados, con sus documentos y lo presentado |
| `PATCH /impuestos/sueldos` | permiso `contabilidad` | Escribe el impuesto de los sueldos de un mes |
| `POST /impuestos/cargar` | permiso `contabilidad` | Carga los meses del registro del SII |

## 3. Tablas (migración 286)

`contabilidad_cuentas`, `contabilidad_asientos`, `contabilidad_lineas`, `contabilidad_movimientos_banco` (lo del banco sin asiento), `contabilidad_proyeccion` y `contabilidad_cargas`. Funciones: `contabilidad_caja_detalle`, `contabilidad_panel`, `contabilidad_detalle` y `contabilidad_cargar`. Cerradas a la llave pública.

Migración 287: `contabilidad_forecast` (las reglas de cada empresa y cuándo se calculó), `contabilidad_para_el_forecast`, `contabilidad_guardar_forecast` y `contabilidad_mes_de_pago`.

Migración 289 (solo laboratorio): `banco_cuentas`, `banco_movimientos` y `banco_cruces`; funciones `banco_pendientes`, `banco_por_pagar`, `banco_cruzados`, `banco_cruzar` y `banco_cargar`. Las facturas son las de `documentos_recibidos` (193).

Lo que se cruza solo (doc 29 §8.7): `banco/automatico.ts` decide (función pura) y `BancoService.cargar` lo corre al terminar cada carga. Migración 291 (solo laboratorio): `banco_lo_propio` y `banco_cruzar_solos`.

Migración 290 (solo laboratorio): `impuestos_meses`, lo que se necesita para calcular cada F29. El resultado no se guarda.

Migración 292 (solo funciones): `contabilidad_mayor`, `contabilidad_diario`, `contabilidad_asiento` y `contabilidad_calza` (lo que se busca).

Migración 293 (solo una función): `contabilidad_balance8`.

Migración 294: `contabilidad_cierres` (el historial; vale la última fila de cada mes), la vista `contabilidad_meses_cerrados`, `contabilidad_cargas.distintos`, y las funciones `contabilidad_cerrar_mes`, `contabilidad_ver_cierres`, `contabilidad_proyeccion_vigente` y `contabilidad_respeta_el_cierre` (el candado, en `contabilidad_asientos` y `contabilidad_lineas`). Rehace `contabilidad_panel`, `contabilidad_detalle` y `contabilidad_cargar`.

Migración 295: `contabilidad_plan` (el plan de Clay) con `contabilidad_cargar_plan` y `contabilidad_ver_plan`; el asiento de tipo `apertura`, uno por año, con `contabilidad_propone_apertura`, `contabilidad_ver_apertura` y `contabilidad_guardar_apertura`. Rehace `contabilidad_caja_detalle`, `contabilidad_panel`, `contabilidad_detalle`, `contabilidad_mayor` y `contabilidad_balance8` para no contar la apertura dos veces.

## 4. Zonas de riesgo

- **Si tocas** `calculo.ts` de impuestos, **se afecta** cada mes siguiente, **porque** el saldo a favor se arrastra.

- **Si tocas** `documentos_recibidos` o `RecibidosService`, **se afecta** lo por pagar y los cruces del banco, **porque** son las mismas facturas.

- **Si tocas** `logistics/utils/consolidacion.ts` o las recetas, **se afecta** el costo de los eventos del forecast (`contabilidad/compras-de-eventos.ts`), **porque** usa la misma cuenta de Compras.
- **Si tocas** `PorFacturarService`, `SaldosDeEventosService` o `ReservasDeAlohaRepository.candidatas`, **se afecta** el forecast, **porque** sale de ahí.
- **Si cambias** la glosa «cot. N» de los asientos de venta, **se afecta** la venta proyectada, **porque** así se sabe qué evento ya está en los libros.

- **Si agregas** al catálogo un servicio fijo que hace otro, **se afecta** la línea Intermediaciones, **porque** su código va en `LOS_HACE_OTRO` (`lineas-de-evento.ts`); si no, cae en «Salones y otros».
- **Si agregas** una cuenta de ingresos o de personal en Clay, **se afecta** el resultado, **porque** sale suelta hasta que la pongas en `lineas.ts`.
- **Si tocas** `AlohaClient.llegadas` o `filaDeLaReserva`, **se afecta** el hospedaje por cabaña, **porque** sale de ahí.
- **Si tocas** el signo de una cuenta, **se afecta** el cuadre del balance, **porque** los saldos vienen como debe menos haber y solo el activo se muestra así.
- **Si tocas** `contabilidad_caja_detalle`, **se afecta** el saldo del banco, **porque** el balance y la caja tienen que decir lo mismo.
- **Si tocas** `saldo_inicial` de un banco, **se afecta** el saldo del Libro Mayor además del Balance, **porque** los dos parten de ahí.
- **Si escribes** un asiento desde una función nueva, **se afecta** el cierre, **porque** la base lo rechaza (P0001) cuando el mes está cerrado: muestra ese mensaje.
- **Si tocas** `contabilidad_proyeccion_vigente`, **se afectan** el Resultado y su detalle, **porque** los dos leen de ahí qué parte del forecast cuenta.
- **Si sumas** asientos en una función nueva, **se afecta** el total, **porque** el de tipo `apertura` repite saldos que los libros ya traen: déjalo fuera.
- La carga borra y vuelve a escribir los asientos del origen `clay` y los movimientos sin asiento de los meses abiertos, y la proyección completa. Lo de origen `eventia` no se toca.
- No es el Dashboard financiero (mapa 13): ese cuenta eventos y cuotas de Eventia; este, los libros.

## El menú (28-12-2026)

La pantalla se llama «Contabilidad» y vive en el grupo Finanzas del menú, con
Facturación (`/facturacion`) y Caja de recepción (`/caja`, `CajaPage`, sección
`caja`). Regla y agrupación completas: doc 29 §7. **Si agregas** una pantalla
al menú, ponle su `grupo` en `Sidebar.tsx` y súmala a `Sidebar.test.tsx`.
