# 29 · Contabilidad y caja

28-12-2026. Ramas `feature/contabilidad-y-caja` y `feature/contabilidad-periodo` (§3.3), migraciones 286 y 287. En producción desde el 28-12-2026. Las líneas del negocio (§3.4), rama `feature/resultado-por-lineas`: en el laboratorio.

## 1. Qué es

Una sección propia, solo del administrador, con el resultado, la caja y el balance de la empresa mes a mes, y lo que viene al lado de lo real. Felipe: *"la idea es que traigamos este dashboard, poder ver el estado de resultado acá, el flujo de caja, ver las proyecciones… que se hagan automáticamente. Y luego nos desconectamos de Clay"*; y el 27-12: *"hay que sacar el balance completo, activo, pasivo, patrimonio, y dentro del patrimonio sacar bien el estado de resultados"*.

## 2. Decisiones

1. **Mismas cuentas que Clay.** En 2026 se trabaja y se reclasifica en Clay; al migrar no se hace un plan nuevo.
2. **Una sola línea de tiempo.** Un mes cerrado es lo real; el mes en curso, lo real más lo que falta; los de adelante, el forecast. Un mes que ya pasó guarda del forecast solo la venta por facturar, hasta que se cierra (§3.8).
3. **El forecast es solo lo cerrado**: eventos aceptados y cabañas reservadas. Restaurante y laguna no se proyectan. Sin presupuesto anual contra el cual comparar.
4. **Resultado sin IVA, caja con IVA.** Un evento se factura el día que se hace y se cobra 30 días después, descontando lo abonado.
5. **El balance no se proyecta.** Llega hasta el mes en curso, con el resultado del año dentro del patrimonio.
6. **Módulo propio** (`contabilidad`): las otras empresas de Eventia no lo ven.

## 3. Cómo se calcula

- Las tablas guardan asientos y líneas (`contabilidad_asientos`, `contabilidad_lineas`), con su origen: `clay` hoy, `eventia` mañana. Cargar los libros de Clay reemplaza solo los de Clay.
- La base suma por mes (`contabilidad_panel`) y el motor arma las tablas (`api-rest/src/contabilidad/panel.ts`, función pura con sus pruebas).
- **Caja**: cada asiento que toca un banco. El pago de una factura toma la línea de lo que se compró o vendió en ella; el IVA de una venta sigue a su venta.
- **Bancos del balance**: lo que había al 1 de enero (`saldo_inicial`, porque Clay parte de cero) más los asientos más los movimientos sin asiento. Lo que salió sin respaldo se muestra en el activo como «Cargos del banco sin respaldo», así los bancos dicen lo que hay de verdad.
- **Apertura**: la plata que había al partir el año va al patrimonio («Lo que había al partir el año»).

### 3.1 El forecast que se calcula solo (28-12-2026, migración 287)

Felipe: *"ya vamos con el forecast automático"*. Se calcula cada madrugada (05:30), al cargar los libros y al abrir la pantalla si pasó más de una hora. Si falla, queda el anterior con su fecha. La cuenta está en `api-rest/src/contabilidad/forecast.ts`, función pura con sus pruebas.

| Qué | De dónde sale |
|---|---|
| Venta de eventos | Lo por facturar de cada evento cerrado, menos lo que los libros ya traen de esa cotización; va a su línea según los servicios (§3.5) |
| Cobro de eventos | El saldo, 30 días después del último día; lo vencido, dentro de 15 días |
| Cabañas | El saldo de las reservas confirmadas en Aloha, en pesos |
| Compras de comida y bebida | Lo que piden las recetas de cada evento, con la misma cuenta de Compras (`compras-de-eventos.ts`), repartido en las cuentas de `porReceta`. Un evento sin recetas va por porcentaje |
| Resto del costo directo | Un porcentaje de la venta por cuenta; el mobiliario sube con 120 personas o más. Gas y jardín, parejos (`parejos`) |
| Personal de eventos | Lo mayor entre los turnos asignados y la cuadrilla: por día con comida, 2 garzones por cliente más cocinera y desconche una vez. Sin `cuadrilla`, un porcentaje de la venta |
| Sueldos | Los contratos, cada uno hasta su último mes; se pagan el mes siguiente |
| Gastos generales | El promedio de los meses cerrados; arriendo y contador, monto fijo |
| Deuda con proveedores | Lo que dicen los libros, por nombre, dentro de 15 días |
| IVA | El del mes, pagado el siguiente; lo que sobra se arrastra |

- **Hasta dónde llega** (29-12-2026): siempre a un diciembre; en diciembre, al del año que viene.
- **Los supuestos de 2027** los dio Felipe el 29-12-2026: *"2 garzones en promedio para cada evento… un desconche y una cocinera"*, *"las compras están en evento"*, *"el resto de gastos parejos"* y *"las inversiones no hay que proyectar nada"*. El arriendo, la luz, internet y el teléfono se mantienen; el contador baja cuando se sepa cuánto.
- Las reglas viven en `contabilidad_forecast.parametros`, por empresa. **Traen sueldos: no van en el repositorio.** Sin reglas, o con `automatico` apagado, vale la proyección guardada.
- En el mes en curso va solo lo que falta para llegar a lo esperado. Desde el 26 no se proyectan más pagos de ese mes.
- Las compras decididas (sábanas, loza, sillas) van en `puntuales`. Sin eso, la inversión es cero.
- **Límite:** un abono recibido después de la última carga baja el saldo por cobrar y todavía no está en la caja. Con libros de más de 7 días la pantalla lo avisa.

### 3.2 Por cobrar y por pagar (28-12-2026, migración 287)

Felipe: *"las cuentas por cobrar y por pagar deberían estar acá"* y *"mientras traigamos los datos desde Clay, luego hacemos lo otro"* (Fintoc y facturacion.cl). Dos tarjetas que abren su lista; no cambian con el período.

- **Por cobrar**: los eventos ya hechos con saldo, desde Eventia, porque Clay solo conoce lo facturado. Vence 30 días después del último día. Cada evento lleva a su ficha de Post-Venta.
- **Por pagar**: la deuda de cada proveedor según los libros, con el mes en que se le paga. Al cambiarlo se mueve la caja en el acto; «Sin fecha» la saca de la caja. Lo elegido (`contabilidad_forecast.pagos`) se respeta en los cálculos que siguen; un mes que ya pasó vuelve a 15 días.
- **Provisiones** (`parametros.provisiones`): lo que se debe sin factura, como el arriendo, se muestra aparte.
- Las listas son la foto del último cálculo (`contabilidad_forecast.cuentas`).

### 3.3 El período (28-12-2026)

Felipe: *"no me convence el botón que diga solo 2026 porque debería decir este año… el todo forecast 2026 me parece muy malo como filtro"*, y sobre la maqueta: *"sí, prográmalo"*. Referentes mirados: Fathom y Float (lo real y lo proyectado en la misma tabla, con mes, trimestre o año aparte), Clay y QuickBooks.

- **El período y el forecast son cosas distintas.** Lo que viene no es un filtro: se reconoce por su color y va a la derecha de la línea del mes en curso.
- **Un solo control** con flechas: Este mes, Este trimestre, Este año, Próximos 6 meses, 6 atrás y 5 adelante (con este se abre), o los meses que se elijan. Los nombres siguen el calendario. La flecha salta un período del mismo largo, y se apaga si para ese lado no hay meses.
- **Ver por** mes, trimestre o año cambia las columnas y el gráfico, no el período. Un trimestre o un año a medias muestra sus meses («Abr a may 27»), nunca pasa por completo.
- **Un saldo no se suma.** En la caja, el Total de «Saldo al partir» es el de la apertura y el de «Saldo en el banco», el del cierre; antes se sumaban los saldos de todos los meses. El balance muestra siempre el cierre.
- Cada tarjeta separa lo cerrado de lo que va del mes en curso en adelante. «Saldo más bajo» sigue mirando mes a mes aunque se vea por año.
- La cuenta está en `frontend/src/pages/contabilidad/periodos.ts`, con sus pruebas.

### 3.4 Las líneas del negocio (28-12-2026, sin migración)

Felipe: *"yo tengo 3 líneas… la línea de eventos debería darme tanto, y si yo abro esa línea debería decir tantos de cabaña, tantos de alimentación"*; *"el restaurante son 2 aristas, el de acá y el de La Laguna"*; *"ver cuánto genera cada cabaña"*; *"remuneración debería tener planta y staff… por cargo cuánto estoy gastando"*. Aprobó la maqueta.

| Línea | Al abrirla |
|---|---|
| Hospedaje | Cabañas para 2, 4 y 6, y adentro cada cabaña por su número |
| Restaurante | Restaurante del complejo y Restaurante Laguna; no se abren más |
| Eventos | Alimentación, cabañas, salones y otros, intermediaciones y lo sin separar; cada una, por cliente |
| Planta | Una fila por área (sus cinco cuentas); adentro, por persona |
| Staff | Una fila por cargo |

- **Es solo la vista** (`api-rest/src/contabilidad/lineas.ts`): las cuentas y sus códigos siguen siendo los de Clay. Una cuenta que no está en ninguna línea sale suelta: nada se pierde. Costo directo y lo demás quedan como estaban.
- **Los libros mandan en el total del mes; las reservas y los turnos solo lo reparten** (`reparto.ts`, función pura con sus pruebas). Por eso cada línea cuadra siempre con lo que tiene adentro.
- **Por cabaña:** el hospedaje del mes se reparte según el valor de las reservas que llegaron ese mes, leídas de Aloha (`GET /bookings?from&to`) al abrir la línea. No se guardan en la base: meterlas en `reservas_de_aloha` las mostraría en «Por boletear». Quedan en memoria 12 horas un mes cerrado y 10 minutos los demás. Una reserva en dólares pesa sus noches al valor promedio de su tipo. No cuentan las canceladas, las no presentadas ni las sin confirmar.
- **El número de cabaña vale desde diciembre de 2026.** Las reservas anteriores se cargaron juntas a Aloha el 26-10 y el 02-12, y quedaron en la primera libre: medido el 28-12, la 1 ganaba siempre y de la 8 y la 14 casi no había. De ellas se muestra solo el tipo («Sin número»).
- **Por cargo:** cada pago del staff se reconoce por el RUT y, si no hay, por el nombre; con nombre repetido u otro RUT no se adivina y queda «Sin cargo». El cargo es el de sus turnos (quien hizo dos se reparte por lo ganado en cada uno) o el habitual de su ficha. Lo proyectado sale «Por asignar».

### 3.5 Los eventos por facturar, en su línea (29-12-2026, sin migración)

Felipe: *"Repartir eventos"*, y sobre la tabla del reparto: *"Sí, aplícalo"*. Lo que falta facturar de un evento se reparte en proporción a los servicios de su cotización (`api-rest/src/contabilidad/lineas-de-evento.ts`, función pura con sus pruebas). El descuento o el monto cerrado se reparte parejo, y las partes siempre suman la venta.

| Línea | Qué entra |
|---|---|
| Alimentación | Los servicios por persona que no son de las otras líneas |
| Cabañas | El alojamiento |
| Salones y otros | Salones, exclusividad, tinajas, ticket diario, tours y audiovisual con operador |
| Intermediaciones | Los servicios fijos que hace otro: producción, músicos, masajes, escenario, pantalla, fotos, decoración, juegos y transporte |

- **Lo ya facturado se reparte en Clay**, con un asiento por mes y la misma regla. Las facturas nuevas entran a «Sin separar» hasta que se anote el suyo.
- El catálogo no dice quién hace un servicio fijo: los que hace otro están en una lista de códigos (`LOS_HACE_OTRO`). Uno que no esté ahí cae en «Salones y otros».
- Una cotización sin servicios con precio queda en «Sin separar».

### 3.6 Libro Mayor y Libro Diario (02-01-2027, migración 292)

Felipe, al rechazar una pantalla de cierre inventada: *"lo que te pedí fue que vieras el descreme de Clay y lo trajéramos para acá… primero copiemos lo bueno y luego lo mejoramos, pero tengamos sprint de desarrollos probados"*. Son los dos libros de Clay, con sus columnas y filtros, en dos pestañas más de Contabilidad. Solo lectura.

- **Libro Mayor**: se elige una cuenta y se ven sus movimientos: fecha, número de asiento, débito, crédito, saldo, documento, contraparte, RUT y tipo. Parte con el saldo anterior y cierra con el total.
- **Libro Diario**: todos los asientos en orden de fecha, cada uno con sus cuentas. Se pagina por asiento, para no partir ninguno.
- **Se cruzan**: el número abre el asiento entero; el nombre de una cuenta lleva a su Mayor.
- **Filtros**: el período es el de arriba de la pantalla. La búsqueda acepta RUT (con o sin puntos y dígito), nombre, número de asiento o de documento. Buscando un RUT en Proveedores, el saldo es lo que se le debe.
- **El saldo** es débito menos crédito. Una cuenta de resultado parte de cero cada 1 de enero; las demás arrastran. El banco suma lo que había al partir el año (`saldo_inicial`), así que dice lo mismo que el Balance, salvo los movimientos sin asiento, que se avisan al pie.
- **«Descargar»** baja a Excel el período entero, no la página.
- **No está de Clay**: el selector tributario o financiero (solo se cargan los libros financieros), el mayor para análisis y los centros de costo.

El orden que sigue, cada uno probado por Felipe antes del siguiente: Balance de 8 Columnas (§3.7); Cierre y Apertura por mes (§3.8); asiento de apertura (§3.9) y Plan de Cuentas (§3.10).

### 3.7 Balance de 8 Columnas (02-01-2027, migración 293)

El de Clay, en su pestaña: sumas (débito y crédito), saldos (deudor y acreedor), inventario (activo y pasivo) y resultado (pérdida y ganancia). Cada cuenta lleva a su Libro Mayor, y «Descargar» lo baja a Excel.

- **Suma solo lo del período** elegido arriba, igual que Clay. Un año nuevo parte de cero hasta que tenga su asiento de apertura, y el saldo que el banco traía al partir 2026 tampoco está: por eso el saldo de Santander aquí es menor que el del Balance. Arriba se muestran el saldo en el banco y el contable, que sí lo traen.
- **«Con provisiones»**: prendido suma los asientos de devengo (hoy, las vacaciones), como el Resultado. Apagado, da lo mismo que Clay.
- **El resultado del período** cierra la tabla: los cuatro pares terminan iguales. Si no, la pantalla avisa.
- La cuenta está en `frontend/src/pages/contabilidad/balance8.ts`, función pura con sus pruebas.

### 3.8 Cierre y Apertura por mes (02-01-2027, migración 294)

El de Clay, en su pestaña: una tarjeta por mes con «Cerrar Marzo» o «Abrir Marzo», el año arriba a la derecha y abajo el «Historial de Cambios» (quién, qué hizo y hace cuánto). Se puede abrir y cerrar las veces que haga falta.

- **En un mes cerrado nadie agrega, cambia ni borra un asiento.** Lo cuida la base (`contabilidad_respeta_el_cierre`), venga de Eventia o de Clay. Cerrar no cambia ningún asiento.
- **La carga de Clay deja igual los meses cerrados** y sus movimientos del banco sin asiento. Lo que el archivo traía distinto no entra: la pestaña dice cuántos asientos y de qué mes. Para tomarlo, se abre el mes y se cargan los libros de nuevo.
- **Los eventos sin facturar se quedan en su mes.** Antes, al cargar los libros en enero, la venta de diciembre por facturar pasaba a enero. Ahora sigue en diciembre, con la etiqueta «Por cerrar», hasta que diciembre se cierra; entonces pasa al primer mes abierto. Cambia solo la venta: la cobranza y el IVA siguen corriendo de hoy en adelante.
- De un mes que ya pasó, el resto del forecast no cuenta: sus gastos son los de los libros. La regla está en `contabilidad_proyeccion_vigente`.
- **Propio de Eventia:** un mes que todavía no empieza no se puede cerrar, porque borraría su forecast.

### 3.9 Asiento de apertura (02-01-2027, migración 295)

El de Clay, en el mismo lugar: el menú «⋯» del Balance de 8 Columnas, «Asiento de Apertura al 01-01-2027». Propone un asiento del 1 de enero con los saldos del año que terminó, para revisarlo y guardarlo. Arriba dice si cuadra.

- **Qué trae:** el saldo de todas las cuentas de balance, con las provisiones. El resultado del año pasa a Utilidad & Pérdida Acumulada en su propia línea.
- **Los bancos van con lo que hay de verdad.** Clay partió 2026 con los bancos en cero; aquí el asiento suma lo que había ese día, con su contraparte en otra línea de Utilidad & Pérdida Acumulada («Lo que había en los bancos al partir»).
- **No se cuenta dos veces.** El Resultado, el Balance y la caja no lo miran: ya arrastran los saldos. El Libro Mayor parte de él. En el Balance de 8 Columnas entra solo si el período empieza ese 1 de enero.
- **Si el año anterior cambia después**, el Balance de 8 Columnas avisa y se guarda de nuevo, con los saldos de ese momento. Se puede eliminar. Con enero cerrado, ninguna de las dos.
- **El de Clay no se carga:** si alguien lo crea allá, la carga lo salta (`api-rest/src/contabilidad/apertura.ts`). El de Eventia es de origen `eventia`, número 0.
- **No está de Clay:** cambiar los montos a mano antes de guardar. Llega con los asientos en Eventia.

### 3.10 Plan de Cuentas (02-01-2027, migración 295)

El de Clay entero, en su pestaña: Activo, Pasivo / Patrimonio, Gasto e Ingreso, con sus cuatro niveles, la clasificación de cada una y la «P» de las cuentas puente. Las que tienen movimientos llevan a su Libro Mayor; si en Eventia se llaman distinto, se ve al lado. Con buscador y «Descargar».

- **Solo se mira.** El «Modo Editar» de Clay, el historial de cambios y la «Zona peligrosa» no están: mientras los libros vengan de Clay, una cuenta se agrega allá y llega con la carga siguiente.
- Viene en la carga de los libros (`plan`, §5) y se guarda en `contabilidad_plan`. `contabilidad_cuentas` sigue siendo lo que usan los libros y las pantallas.
- El nombre de un banco se carga sin su número de cuenta.

## 4. Lo que el balance todavía no trae

El capital de la empresa, los bienes (la política de la casa manda todo a gasto), la deuda del convenio con Tesorería y las otras cuentas abiertas de 2025. La pantalla avisa las cuentas con el signo al revés y cualquier mes que no cuadre.

## 5. La carga

`POST /contabilidad/libros` recibe un archivo con las cuentas, los asientos, los movimientos sin asiento y la proyección. Entra todo o nada: un asiento descuadrado bota la carga. Si trae `plan`, actualiza además el Plan de Cuentas (§3.10). Es la misma puerta que usará la conexión con Clay.

## 6. Lo que sigue

1. ~~Forecast calculado cada día desde Eventia y Aloha~~: hecho, §3.1.
2. Lectura automática de Clay (falta su llave en el motor).
3. ~~Cerrar el mes con un botón~~: §3.8. Guardar el forecast para comparar, después.
4. Banco directo (Fintoc u otra), conciliación y asientos en Eventia, y salida de Clay.

## 7. El menú fijo y Finanzas (28-12-2026)

Felipe: *"me genera un poquito de ruido que finanzas y contabilidad y caja
estén distintos… quizás finanza un módulo más grande"*. Primero fueron grupos
que se abrían de a uno; el mismo día, al usarlo: *"lo encuentro como un poquito
tosco… me gusta este que usa Aloha"*. Quedó un menú siempre a la vista, con
títulos de sección y las 21 pantallas a un clic:

| Sección | Pantallas |
|---|---|
| (sin título) | Dashboard, Calendario |
| Ventas | Requerimientos, Cotizaciones, Consultas, Comunicaciones, Clientes, Oportunidades, Marketing |
| Operación | Post-Venta, Catálogo, Proveedores, Inventario, Personal, Encuestas |
| Finanzas | Facturación (`/facturacion`), Caja de recepción (`/caja`: Caja y Pulseras), Banco (`/banco`), Facturas recibidas (`/facturas-recibidas`), Impuestos (`/impuestos`) y Contabilidad (`/contabilidad`) |

- **En el computador** (1.024 px o más) va fijo a la izquierda y ya no hay barra
  de arriba. Si no alcanza el alto, *"podís scrollear hacia abajo"*: se desliza
  la lista; el logo y la cuenta quedan fijos.
- **Se repliega solo** (`useMenuQueSeRepliega.ts`): *"siento que perdimos un
  poquito de espacio… ¿se podrá replegar solo?"*. Parte como una franja de
  íconos (64 px); al acercar el mouse se abre ENCIMA de la pantalla, sin
  moverla, y se cierra al alejarlo o al elegir. Con la chinche queda fijo y
  cada navegador lo recuerda (`eventia.menu.fijo`). En una tableta se abre
  tocando el logo.
- **En el celular** se abre con las tres rayas, encima de la pantalla.
- **Tu cuenta** (`frontend/src/layout/TuCuenta.tsx`: Mi cuenta, Mi empresa,
  Cerrar sesión) va al pie del menú.
- El número de chats por atender va en Comunicaciones y se pregunta cada minuto.
- Una sección sin pantallas para ese cargo no se dibuja.
- Los permisos por cargo no cambian. La sección `caja` pide cualquiera de los
  cuatro de la caja o «Pulseras»; `boletas` (Facturación), los demás.
- Las direcciones de antes siguen iguales; solo `/caja` es nueva.
- Los colores de Contabilidad son los del Dashboard: azul lo que entra, gris
  lo que sale, morado el saldo; cabecera de tabla clara.

## 8. El banco y las facturas recibidas (01-01-2027, migración 289)

Rama `feature/banco-y-facturas-recibidas`. En el laboratorio; **no está en producción**. Felipe: *"todo lo que vamos a sacar… cómo va a quedar con el descreme de Clay"*, y sobre la maqueta: *"veamos cómo queda esto en laboratorio"*. Es la etapa 1 del plan para salir de Clay y parte de la 2. Mientras tanto manda Clay.

### 8.1 Dónde va cada cosa

**Si es otro trabajo, va en el menú; si es otra vista de lo mismo, es una pestaña.** Por eso Banco y Facturas recibidas son pantallas y no pestañas de Contabilidad. Impuestos (§9) es otra línea por lo mismo.

### 8.2 Con qué calza un pago

`api-rest/src/banco/propuesta.ts`, función pura con sus pruebas. Propone solo si hay **un** candidato; con dos, calla.

1. Mismo RUT y mismo saldo.
2. Mismo RUT y varias facturas que suman justo.
3. Sin RUT que lo confirme: la única factura por ese monto ($20 de diferencia o menos). La pantalla lo dice: hay que revisarla.
4. Mismo RUT y una sola factura, por otro monto: queda a medias.

Lo que no deja duda se cruza solo (§8.7); el resto lo confirma la persona.

### 8.3 Banco (`/banco`)

- **Por revisar**: a la izquierda lo que falta cruzar, primero lo que trae propuesta; a la derecha, con qué se cruza: una factura, gasto sin factura, pago a una persona, retiro, abono de un cliente, traspaso o diferencia. «Falta que llegue la factura» lo deja al final de la lista.
- **Cruzados**: mes a mes, quién lo hizo y «Deshacer». Nada se borra: el cruce deshecho queda con quién y cuándo.
- Un pago puede ir a varias facturas y una factura recibir varios pagos. Una diferencia de $20 o menos se cierra sola.
- Cruza la base (`banco_cruzar`), de a uno por empresa: dos personas no pagan la misma factura a la vez.
- **Registra lo que ya pasó; no paga.** Todavía no escribe asientos: la contabilidad sigue saliendo de Clay.

### 8.4 Facturas recibidas (`/facturas-recibidas`)

- **Por pagar**: la deuda de cada proveedor por factura, con su antigüedad desde la emisión. Baja al cruzar el pago.
- **Todas**: el libro de compras del mes (`RecibidosDelMes`, doc 19 §9.28), que estaba oculto.
- **Límite:** una nota de crédito no rebaja sola su factura. Y el «Por pagar» de Contabilidad (§3.2) sigue saliendo de los libros de Clay: los dos pueden diferir mientras haya facturas sin anotar.

### 8.5 Mi empresa, ordenada

Felipe: *"conexiones debería estar en la configuración de la empresa, esas configuraciones debemos ordenar también"*. Las siete pestañas en fila pasan a una lista con títulos. Los `?tab=` de antes sirven igual.

| Título | Qué tiene |
|---|---|
| La empresa | Marca y datos, Plan |
| El equipo | Usuarios y permisos, Guía de la casa |
| Los clientes | Formulario web, Correos |
| Finanzas | Tarifario, Conexiones |

**Conexiones** junta los bancos (hoy por archivo), facturacion.cl y los folios. Ninguna clave se escribe ni se muestra ahí.

### 8.6 La carga

`POST /banco/cargar` recibe un archivo con los bancos, los movimientos, las facturas y los cruces ya hechos. Entra todo o nada, repetirlo no duplica y no toca lo cruzado en Eventia. Es la puerta que usará la conexión directa. Una factura pagada en Clay por otro medio entra con un cruce sin movimiento (`otro`).

### 8.7 Lo que se cruza solo (01-01-2027, migración 291)

Felipe: *"no te puedo estar diciendo cada movimiento concílialo, crúzalo"*. Corre al terminar cada carga. Reglas en `api-rest/src/banco/automatico.ts` (función pura): son las 1, 2, 4, 5, 8 y 12 del protocolo de conciliación. Cada una exige **un solo candidato** y que ningún otro movimiento pueda ser el dueño de lo mismo.

| Movimiento | Con qué |
|---|---|
| Pago con RUT | Su factura por el mismo saldo; varias suyas que suman justo; o una con $20 o menos de diferencia |
| Compra con tarjeta | La única factura por ese monto, si el comercio se llama igual o ya se cruzó antes con ese proveedor |
| Compra por Mercado Libre o Mercado Pago | La única factura y el único cargo por ese monto |
| Abono de Getnet o Transbank | Ventas con tarjeta |
| Previred, Meta, Canva, Netflix, OpenAI | Gasto sin factura, con su nombre |
| De un banco propio al otro | El uno con el otro: mismo monto, a 2 días o menos |

- **El RUT también se lee de la glosa** («Transf.Internet a 76.000.000-1»). Las propuestas lo usan igual.
- **Aprende**: desde la segunda vez que un cobro se cruza con un proveedor, lo reconoce aunque facture con otra razón social. De una persona no aprende: un reembolso no la hace proveedor.
- **Lo que alguien deshace no se vuelve a cruzar solo.** Tampoco lo que está «en espera» ni lo cruzado a medias.
- En **Cruzados** queda con el chip «Solo» y el motivo. Se deshace como cualquier otro.
- **Medido** repitiendo 2026 día a día contra lo hecho en Clay: 1.315 de 3.750 movimientos se cruzan solos y 1.309 quedan igual que en Clay. De los pagos con factura, resuelve 718 de 1.101. Ojo: parte de Clay se cruzó con estas mismas reglas.
- **Medido** en el laboratorio con diciembre de 2026 cargado de una vez, sin los cruces de Clay: 129 de 580 solos, y los 129 iguales a Clay. De los 451 que quedan, 228 son pagos a personas y 90 depósitos de clientes.
- **A una persona con RUT no se le propone la factura de otro** aunque el monto calce.
- **Falta**: pagos a personas contra la nómina (regla 6), honorarios (9), y depósitos contra facturas emitidas, pagos de Eventia y Aloha (3, 7, 10 y 11). Necesitan los datos reales de producción. Tampoco conoce aún las facturas bloqueadas del protocolo.

## 9. Impuestos: el F29 de cada mes (01-01-2027, migración 290)

Misma rama; en el laboratorio, **no está en producción**. Felipe: *"Ojo que el F29 es importante"* y *"Sí, sigue con el F29"*. Eventia lo calcula; lo presenta el contador. No presenta ni paga.

### 9.1 El cálculo

`api-rest/src/impuestos/calculo.ts`, función pura con pruebas. Entre paréntesis, los códigos del formulario.

| Línea | Cómo sale |
|---|---|
| IVA de las ventas (538) | Facturas, boletas y notas de débito, menos notas de crédito |
| IVA de las compras | Lo mismo, del registro de compras: solo lo que da derecho a crédito |
| Saldo a favor anterior (504) | El 77 del mes anterior, en UTM con dos decimales: se divide por la UTM del mes y se multiplica por la del siguiente |
| Anticipo (556, 543, 598) | IVA retenido al comprar carne y harina (impuestos 17, 18 y 19 de la factura). Baja el IVA; lo que sobra pasa al mes siguiente, reajustado igual |
| PPM (563, 62) | Débito ÷ 0,19 más lo exento, por la tasa del último F29 presentado (0,125%) |
| Honorarios (151) | Retención de las boletas recibidas |
| Sueldos (48) | No está en el SII: lo escribe una persona |

Cada mes parte de lo presentado el mes anterior; si no se tiene ese detalle, de lo calculado.

### 9.2 La pantalla (`/impuestos`)

El total, el vencimiento (día 20; si cae en fin de semana, el lunes), cada línea con sus documentos y el mes a mes contra lo presentado. Avisa las compras sin aceptar y cuando un F29 se presentó **sin el saldo a favor** que venía: muestra cuánto cambiaría el mes abierto si se corrige.

### 9.3 La comprobación contra 2026

Con los nueve F29 que traen detalle: débito, PPM y saldos dan al peso, salvo esto:

| Mes | Diferencia | Por qué |
|---|---|---|
| Febrero | $8.795 | Se presentó sin PPM |
| Abril | $21.688 | Se pagó el 25-05, atrasado: el cálculo no trae multas ni intereses |
| Agosto y noviembre | $31.245 y $11.477 de crédito | Calza con una nota de crédito que no se restó; no cambia lo pagado |
| **Octubre** | **$7.191.119 de crédito** | Partió con saldo cero. Septiembre y octubre se pagaron el mismo día (23-11). Falta ver el F29 de septiembre en el SII |

### 9.4 La carga y lo que falta

- `POST /impuestos/cargar`: un archivo con los meses; reemplaza lo leído y conserva lo escrito a mano. Se revisa campo por campo.
- Falta: leer el registro del SII solo, sacar el impuesto de los sueldos del archivo de remuneraciones, comparar lo emitido en Eventia con el registro y cruzar el pago del banco.
- Los feriados no corren el vencimiento.
