# 20 · Evia, la IA de Eventia (la ventanilla de chat)

> **Estado: PLAN APROBADO el 03-11-2026. Fases 1 y 2 EN PRODUCCIÓN desde el 04-11-2026 (PR #288, main `cc03e22d`, vitrina 6aeaa85b; migraciones 180 y 181 en las dos bases); las tablas pegadas, en producción el mismo día (PR #289). La firma «BelIA» con su carita en la bitácora, la conversación guardada por persona y BelIA para recepción (§13), en producción desde la tarde del 04-11-2026 (migración 182 en las dos bases). Las mejoras del 04-11 en la tarde (§14), en producción desde ese mismo día (Felipe: «a producción»; sin migración); «una sola IA» (§15): Felipe decidió el 04-11, y la etapa 1 (BelIA firma todo lo que escribe la IA de Eventia; las rutinas de correo de la empresa van aparte), BelIA en todas las empresas y el cupo de US$ 10 (§16), en producción desde la tarde del 04-11 (Felipe: «a producción»; migración 183 en las dos bases); la etapa 2, el cerebro común de la IA de Eventia (`api-rest/src/cerebro/`, §15), en producción desde la tarde del 04-11 (Felipe: «a producción»; sin migración). Las seis mejoras del 04-11 en la noche (§17: el micrófono, el cliente abierto, la fecha, el seguimiento desde el chat, lo que aprende de las correcciones y el cerebro común en Oportunidades), en producción desde esa noche (migración 185 en las dos bases). Ver abajo.**
> - En el chat, Felipe decidió los cargos, el nombre, el tope y la regla
>   de los vendidos: *"lo usa administración y vendedores"*, *"si me
>   sirve, Evia, mmm 100 USD mensuales?"*.
> - Vio dos maquetas: la ventanilla abierta sobre la 500, y el botón
>   redondo que se abre y se cierra.
> - Lo que sigue es la fase 1 (§10) en el laboratorio.
> - Migración reservada: **180**. Las 177 a 179 quedan libres para otras
>   sesiones.
>
> **03-11-2026 · Sprint 1 (el motor) escrito** (Felipe: *"vamos hazlo"*),
> en la rama `feature/evia-asistente`.
> - El módulo `api-rest/src/asistente/` con `POST /asistente/mensajes`.
>   - Recibe `{ mensaje, historial, pantalla: { ruta, cotizacion_id } }`.
>   - Devuelve `{ respuesta, herramientas, segundos, costo_usd,
>     uso_del_mes }`; `uso_del_mes` va solo a los administradores.
> - Seis herramientas de quien vende: `buscar_cotizaciones`,
>   `ver_cotizacion`, `calendario` (con el derecho `calendario`),
>   `seguimientos_pendientes` (la regla del tablero), `buscar_en_catalogo`
>   y `buscar_clientes`.
> - Opus 5.5 con pensamiento adaptativo; las instrucciones fijas y las
>   herramientas van en caché.
> - El tope se mira antes de llamar a Claude, y la cuenta se anota aunque
>   la respuesta falle.
> - Las dos matrices de permisos ya la incluyen. 1.783 pruebas en verde y
>   `nest build` limpio.
> - **En el laboratorio desde el 03-11-2026.** La migración 180 se aplicó en
>   la base del lab, y el motor del lab (`api-rest-pruebas`) corre la rama.
>   Cinco preguntas reales, con la sesión de Felipe:
>   - los seguimientos pendientes;
>   - el calendario de noviembre;
>   - la leche asada en el catálogo;
>   - «anula la 437», que no la anula;
>   - «¿qué comen el día 2 de esta?», con la 436 abierta.
>
>   Respondió en 5 a 9 s, con US$ 0,014 a 0,039 por pregunta (unos US$ 0,02
>   en promedio). De ahí salió una regla de las instrucciones: la bitácora y
>   el comentario interno no los ve el cliente; las observaciones, sí.
> - **Falta:** la ventanilla (sprint 2), el resto de las consultas (sprint
>   3) y la 180 en producción.
>
> **03-11-2026 · Sprint 2a, la ventanilla, con la cara provisoria.**
> - Ya se llama BelIA en el motor (el derecho sigue siendo `asistente`).
> - `GET /asistente/estado`, sin IA, da el ánimo de fondo.
> - La ventanilla sigue la lámina de Felipe:
>   - cabecera azul noche con «BelIA · Asistente de Eventia», «—» y «×»;
>   - el saludo «¡Guau! … ¿Qué organizamos hoy?»;
>   - cuatro atajos (Ver pendientes, Calendario, Esta cotización o
>     Catálogo, Ayuda); «Crear evento» espera a la fase 2;
>   - «Escribe tu mensaje...» con el botón azul redondo.
> - Los cinco ánimos andan, pero celebrar todavía no lo dispara ninguna
>   pantalla.
> - La cara es un círculo con una huella hasta que llegue el SVG de Bela
>   con sus partes separadas.
> - Su mapa es `mapa/25_BELIA.md`.
>
> **03-11-2026, noche · La cara, más barata y la fase 1 completa.**
> - **La cara** es el dibujo de Bela que mandó GPT, en seis piezas. Va sin
>   sonido (Felipe: *"es sin sonido esto"*).
> - **Más barata** (Felipe: *"vamos con tus 4 recomendaciones"*):
>   - busca varios productos del catálogo de una vez;
>   - guarda la conversación en caché dentro de cada pregunta;
>   - guarda sus instrucciones una hora;
>   - piensa con esfuerzo «medium».
> - **Celebra** cuando se marca «Listo», se crea un plan de pagos (es
>   aceptar), se registra un abono o se marca un evento realizado.
> - **Consultas nuevas (sprint 3):**
>   - pagos y cobranza, para operaciones para arriba;
>   - insumos, proveedores y mobiliario, para operaciones para arriba;
>   - personal, solo administración.
> - **Lo que no hace:** calcular lo que hay que comprar (eso es Compras,
>   mapa 25 §8 riesgo 5).
> - **Falta:** probarlo en el lab, la 180 en producción y la fase 2.
>
> **03-11-2026, noche · La fase 2 y lo que hay que comprar** (Felipe:
> *"vamos con lo que no puede hacer para dejarla lista hoy"*).
> - **Lo que hay que comprar.** La cuenta de cada evento (`consolidateEvent`)
>   se mudó de la app al motor, sin cambiar una coma:
>   `api-rest/src/logistics/utils/consolidacion.ts`, que la app importa con
>   el alias `@consolidacion`, como la del dinero. Tiene sus primeras
>   pruebas. La herramienta `lo_que_hay_que_comprar` (operaciones para
>   arriba, derecho `logistica`) la corre con los mismos datos y el mismo
>   filtro de Compras: por insumo, lo que piden los eventos aceptados, lo
>   que falta comprar, su costo y qué cotizaciones lo piden.
> - **Propone y la persona aprueba (§3, regla 3).** Dos herramientas que no
>   escriben: `proponer_cambio_de_servicios` (agregar o quitar servicios
>   del catálogo, personas por casilla, una casilla entera con un menú
>   guardado adaptado —así se arma la minuta—, sacar casillas, poner y
>   sacar fijos) y `proponer_nota` (la bitácora). La propuesta queda en
>   `asistente_propuestas` (**migración 181**) y la persona la ve en una
>   tarjeta con el antes y el después, el total, las cuotas, los avisos en
>   ámbar y «Sí, aplicar».
> - **Al aplicar se revisa todo de nuevo** (`POST
>   /asistente/propuestas/:id/aplicar`): que sea de quien la pidió, que no
>   haya vencido (2 horas), que nadie haya tocado la cotización entre medio
>   (una huella), el cargo, el estado y los días servidos. Se guarda con
>   `QuotationsService.update`, la puerta del cotizador, y queda en la
>   bitácora: «BelIA, a pedido de …». Dos clics no la aplican dos veces.
> - **Las reglas del §4 y §5, con código:** lo no vendido, quien vende; lo
>   aceptado, solo operaciones y administración; lo realizado, nadie; en un
>   evento que empezó, ni los días servidos ni el de hoy; con compras
>   hechas, bajar personas solo el administrador, con aviso; la ficha de
>   cocina ya impresa, con aviso. Las cuotas de la tarjeta salen de las
>   mismas funciones de «el plan mantiene su forma» que corre el guardado.
> - **Decisiones que tomé por defecto, para que Felipe las confirme:**
>   1. sin descuentos (pregunta 1 del §11, como decía el plan);
>   2. ~~las notas van a nombre del Asistente, con el robot, y el texto dice
>      «BelIA, a pedido de …» (pregunta 2)~~ **cambió el 04-11** (Felipe,
>      sobre la maqueta: *"Sí, me parece bien"*): las notas de BelIA
>      firman «BelIA», con su carita, y el texto ya no repite el nombre
>      («A pedido de …: …»; abajo);
>   3. una propuesta dura 2 horas y solo la aplica quien la pidió;
>   4. «Deshacer» solo en lo no vendido: en una aceptada la cascada del plan
>      no tiene vuelta exacta, así que se pide el cambio contrario y se ven
>      las cuotas antes;
>   5. ~~BelIA no cambia las fechas ni las personas del evento, ni agrega
>      fijos cuyo precio depende de las personas: eso, en la pantalla~~
>      **cambió el 04-11** (Felipe: *"creo que debería poder en una
>      cotización aún no aceptada"*): las personas del evento sí, en las
>      no aceptadas (§14); las fechas y los fijos que cobran por persona,
>      en la pantalla;
>   6. si la persona tiene abierta la misma cotización, la página se recarga
>      al aplicar (la tarjeta lo avisa antes), para que un formulario viejo
>      no pise el cambio.
> - Su mapa es `mapa/25_BELIA.md`. 1.829 pruebas del motor y 803 de la app
>   en verde.
> - **En el laboratorio desde el 03-11, ya tarde** (migración 181 aplicada
>   y verificada; motor `793cc22` y después `f74368e`; vitrina 6aea93cd).
>   Probado en la pantalla, con la sesión de Felipe:
>   - la 447 (formato antiguo, sin días ni personas en sus casillas):
>     macedonia por leche asada en el almuerzo del pollo, $2.273.920 →
>     $2.289.120 (+$15.200: $500 × 40 con el 24 % de descuento). Aplicada,
>     con la nota en la bitácora, y deshecha: quedó idéntica (misma huella);
>   - la 473 aceptada: + leche asada al almuerzo, +$240.000. Las tres cuotas
>     vencidas no cambian y nace una de $240.000, como manda el doc 14. Se
>     dijo «No»;
>   - una nota en la 445 con llamada y próximo contacto, «a pedido de Felipe
>     Vargas»;
>   - lo que hay que comprar para los 12 aceptados: $11.562.416, **la misma
>     cifra al peso** que «Faltante por comprar» de Compras.
>
>   De la prueba salieron cuatro arreglos: el nombre de quien escribe (la
>   sesión no lo trae), los ids en la búsqueda del catálogo, avisar solo la
>   forma que trae el cambio y distinguir casillas iguales del formato
>   antiguo por lo que tienen (`que_tiene`). Cada propuesta costó US$ 0,01
>   a 0,04; la primera después de cada subida, US$ 0,09 (la caché de una
>   hora se vuelve a escribir).
> - **Falta:** con su «a producción», las dos migraciones (180 y 181) y el
>   motor, y después la vitrina.
> - **04-11, 00:2x · «a producción»** (Felipe). Las migraciones 180 y 181,
>   **aplicadas en producción** y verificadas (respaldo de los módulos de la
>   empresa 1 en `02_RESPALDOS/cambios_de_datos`). El motor y la vitrina van
>   con la fusión del PR a main, después de las 07:00: fusionar reinicia el
>   motor de producción y de noche eso corta el radar de Oportunidades.
>
> **04-11-2026, madrugada · Las tres que faltaban** (Felipe: *"haz las 3
> primeras"*, de la lista contra este plan).
> - **La respuesta en vivo (§9).** `POST /asistente/mensajes/en-vivo`
>   responde `text/event-stream`: el texto llega mientras BelIA lo escribe
>   (`messages.stream`), avisa cuando va a buscar algo y termina con la
>   respuesta completa y sus tarjetas. La ventanilla lo lee por la misma
>   instancia `api` de la casa. Lo escrito antes de una herramienta se borra:
>   la respuesta es lo de la última vuelta. La puerta sin vivo queda.
> - **Los avisos (§8b).** «Llama tu atención» también salta con un tope de
>   calendario nuevo (la lista del tablero, `ChoquesDeFechaService`) y con
>   un comprobante del portal por revisar (operaciones para arriba con
>   Post-Venta). La burbuja pregunta «¿Qué tengo que revisar hoy?» y BelIA
>   contesta con la consulta nueva `avisos_de_hoy`.
> - **«Crear evento» (la lámina).** `proponer_cotizacion_nueva`: una
>   cotización nueva con sus servicios (las reglas de «Crear con IA») o un
>   requerimiento sin ellos, para un cliente que existe o uno nuevo. El
>   cliente nuevo pasa por el portero de clientes parecidos de las pantallas
>   y la cotización por la puerta del formulario (`QuotationsService.create`).
>   Lo que pidió el cliente va al comentario interno, nunca a las
>   observaciones. Se aprueba con «Sí, crear» y no se deshace (borrar es del
>   rojo). Es el atajo «Crear evento» de la ventanilla.
> - La 181 se completó en el mismo archivo (la cotización puede faltar
>   mientras no se crea, y el tipo `cotizacion_nueva`), aplicada en el
>   laboratorio. Para que el portero de los 800 renglones deje pasar,
>   «Crear evento» vive en `propuestas/cotizacion-nueva.service.ts` y lo de
>   la tabla de propuestas en `propuestas/propuestas.repository.ts`.
> - 1.838 pruebas del motor y las de la app en verde.
> - **En el laboratorio desde el 04-11** (pruebas `ace8b33`, vitrina
>   6aeaa31d) y probado en la pantalla con la sesión de Felipe:
>   - la burbuja de aviso salió sola por los topes de calendario, y «¿Qué
>     tengo que revisar hoy?» los listó (4 cotizaciones, con la aceptada con
>     que chocan);
>   - la respuesta en vivo llegó en 34 trozos, del segundo 1,6 al 3,4:
>     Railway no la junta;
>   - «Crear evento» armó y creó la N° 484 de prueba (Cliente demo, 27-11,
>     30 adultos, $432.000 = $14.400 × 30), con el aviso del tope y las
>     observaciones en blanco. **La 484 quedó en el laboratorio.**
>
>   La prueba costó US$ 0,14 (la propuesta de «Crear evento», US$ 0,035).
>
> **04-11-2026, madrugada · EN PRODUCCIÓN** (Felipe: *"fusiona ahora"*,
> sin esperar las 07:00: el radar de Oportunidades no estaba corriendo).
> - El PR #288 se fusionó a main (`cc03e22d`). El motor de producción
>   subió con esa versión y la vitrina de producción es la 6aeaa85b. Las
>   migraciones 180 y 181 ya estaban aplicadas (arriba).
> - La primera pregunta real, «¿Qué tengo que revisar hoy?», contestó con
>   los datos de Valle del Sol: 20 cotizaciones con tope de calendario.
> - De esa pregunta salió un arreglo de pantalla: una tabla escrita justo
>   debajo de un párrafo, sin línea en blanco, se veía como texto con
>   rayas. `belia.ts` ahora la separa antes de leer los bloques
>   (`separarTablas`, con su prueba). Va en el PR siguiente, solo
>   pantalla: no reinicia el motor.
> - **Falta que Felipe decida:** si se guardan las conversaciones (§11,
>   pregunta 3) y si confirma las seis decisiones por defecto de la fase 2
>   (arriba).
>
> **04-11-2026, mañana · BelIA firma con su carita** (Felipe: *"puedes
> hacer un pequeño icono de Belia (perrita negra) y que esto quede siempre
> con icono y como BelIA?"*; con la maqueta: *"Sí, me parece bien"*).
> - Lo que anota BelIA en la bitácora (crear un evento, cambiar servicios,
>   una nota, deshacer) queda a nombre de **«BelIA»**
>   (`QuotationFollowupsService.crearComoBelia`), sin autor de sesión: como
>   el Asistente, nadie la edita ni la borra.
> - En el Seguimiento sale con **su carita**, `public/belia/icono.png`,
>   armada con las mismas piezas de su dibujo y sin fondo como los otros
>   personajes, más la «B» y la franja en el gris grafito de la IA. Nadie
>   la puede elegir en Mi cuenta.
> - El texto ya no repite el nombre: «A pedido de Felipe Vargas: creó la
>   cotización. …», «… (a pedido de Camila)» al final de una nota
>   propuesta y «Deshizo, a pedido de …: …». El comentario interno de una
>   cotización nueva sigue diciendo «Lo que pidió el cliente (BelIA, a
>   pedido de …)»: ahí no hay firma.
> - Lo que escriben las otras IA («✉ Generar seguimiento», «✨ Crear con
>   IA», Oportunidades) sigue a nombre del «Asistente», con el robot.
> - En el laboratorio, las notas de BelIA ya escritas pasaron a la firma
>   nueva, con respaldo. En producción había una sola (la de Marval, N°
>   743): pasó con el «a producción» del 04-11, con su respaldo.
>
> **04-11-2026, mediodía · La conversación de cada persona y BelIA para
> recepción, en el laboratorio** (Felipe: *"Sí, me parece bien"* a la
> propuesta, y de la bitácora para recepción *"muéstrale lo que dice la
> bitácora ... más que mostrarles, como darle contexto"*; del tope, *"No
> importa ... esto se paga solo, así que vamos"*). El detalle va en el §13.
> Resuelve la pregunta 3 del §11: las conversaciones se guardan, pero
> cada una es solo de su persona.
>
> **04-11-2026, tarde · Las tres, en producción** (Felipe: *"a
> producción"*). La 182 se aplicó en la base de producción antes de subir
> el motor, y la nota de Marval (N° 743) pasó a la firma de BelIA, con su
> respaldo en `02_RESPALDOS/cambios_de_datos`. Recepción quedó probada solo
> con las pruebas del motor.
> - Esa misma tarde Felipe perdió su conversación al cerrar con la «×», que
>   la borraba. Ahora la «×» cierra y guarda, y «Nueva conversación» va
>   abajo, con su pregunta (*"ok arréglalo"*). En producción con las
>   mejoras del §14.

## 1. Por qué

Felipe, 03-11-2026: *"Quiero agregar una ventanilla como de soporte de
chat en Eventia, que esté conectado a un agente, ojalá Opus, que pueda
hacer cosas como consultas, preguntas, gestión, algunos cambios, editar
cotizaciones (…) Debe tener límites, no debe poderse programar, no debe
poderse hacer modificaciones al sistema. Y no debe poder editar ciertas
cosas de pagos, tal vez. O eventos que ya estén como sobre la marcha"*.

**El caso que lo motivó** fue la minuta de Ecofor y Rudel.
- Camila estuvo horas armándola a mano.
- Con la IA, desde el chat de Felipe, salió en minutos.
- *"No podemos esperar a llegar yo para eficientar el tiempo a los
  demás."*

**Los ejemplos que dio:**
- agregarle algo a la cotización abierta, y que lo valide;
- «¿cuánta carne mechada tengo?»;
- en Compras, «¿en qué producto estoy ocupando el choclo granado?»;
- editar minutas;
- consultar calendarios, garzones, pagos, proveedores y compras;
- «cuántas cotizaciones me falta regestionar para que no se me escape
  ninguna».

## 2. Lo decidido (03-11-2026)

| Qué | Decisión | Felipe |
|---|---|---|
| Quiénes | Vendedor y arriba: vendedores, operaciones y administración. Operaciones entra porque está entre los dos. **Desde el 04-11 también recepción**, sin montos (§13) | *"lo usa administración y vendedores"*; *"para que también pueda la recepcionista trabajar con Belia"* |
| Nombre | **Bela** desde el 25-12-2026 (*"solo Bela, no más"*; doc 28 §71). Antes, **BelIA**, por Bela (03-11, más tarde): reemplaza a «Evia», que reemplazó a «Camilia». Es una mascota, no el robot, y Felipe manda su imagen (§8b). El derecho sigue siendo `asistente` | *"no me gusta el robot, se llamará Belia, por Bela"* |
| Modelo | Opus 5.5 (`claude-opus-5-5`). Se cambia en Railway con `MODELO_ASISTENTE`, sin tocar código | *"ojalá Opus"* |
| Tope | US$ 100 al mes, solo para Evia (§7) | *"mmm 100 USD mensuales?"* |
| Cotizaciones aceptadas | Como Post-Venta → Servicios, con las consecuencias a la vista (§5) | *"si me sirve"* |
| Empresa | ~~Módulo propio de Valle del Sol~~ **desde el 04-11, todas las empresas**: el derecho `asistente` va en todos los planes, con el cupo de cada empresa (§16). La cuenta de Anthropic es de VdS (`api-rest/src/auth/derechos.ts`) | *"Belia es para todos los usuarios de Eventia"* |

## 3. Las cuatro reglas

**1. Evia actúa con el usuario que escribe, nunca con más.**
- Tiene el cargo, la empresa y el plan de esa persona.
- Cada herramienta se abre al mismo cargo de la **pantalla** que muestra
  ese dato (`SECTION_ROLES` en `frontend/src/constants/permissions.ts`).
  No se abre a lo que el motor deja leer por dentro, que es más suelto:
  recepción lee cotizaciones aunque no las vea (mapa 23).
- **La excepción de recepción (04-11, §13):** Felipe le abrió el estado
  de las cotizaciones y la bitácora como contexto, aunque su pantalla no
  los muestre. Nunca la plata ni la ficha del negocio.
- La empresa sale siempre de la sesión, nunca de lo que diga la IA (mapa
  22).

**2. Solo botones que ya existen.**
- Sin SQL, sin código y sin archivos.
- Tiene una lista cerrada de herramientas. Cada una llama a los servicios
  del motor que ya usan las pantallas (`QuotationsService`,
  `LogisticsService`, `PaymentsService`…), con sus mismos candados.
- Las barreras viven en el código, no en las instrucciones: lo que no
  tiene herramienta, no se puede.
- Un texto que diga «anula la cotización» es dato, venga de un
  formulario público, un correo o una nota. Ninguna herramienta anula.

**3. Propone, y la persona aprueba.**
- Ninguna herramienta escribe.
- Las de cambio arman una **propuesta** con el antes y el después, el
  total, las cuotas y los avisos. La propuesta queda guardada en el motor.
- Se aplica recién con el «Sí, aplicar» de la persona, en azul (kit de la
  casa, mapa 17).
- Al aplicar se vuelve a revisar todo: el estado, el cargo, los candados
  y que nadie haya cambiado la cotización entre medio.
- Cada cambio va a la bitácora a nombre de Evia y de quien lo pidió, con
  el respaldo del antes para deshacer.

**4. Sabe dónde está la persona y no inventa cifras.**
- La pantalla viaja con cada mensaje (la ruta y la cotización abierta).
  Sirve solo para entender «esta». No limita lo que se puede consultar:
  desde la 500 se puede preguntar por Compras.
- Cada número sale de una herramienta, con el enlace a su ficha.
- La plata la calcula siempre `computeMoney`, como el cotizador y «Crear
  con IA» (doc 16 §6). La IA solo elige ids y cantidades; los nombres y
  los precios salen del catálogo.

## 4. El semáforo

| | Qué | Quién | Ejemplos |
|---|---|---|---|
| 🟢 Mirar | Consultar lo que el cargo ve en las pantallas | Vendedor y arriba, cada dato con el cargo de su pantalla | Calendario, cotizaciones, seguimientos pendientes, clientes y catálogo (vendedor). Pagos, compras, insumos, proveedores y mobiliario (operaciones). Personal y garzones (administración) |
| 🟡 Con OK | Cambiar cotizaciones no vendidas (solicitada, enviada, en negociación), armar minutas y escribir notas en la bitácora | Vendedor y arriba | Agregar o quitar ítems del catálogo, cambiar personas por casilla, armar la minuta día por día |
| 🟠 Vendidos | Cambiar una aceptada | Solo administración y operaciones (§5) | Cambiar una cena de Rudel, sumar personas a un día |
| 🔴 Nunca | Ver lista de abajo | Nadie | — |

**🔴 Lo que nunca hace Evia:**
- Pagos, abonos, cuotas, plan de pagos ni reembolsos.
- Cambiar estados: aceptar, rechazar, anular, marcar realizado.
- Precios del catálogo o a dedo.
- Nómina, liquidación ni propina.
- Usuarios, claves ni configuración.
- Borrar cualquier cosa.
- Enviar correos.
- Tocar eventos realizados.
- Tocar los días ya servidos de un evento en curso.
- Programar o cambiar el sistema.

## 5. Cotizaciones aceptadas

Evia hace lo mismo que hoy hace Post-Venta → Servicios, con los mismos
candados (mapa 04 §5.5). La diferencia es que muestra las consecuencias
**antes** de aplicar.

- **Quién.** Solo administración y operaciones, los mismos que hoy editan
  una aceptada (`SECTION_ROLES.payments`). Si un vendedor lo pide, Evia le
  dice que no puede y quién sí.
- **Total y cuotas.** La propuesta muestra el total nuevo y cómo quedan
  las cuotas, con la regla «el plan mantiene su forma» (doc 14):
  - Si el total sube, crecen las cuotas por pagar que no han vencido.
  - Si baja, bajan todas.
  - Si lo pagado supera el total nuevo, queda un reembolso pendiente.
  - La cascada la corre `QuotationsService.update`, como siempre.
- **Lo que ya se hizo.** Avisa en ámbar:
  - si el evento ya tiene compras (`event_supply_provisions`), porque
    Compras mostrará lo que falta o sobra;
  - si la ficha de cocina de ese día ya se imprimió (`event_day_prints`),
    porque hay que reimprimirla.
  - Con compras hechas, solo el administrador baja personas, igual que
    `ServiciosTab.save`.
- **Realizados.** Congelados, como hoy (`esEventoCongelado`). El motor
  rechaza `update`.
- **En curso.** Esta regla es nueva, solo de Evia; la pantalla no la
  tiene. En un evento de varios días ya empezado, como Rudel del 9 al
  22-11:
  - no se tocan los días ya servidos ni el de hoy (hora de Chile);
  - los días que vienen siguen las reglas de arriba.

## 6. Lo que Eventia no sabe (y Evia lo dice así)

- **Stock de bodega de los insumos.** No existe. El mapa 06 §6 lo dice:
  *"Sin inventario: comprado ≠ necesitado es la realidad, no un stock"*.
  Solo el mobiliario tiene stock (`furniture_items.stock`). A «¿cuánta
  carne mechada tengo?» Evia responde lo que **necesitan** los eventos
  que vienen y lo que ya se **compró** para ellos
  (`event_supply_provisions`).
- **Pagos a proveedores y gastos generales.** No se registran.
- **Cualquier otro dato sin herramienta.** Evia dice que no lo sabe;
  nunca estima a ojo.

## 7. El costo y el tope

**Lo medido.** «Crear con IA» con Opus 5.5 costó en promedio US$ 0,097
por cotización, entre US$ 0,026 y 0,258.
- Son 103 cotizaciones distintas, armadas del 17-10 al 02-11.
- La cifra sale del registro del motor en Railway, buscando "generada con
  claude".
- Una pregunta a Evia debería costar algo parecido, así que **US$ 100
  alcanzan para unas 1.000 preguntas al mes**.

**Los precios** son los anotados en el motor el 17-10, en
`oportunidades/analisis/comun.ts`. Por millón de tokens:
- entrada US$ 4;
- salida US$ 20;
- lectura de la caché US$ 0,2.

Las instrucciones y la lista de herramientas van en caché.

**La cuenta del mes.**
- El motor anota el costo de cada respuesta en `asistente_uso`
  (migración 180), por empresa, usuario y mes.
- ~~El tope vive en Railway: `TOPE_ASISTENTE_USD=100`.~~ **Desde el 04-11,
  cada empresa tiene su cupo** (`companies.tope_asistente_usd`, migración
  183): US$ 10 para las nuevas y 100 para Valle del Sol (§16).
  `TOPE_ASISTENTE_USD` queda solo para cuando el motor no puede leer la
  columna.

**Al acercarse al tope:**
- Al 80 %, los administradores ven un aviso en la ventanilla.
- Al 100 %, Evia se pausa hasta el mes siguiente con un mensaje claro,
  salvo que Felipe suba el tope.

**El tope es solo de Evia.** «Crear con IA», el seguimiento con IA y
Oportunidades siguen con lo suyo.

## 8. Cómo se ve (las maquetas del 03-11)

- **El botón.** Es redondo, con el robot, abajo a la derecha de todas las
  pantallas. Solo lo ve quien tiene el derecho y el cargo.
- **El panel.** Al pincharlo se abre al costado, sin sacar a la persona
  de donde está, y la X lo cierra. En el celular ocupa toda la pantalla.
- **La cabecera.** El robot, «Evia» y debajo dónde está la persona: «Estás
  en la N° 500 · Rudel».
- **Al abrir,** saluda por el nombre y ofrece tres preguntas sugeridas
  según la pantalla.
- **Las respuestas** traen el enlace de cada cotización o evento que
  nombran.
- **La propuesta de cambio** es una tarjeta con:
  - el antes y el después;
  - el total y la diferencia;
  - las cuotas;
  - los avisos en ámbar;
  - «Sí, aplicar» en azul y «No»;
  - la línea «Queda en la bitácora a nombre de Evia y de quien lo pidió».
- **La conversación** sigue abierta al cambiar de pantalla.
- **Cuidado:** el botón no puede tapar botones de las pantallas, por
  ejemplo «Guardar cambios» de Servicios o los avisos.

## 8b. BelIA: la mascota y sus cinco estados (Felipe, 03-11-2026)

*"no me gusta el robot, se llamará Belia, por Bela, te pasaré su imagen,
dale personalidad"*. El botón de §8 deja de ser el robot: es BelIA,
dibujada a partir de las fotos de Bela, para que pueda cerrar los ojos,
mover las orejas y la cola y fruncir el ceño. Los cinco estados son los
que escribió Felipe; en cursiva, lo que dispara cada uno en Eventia, por
confirmar con él.

| Estado | Cómo se ve y qué dice (Felipe) | Lo dispara |
|---|---|---|
| Dormida | Cierra los ojitos, baja las orejas, una «Zzz» sobre la cabeza | *Unos minutos sin que nadie use Eventia (propuesta: 5)* |
| Despierta | Abre los ojos, levanta las orejas, mueve la colita: «¡Guau! ¿Qué organizamos hoy?» | Al pincharla |
| Llama tu atención | Un ladrido chico y la burbuja «¡Guau! Tienes algo importante que revisar». El sonido es opcional y no interrumpe todo el rato | *Algo nuevo e importante: un compromiso que vence hoy, un comprobante del portal por revisar, un requerimiento nuevo, un tope de calendario. Como mucho una vez por hora.* **Sin sonido** (Felipe, 03-11: *"es sin sonido esto"*): el ladrido es solo la burbuja y las ondas |
| Se enoja | Frunce el ceño, levanta las orejas, se pone seria: «¡Oye! Tenemos demasiado trabajo acumulado. ¡Vamos a resolverlo!» | *Demasiado acumulado: propuesta, más de 10 cotizaciones con el compromiso vencido (la herramienta `seguimientos_pendientes`)* |
| Celebra | Feliz, mueve la cola y celebra | *Un compromiso marcado «Listo», una cotización aceptada (la reserva), un abono registrado, un evento marcado realizado* |

Regla de la casa que aplica: lo que se mueve en una pantalla que se mira
todo el día termina siendo ruido (`tailwind.config.js`, la animación
«vibrar»: *"tres veces y para"*). Por eso cada animación de BelIA tiene
fin, salvo la respiración lenta de dormida.

## 9. Cómo se arma (para quien programe)

**Antes de escribir el ciclo**, leer la skill `claude-api`. Los nombres
del SDK no se adivinan.

**Motor:** el módulo nuevo `api-rest/src/asistente/`.
- `POST /asistente/mensajes`, con respuesta en vivo.
  - Pide cargo `SALES_AND_UP` y el derecho `asistente`.
  - Entra a `matriz-de-cargos.spec.ts` y a `matriz-de-derechos.spec.ts`.
- El ciclo es Claude con herramientas, con el SDK oficial
  `@anthropic-ai/sdk`, que ya está instalado.
- Las herramientas van en `api-rest/src/asistente/herramientas/`, una
  por archivo.
  - Cada una declara su cargo mínimo y llama a servicios que ya existen,
    con el `User` de la sesión.
  - Devuelven **resúmenes cortos**, nunca la fila cruda. Los ítems de la
    500, con 14 días, pesan miles de tokens.
- El uso y el tope van en la tabla `asistente_uso`, que crea la
  migración 180. La misma migración suma `asistente` a los
  `modulos_propios` de la empresa 1, como la 140.

**Fase 2 (§10), construida el 03-11:**
- La tabla `asistente_propuestas` (migración 181) guarda la propuesta con
  su antes, su parche y su huella.
- `POST /asistente/propuestas/:id/aplicar` vuelve a validar y aplica con
  `QuotationsService.update`, la misma puerta del cotizador, con
  `assertMoneyMatches` y la cascada del plan. `descartar` es el «No» y
  `deshacer`, la vuelta atrás de lo no vendido.
- Los cambios se arman en `api-rest/src/asistente/propuestas/`:
  `editar-foto.ts` (con `armarFoto` de «Crear con IA»), `reglas.ts` (quién,
  qué días, la plata y las cuotas) y `propuestas.service.ts`.

**Vitrina:** la ventanilla va en el marco de la app, así aparece en todas
las pantallas. Manda la ruta y la cotización abierta con cada mensaje.

**Railway:**
- `ANTHROPIC_API_KEY` ya está.
- Lo nuevo es `TOPE_ASISTENTE_USD` y, si se quiere, `MODELO_ASISTENTE`.

**A medir en el laboratorio:** que la respuesta en vivo no se corte en el
camino entre Railway y la vitrina.

## 10. Las fases

**Fase 1 · Consultas, sin cambiar nada.**
1. **Sprint 1, el motor.**
   - Las primeras herramientas: buscar cotizaciones, la ficha de una
     cotización, el calendario, los seguimientos pendientes, el catálogo
     y los clientes.
   - El derecho y el tope, con la migración 180, primero en el lab.
   - Se prueba con preguntas reales en el laboratorio.
2. **Sprint 2, la ventanilla.** El botón, el panel, la respuesta en vivo
   y la pantalla en cada mensaje.
3. **Sprint 3, el resto de las consultas:**
   - pagos y cobranza;
   - compras e insumos: lo necesitado, lo comprado y en qué productos se
     usa un insumo (`service_recipe_items`);
   - proveedores y mobiliario;
   - personal, solo para administración.
4. **Prueba de Felipe** en el lab y, con su «a producción», a producción
   (hecho el 04-11, PR #288).

**Fase 2 · Cambios con OK.** Primero las cotizaciones no vendidas, las
minutas y las notas de la bitácora. Después las aceptadas, con lo del §5.
Escrita completa el 03-11 en la noche, las dos partes a la vez, con lo que
hay que comprar (ver el estado arriba).

**Fase 3.** Lo que vaya pidiendo el uso.

## 11. Preguntas abiertas (no frenan la fase 1)

1. **Descuentos.** ¿Evia puede aplicar uno si la persona lo pide, con el
   tope de su cargo (administrador 40 %, vendedor y operaciones 15 %)?
   Hasta que Felipe decida, no. (03-11: la fase 2 salió así.) **04-11,
   decidido** (Felipe: *"vamos con la 1 a la 6"*): sí, el que la persona
   pida y nunca uno que ofrezca BelIA, con ese tope (§14).
2. **Las firmas de la bitácora.** ¿Las notas de «Crear con IA» y del
   seguimiento pasan a firmar «Evia»? Hoy firman «Asistente», con el
   robot. (03-11: las de BelIA también firman «Asistente», y el texto
   dice «BelIA, a pedido de …». **04-11, decidido para BelIA:** las suyas
   firman «BelIA», con su carita; las de «Crear con IA» y del
   seguimiento siguen como «Asistente».)
3. **Las conversaciones.** ¿Se guardan para revisar quién preguntó qué?
   La propuesta es que sí, por 90 días, y que solo las vea
   administración. **04-11, decidido:** se guardan para que BelIA siga la
   conversación, una por persona, y solo las ve esa persona; se borran a
   los 90 días sin uso (§13).

## 12. Cómo se protege

- **Las dos matrices** (cargos y derechos) con la ruta nueva.
- **Una prueba por herramienta:** el cargo de abajo no entra, y la empresa
  sale de la sesión aunque la IA pida otra.
- **Fase 2, pruebas de lo prohibido.** Ninguna herramienta toca algo del
  🔴, y los candados vuelven a cerrar al aplicar:
  - realizado;
  - días servidos;
  - compras hechas;
  - cotización cambiada entre medio.

## 13. La conversación de cada persona y BelIA para recepción (04-11-2026)

Felipe, 04-11: *"¿No será también bueno que vaya guardando como cierto
contexto cuando se cierra la ventana? Por cada usuario ... cada usuario
debería estar como medio limitado a sus roles"*, y *"pasarle Belia a la
recepcionista para que pueda hacer preguntas sobre disponibilidad,
seguimientos que sigue ocultando el tema de los montos totales"*. Aprobó
la propuesta con *"Sí, me parece bien"* y, de la bitácora: *"muéstrale lo
que dice la bitácora ... más que mostrarles, como darle contexto"*.

### La conversación de cada persona (migración 182)

- **Se guarda en Eventia**, en `asistente_conversaciones`: una por persona
  y empresa. Sigue al cerrar la ventana, al otro día y desde otro equipo.
  Antes vivía en la pestaña (`sessionStorage`) y se perdía al cerrarla.
- **Es solo de esa persona.** El motor la busca con la sesión
  (`GET`, `PUT` y `DELETE /asistente/conversacion`); no hay cómo pedir la
  de otro, ni siquiera siendo administrador.
- **Limitada a su cargo.** La guardada lleva el cargo con que se conversó
  y la ventanilla manda el que cree tener. Si cualquiera de los dos no
  calza con el de la sesión (le cambiaron el cargo), se borra y BelIA
  parte de cero: no arrastra lo que vio con el cargo anterior. Y siempre
  responde con el cargo de ahora, como antes.
- **Lo que guarda:** los 30 turnos más nuevos, como los muestra la
  ventanilla, con sus tarjetas, hasta 80.000 caracteres (el motor recibe
  hasta 100 KB). A la IA siguen viajando los últimos 20. Una tarjeta que
  se estaba aplicando se guarda pendiente.
- **Las tarjetas guardadas son solo para pintarlas:** el «Sí, aplicar» se
  revisa contra la propuesta de la 181, que vence a las 2 horas.
- **Se borra sola a los 90 días sin uso:** el motor limpia las viejas de
  la empresa cada vez que guarda una. «Nueva conversación», abajo en la
  ventanilla y después de preguntar, también la borra en Eventia. La «×»
  solo cierra: la conversación queda (Felipe, 04-11: *"acabo de
  actualizar y no se guardó la conversación"*; la «×» la borraba).
- Hasta que llega la guardada, la ventanilla no guarda nada: una pestaña
  nueva y vacía no pisa la conversación que quedó.

### BelIA para recepción

- **Entra a la ventanilla.** Las rutas de BelIA pasan a
  `RECEPTION_AND_UP`; lo que ve cada cargo lo siguen decidiendo sus
  herramientas.
- **Sus herramientas:** `calendario`, `buscar_cotizaciones`,
  `ver_cotizacion`, `buscar_clientes`, `avisos_de_hoy` y
  `proponer_cotizacion_nueva`, esta última solo como requerimiento (sin
  servicios). Las demás no se le ofrecen.
- **Nunca le llega un monto.** Las herramientas le sacan el total, el
  valor por persona, la plata, los servicios (cada uno trae su precio),
  las observaciones, el comentario interno y el enlace a la ficha del
  negocio. Y todo lo que le llega pasa además por `sinMontos`
  (`herramientas/recepcion.ts`), que tapa la plata escrita a mano en una
  nota. La barrera vive en el código, no en las instrucciones (§3, regla
  2).
- **La bitácora le llega como contexto.** Cuando pregunta en qué va un
  pedido, BelIA le cuenta en una o dos líneas lo último que se hizo, por
  qué canal y lo que quedó pendiente, sin pegar las notas (las
  instrucciones del momento para recepción).
- **No ordena por plata:** «las más grandes primero» también dice cuánto
  valen.
- **Sus enlaces llevan a Requerimientos**, su pantalla, nunca a la ficha.
- **Su ánimo:** solo la avisan los requerimientos que llegan hoy. Los
  seguimientos vencidos son de quien vende y no la enojan.
- **Sus atajos:** «Fechas libres», «Requerimientos», «Crear
  requerimiento» y «Ayuda».
- **Lo que crea:** solo requerimientos. Si la IA propone servicios, la
  herramienta lo rechaza, y el motor rechaza que recepción aplique otra
  propuesta.

### El tope

Sigue en US$ 100 al mes por empresa, para todos los cargos juntos (§7).
Felipe: *"No importa el tema del tope ... esto se paga solo"*.

## 14. Las mejoras del 04-11 en la tarde (Felipe: *"vamos con la 1 a la 6"*)

> **Estado:** en producción desde la tarde del 04-11 (Felipe: *"a
> producción"*), después de probarlas en el laboratorio. Sin migración:
> las fichas al día viven en la memoria del motor.

Salieron de medir el primer día en producción: 22 preguntas, todas de
Felipe; US$ 1,55 de los 100 del mes; 15 s por respuesta en promedio y 29 s
la más lenta; ninguna falla; 4 propuestas aplicadas.

1. **La «×» cierra y guarda.** Borraba la conversación, y Felipe la perdió
   al cerrar: el registro del motor tiene el `DELETE` de las 14:54.
   «Nueva conversación» quedó abajo, con su pregunta (`ConfirmInline`).
2. **Las fichas al día** (`conversacion/lo-leido.ts`). A la IA solo le
   viajan los textos de la conversación, y por eso volvía a pedir cada
   ficha: en la conversación de la 739, 16 lecturas en 10 preguntas.
   - Ahora el motor anota las cotizaciones que BelIA revisó (las 3
     últimas, por 20 minutos).
   - Antes de cada pregunta se las trae recién leídas de la base, con el
     cargo de quien escribe (recepción, sin montos).
   - Vive en la memoria del motor: un reinicio la borra y BelIA vuelve a
     leer, como antes. «Nueva conversación» también la borra.
3. **Los clientes, como el buscador de la casa** (`buscar-clientes.ts`).
   Sin tildes y por palabras en cualquier orden, en el nombre y el
   contacto: antes, «Matias» no encontraba a «Matías». Y varios clientes a
   la vez en `textos`: una pregunta había hecho 24 búsquedas, con 27 s y
   US$ 0,20.
4. **Las personas del evento** (`propuestas/cabecera.ts`; la regla 5 de
   arriba). En las no aceptadas, con la cuenta del cotizador:
   - la casilla que tenía el total de su audiencia lo sigue, y la ajustada
     a mano no;
   - los fijos que cobran por persona no se rehacen, porque el cotizador
     tampoco lo hace al cambiar las personas, y la tarjeta lo avisa;
   - en una aceptada, Post-Venta → Servicios.
6. **El descuento** (§11, pregunta 1). El que la persona pida, nunca uno
   que ofrezca BelIA, por % o por monto, con el tope de su cargo:
   administración 40 %, ventas y operaciones 15 %. Es el mismo
   `getMaxDiscountForRole` del cotizador y de Post-Venta; por monto, ese %
   del subtotal. En una aceptada se ven las cuotas, como en cualquier
   cambio.

«Deshacer» devuelve también las personas y el descuento: la propuesta
guarda la cabecera de antes. La 5 es el §15. La 7 (que la use el equipo)
no es código.

## 15. Una sola IA (plan del 04-11; etapas 1 y 2 en producción)

Felipe, 04-11: *"si alguien aprieta como oportunidades, aprieta borradores,
aprieta crear con la IA, debería ser BelIA quien firma, y así trabajamos
siempre como el motor de razonamiento de BelIA y no estamos arreglando cada
botón por separado, sino que tenemos una sola IA que conoce todo el sistema
de operación del complejo"*.

**Lo que entendí:**
- Todo botón con IA firma «BelIA», con «a pedido de» quien lo apretó. Lo
  escrito a mano sigue con la cara de la persona, y los botones sin IA
  («Enviar cotización», «Sí, puede seguir») también.
- Por dentro, una sola IA: lo que sabe del complejo (las reglas de la
  casa, el catálogo, cómo se cotiza) vive en un solo lugar y lo usan todos
  los botones, en vez de que cada uno tenga su copia.

**Lo que hay hoy (medido el 04-11):**

| Quién firma «Asistente» | Dónde | Notas en producción |
|---|---|---|
| «✨ Crear con IA» | `quotations/generar/generar.service.ts` | 103 |
| Los borradores de correo: «✉ Generar seguimiento» y la habilidad `correos-cotizaciones-vds` | `quotations/seguimiento/seguimiento.service.ts` (2 lugares) y la habilidad, por SQL | 63 |
| Oportunidades | `oportunidades/postulacion/cotizacion-de-la-postulacion.service.ts` y `aceptar-la-ganada.service.ts` | 6 |
| Otras | — | 16 |

**Por etapas, cada una al laboratorio primero:**
1. **La firma.** Los lugares del motor y la habilidad de correos firman
   «BelIA», con «A pedido de …» cuando alguien apretó el botón. Las notas
   viejas pasan a «BelIA» con respaldo: cambia la firma, no el texto.
2. **El cerebro común.** Las reglas de la casa que hoy repiten «Crear con
   IA», «Generar seguimiento» y BelIA se juntan en un solo módulo que usan
   los tres. Primero se mide qué dice cada uno, para no perder lo aprendido
   (las lecciones de correo de la 541, por ejemplo). Se prueba en el
   laboratorio con casos reales: la misma cotización y el mismo
   seguimiento, antes y después.
3. **Oportunidades, con su sesión.** Sus análisis siguen especializados
   (Haiku para leer, Opus para analizar), pero firman BelIA y usan lo común
   donde corresponda.

**Lo que decide Felipe antes de programar:**
- Lo que corre solo, sin que nadie apriete un botón (las rutinas de la
  mañana y la tarde): ¿firma «BelIA» sin «a pedido de»?
- Las otras empresas: BelIA es de Valle del Sol. ¿Su «Crear con IA» sigue
  como «Asistente»?
- Las 188 notas viejas: ¿se pasan a «BelIA»?

**Lo que decidió Felipe (04-11, en la tarde):** *"No, los correos dejémoslo
así como estaban aparte. Belia es para todos los usuarios de Eventia, solo
que en las otras empresas que se vayan creando, dale $10 de cupo inicial,
nada más. Sí, pasa las 188 notas del asistente antiguo, pásalas como Belia y
ponle su carita"*.
- **Lo corrigió el mismo día:** *"Los que son seguimientos y borradores, yo
  los dejaría también como Belia. Lo que pasa es que me refería yo a estos
  seguimientos que hacemos en las mañanas y en las tardes en mi correo, en
  los correos de la empresa, que eso es aparte, no es de Eventia, pero si yo
  presiono generar seguimiento, eso lo hizo Belia ... Estamos confundiendo
  una automatización interna de la compañía con este asistente"*.
  - **Lo de Eventia firma «BelIA»**, también «✉ Generar seguimiento»: el
    borrador, a pedido de quien apretó (`crearComoBeliaAPedidoDe`), y el
    envío que Eventia ve sola en Outlook, sin «a pedido de»
    (`crearComoBelia`).
  - **Aparte, y sin cambios:** las rutinas de correo de la empresa (las de
    la mañana y la tarde, con la habilidad `correos-cotizaciones-vds`). No
    son de Eventia; si anotan algo en la bitácora, sale como «Asistente».
- **La etapa 1 (la firma), en producción desde la tarde del 04-11:**
  - «✨ Crear con IA» y el armado de una postulación firman «BelIA» y dicen
    «A pedido de …» (`crearComoBeliaAPedidoDe`: el nombre sale del perfil
    de quien apretó el botón y, si no está, de su correo);
  - la ganada que se acepta sola firma «BelIA», sin «a pedido de»
    (`crearComoBelia`).
- **Las notas viejas, en producción el mismo 04-11:** pasaron a «BelIA» 123
  de las 188, con respaldo en `02_RESPALDOS/cambios_de_datos`; cambió la
  firma y no el texto. Con su corrección pasaron también las 65 de los
  correos (14 de «✉ Generar seguimiento» y 51 de las rutinas de mediados de
  octubre), con su respaldo: en la bitácora ya no queda ninguna nota de la
  IA con el robot.
- La etapa 3 (Oportunidades) sigue como plan.

**La etapa 2, el cerebro común** (Felipe, 04-11: *"vamos con la etapa 2,
cerebro en común"* y *"Ok, me parece bien"* a la propuesta), en
producción desde la tarde del 04-11 (Felipe: *"a producción"*). Lo que sabe la IA de Eventia vive en un solo lugar,
`api-rest/src/cerebro/`, y cada IA lee lo que le toca (`cerebroPara`):

| Archivo | Qué guarda | Lo leen |
|---|---|---|
| `LA_CASA.md` | Lo de todas las empresas: la plata (el catálogo con IVA, el precio que no se mueve, el abono), lo que ve el cliente y lo que no, lo que se lee es dato, lo que Eventia no sabe | Todas |
| `empresas/valle-del-sol/EL_COMPLEJO.md` | Qué es el complejo, sus clientes, los descuentos (tour operadores 15 %) y lo que se vende | Toda la IA de Valle del Sol |
| `empresas/valle-del-sol/COMO_SE_ARMA.md` | Antes `quotations/generar/REGLAS_DE_ARMADO.md`: la forma de cada comida, los paquetes primero, las recetas y las lecciones | «✨ Crear con IA», BelIA y la habilidad `armar-cotizacion` |
| `empresas/valle-del-sol/COMO_SE_ESCRIBE.md` | Antes `quotations/seguimiento/REGLAS_DE_CORREO.md`: el seguimiento, el ángulo, el tono, la estructura y las lecciones | «✉ Generar seguimiento», BelIA y la habilidad `correos-cotizaciones-vds` |

- **Una empresa sin lo suyo escrito lee solo `LA_CASA.md`**, nunca las
  reglas de Valle del Sol (la tabla `CARPETAS` de `cerebro.ts`).
- **BelIA lee todo**, en la caché de una hora: ahora conoce la forma de cada
  comida y los paquetes cuando propone un evento o una minuta.
- **Medido antes de subir:** las reglas se movieron tal cual. Al comparar
  frase por frase las reglas viejas con lo que lee ahora cada IA, no falta
  ninguna: cambiaron solo los encabezados y cuatro frases dichas de otro
  modo (por ejemplo, «los totales ya incluyen IVA» pasó a «Todo valor, con
  IVA incluido»).
- Las lecciones se siguen escribiendo en la guía de su tarea; lo que vale
  para todas, en `LA_CASA.md`.

## 16. BelIA para todas las empresas, con su cupo (04-11-2026)

> **Estado:** en producción desde la tarde del 04-11 (Felipe: *"a
> producción"*), con la migración 183 en las dos bases antes del motor.

Felipe: *"Belia es para todos los usuarios de Eventia, solo que en las otras
empresas que se vayan creando, dale $10 de cupo inicial, nada más"*.

- **El derecho `asistente` va en todos los planes**, desde Cotiza
  (`DE_COTIZA` en `api-rest/src/auth/derechos.ts`, y la copia de la app en
  `constants/permissions.ts`), también en la prueba de 7 días. A Valle del
  Sol, que lo tenía como módulo propio, no se le cuenta dos veces.
- **El cupo es de cada empresa** (`companies.tope_asistente_usd`, migración
  183): US$ 10 al mes por defecto y 100 para Valle del Sol (la empresa 1).
  Se cambia en la base, a mano, por empresa. Al llegar al cupo, BelIA
  contesta «Vuelve el día 1, o pídele a Eventia más cupo» sin llamar a la
  IA.
- Las herramientas siguen el plan de cada empresa: sin Post-Venta no hay
  pagos ni cobranza, sin Logística no hay compras, sin Personal no hay
  personal.

## 17. Las mejoras del 04-11 en la noche (Felipe: *"vamos con todas"*; en producción)

> **Estado:** plan del 04-11 en la noche. Felipe vio la lista con el uso
> real de BelIA en producción (24 preguntas, todas suyas; US$ 1,69; 15 s de
> promedio; 0 fallos; 4 propuestas y las 4 aplicadas) y respondió *"vamos
> con todas las mejoras que propusiste, me gustaron todas"*. Van al
> laboratorio por tandas; a producción, solo con su «a producción».
> La tanda A (1 y 2), la B (3 y 4) y la C (5), en el laboratorio desde el
> 04-11 en la noche; la 6, conectada en las instrucciones de Oportunidades
> esa misma noche (Felipe: *"conéctalo tú y a producción"*). Todo en
> producción desde la noche del 04-11, con la migración 185 en las dos
> bases antes del motor. Las habilidades del chat leen también las
> lecciones aprobadas.

**Lo que entendí, mejora por mejora** (lo marcado «por defecto» lo puede
cambiar Felipe):

1. **Hablarle con el micrófono.** Un botón con el micrófono al lado de
   «Enviar». Usa el dictado del navegador (Chrome y Safari; en Firefox el
   botón no aparece), gratis y sin llaves. El audio lo procesa Google o
   Apple; Eventia no lo guarda. Lo dictado cae en el campo de texto y sale
   con «Enviar», para leerlo antes (por defecto). BelIA sigue respondiendo
   por escrito y sin sonido (*"es sin sonido esto"*).
2. **Que sepa qué cliente tienes abierto.** Hoy sabe la cotización abierta,
   pero en la ficha de un cliente (`/clients/:id`) solo le llegaba la ruta:
   tenía que buscarlo (una pregunta ahí tardó 22 s y 6 búsquedas). Desde
   ahora la ficha viaja como `cliente_id`; el motor revisa que el cliente sea
   de la empresa y le da a BelIA su nombre y sus cotizaciones más nuevas,
   como hace con las fichas al día. Recepción no abre fichas de clientes.
3. **Cambiar la fecha de una cotización no aceptada.** Con
   `proponer_cambio_de_servicios`, como las personas del evento (§14):
   solo en las no aceptadas (solicitada, enviada, en negociación), nunca a
   una fecha pasada. Se mueve el evento entero: el último día corre lo
   mismo, y los servicios siguen solos porque van por día del evento.
   Avisos en ámbar antes del «Sí, aplicar»: si choca con un evento aceptado
   (`checkConflictsWithExistingQuotations`, el mismo de «Crear evento») y,
   si la cotización trae ítems de temporada, que se revisen contra la fecha
   nueva (por defecto, BelIA no cambia esos ítems sola).
4. **«Prepárame el seguimiento de la 600».** Herramienta nueva
   `proponer_seguimiento`: una tarjeta con la cotización, el cliente y el
   buzón, y «Sí, dejar el borrador». Al aprobarla corre lo mismo que
   «✉ Generar seguimiento» (`SeguimientoConIAService.generar`): las mismas
   reglas de cuándo entra, el borrador en el hilo con el aviso ámbar, nunca
   envía, y la nota «BelIA · A pedido de …». Solo quien vende para arriba,
   y solo en la empresa con el derecho `seguimiento_con_ia`.
5. **Que aprenda de las correcciones.** Cuando la persona dice «No» a una
   tarjeta, BelIA pregunta por qué; y cuando la corrige en la conversación
   («los paseos de curso no llevan cena»), ofrece anotarlo. La lección es
   una tarjeta (`proponer_leccion`) con el texto exacto y para qué tarea
   vale (todas, armar, escribir o conversar). La aprueba administración
   (Felipe o Camila); la de otro cargo queda esperando y administración la
   ve en «¿Qué tengo que revisar hoy?». Aprobada, la leen desde la pregunta
   siguiente todas las IA de la empresa: va al final del cerebro común,
   bajo «Lo que aprendió BelIA». «¿Qué aprendiste?» las muestra y «Olvidar»
   saca una (queda anotada, no se borra). Tabla nueva `cerebro_lecciones`,
   **migración 185** (reservada el 04-11 con Facturación, que tiene la 184).
   De vez en cuando, con el OK de Felipe, las lecciones pasan a los
   archivos del cerebro, para que queden en el repo.
6. **Oportunidades con el mismo cerebro (etapa 3 del §15).** Una tarea
   nueva del cerebro, `postular`: lo común y lo del complejo, sin las guías
   de armar ni de escribir. La sesión de Oportunidades la pone en sus
   instrucciones (análisis, validación, preguntas y anexos); la cotización
   de la postulación ya lee cómo se arma, porque usa «Crear con IA».

Además, nadie más del equipo ha usado BelIA: mostrársela a Camila y a
recepción es de Felipe, no de código.

**Por tandas:** A, la 2 y la 1 (sin migración); B, la 3 y la 4 (sin
migración); C, la 5 (con la 185); la 6, con la sesión de Oportunidades.
`propuestas.service.ts` tiene 767 líneas: lo nuevo va en archivos propios
(el portero corta en 800).

## 18. BelIA, el cerebro del personal: la guía de la casa (10-11-2026)

> **Estado:** sprint 1 en el laboratorio desde el 10-11-2026 (rama `feature/belia-guia`, pruebas `c4bc5eb2`, migración 202 en la base del lab, la guía de Valle del Sol cargada ahí). Sprint 2 en el laboratorio esa noche (pruebas `7479cead`) y sprint 3 escrito después, en la misma rama.

Felipe, 10-11-2026: *"quiero que BelIA sea un cerebro para guiar a mi personal, ejemplo que pase los correos tipo, mensajes automáticos, horarios, valores, precios, cosas típicas que un chat ya debería saber"*, y *"BelIA será quien responda todo esto"*.

### Lo que decidió

1. **La guía vive en Mi empresa → «Guía de la casa»** y la edita **solo administración**. El resto del equipo no entra ahí: le pregunta a BelIA.
2. **Los precios ya no son un secreto** (*"ya ve las cotizaciones, para qué ocultar los precios? ... de los particulares y del catálogo también"*). Manda **un solo interruptor**, el de los tipos de cliente de cada cargo en Permisos por cargo (doc 22 §9): *"eso determina si puede o no puede hacer seguimiento ... eso determina todo"*.
3. **El seguimiento desde BelIA** (sprint 2) lo puede hacer cada cargo solo con las cotizaciones que ve según ese interruptor.

### Cómo quedó

- **La guía** (`api-rest/src/cerebro/guia*.ts`, tabla `guias_de_la_casa`, migración 202): una fila por empresa con sus temas en orden (`{ titulo, texto }`), hasta 40 temas y 30.000 letras. Se guarda entera con «Guardar guía» (`PUT /guia-de-la-casa`, solo administración con Mi empresa).
- **Va al cerebro común**, como las lecciones (§17): el motor la tiene en su memoria (al arrancar, cada 5 minutos y apenas se guarda) y `cerebroPara` la suma después de lo del complejo y antes de las lecciones. La leen **BelIA** y **los correos de seguimiento**; «Crear con IA» no, porque arma con el catálogo y los precios salen de ahí. La guía le dice a la IA que use el dato tal cual y que, si algo no está, lo diga en vez de suponerlo.
- **Lo que ve cada cargo**: BelIA muestra lo mismo que las pantallas (`AlcanceDeRecepcion`). Las cotizaciones de los tipos que el cargo trabaja llegan completas, con su plata; los requerimientos, de todos; las de los demás tipos ya no llegan, ni siquiera sin plata como antes (`buscar_cotizaciones` filtra como el tablero sobre hasta 1.000 filas; `ver_cotizacion` las rechaza). El calendario sigue con su excepción: todos los eventos, los de los demás tipos como agenda sin plata, para saber qué fechas están tomadas. El catálogo, con precios, ya lo veía recepción desde el doc 21.
- **La primera guía de Valle del Sol** la llena Claude con lo que ya está escrito (tarifas y temporadas, datos del complejo, reglas de los correos) y Felipe la revisa: lo que no esté escrito en ningún lado (por ejemplo, los horarios) queda para que él lo complete, nunca inventado.

### Sprint 2: el seguimiento desde BelIA (10-11-2026)

Felipe: *"si la chica esta quiere hacer un seguimiento a un correo de un cliente, pueda verlo dependiendo si el cliente lo puede ver"*, y que BelIA *"revise el correo, el hilo ... lea la cotización y sus últimos seguimientos anotados y sugiera algo coherente ... también indicar en dónde está el último correo (o seguimiento enviado)"*.

- **`ultimo_correo`** (`herramientas/ultimo-correo.ts` → `SeguimientoConIAService.ultimoCorreo` → `quotations/seguimiento/ultimo-correo.ts`): solo lee. Busca en los buzones de la casa, en el mismo orden y con la misma regla que «✉ Generar seguimiento» (`hiloDeLaCotizacion`), el hilo de la cotización y dice en qué buzón está, la fecha, quién escribió último (el cliente o la casa), el asunto y un extracto de 600 letras, más el último de la casa si el último es del cliente. Sin hilo de la cotización, el último correo con el cliente en cualquier hilo. Con el derecho `seguimiento_con_ia` y dentro de Cotizaciones.
- **El seguimiento a pedido**: `proponer_seguimiento` ya no exige que el próximo contacto haya vencido ni que sea por correo. Pedido por una persona, entra cualquier enviada o en negociación (`porQueNoEntraAPedido`), y el «Sí, dejar el borrador» corre `generar(..., { aPedido: true })`. Todo lo demás se revisa igual: el tope de calendario, el borrador que ya espera, el evento que ya pasó, el correo útil, el hilo y la revisión justo antes de dejarlo. El botón «✉ Generar seguimiento» y su lista siguen con la regla de siempre (`porQueNoEntra`).
- **Quién**: los dos, solo con las cotizaciones que el cargo ve según los tipos de cliente de Permisos por cargo. A una de un tipo que no trabaja, `ultimo_correo` no le busca nada y la tarjeta no se arma (`alProponerSeguimiento`).
- BelIA ya leía la cotización y su bitácora (`ver_cotizacion`), y el correo lo escribe la IA de «Generar seguimiento», que ahora también lee la guía de la casa (los correos tipo).

### Sprint 3: «Respóndele a este cliente» (10-11-2026)

Felipe: *"BelIA ya puede redactar un correo si la recepcionista le pide sobre un cliente sobre el cual tenga acceso"* → *"sí, ármalo en el sprint 3 y luego todo a producción"*.

- **La misma tarjeta del seguimiento, con una instrucción.** `proponer_seguimiento` recibe `instruccion` (lo que la persona quiere decirle al cliente, en sus palabras). Con ella no es un seguimiento: entra en cualquier estado, también los requerimientos, y la tarjeta la guarda en `despues.instruccion` (sin migración: el tipo sigue siendo `seguimiento`). El «Sí, dejar el borrador» corre `generar(..., { aPedido: true, instruccion })`.
- **Dónde responde** (`decidirRespuesta`, `quotations/seguimiento/hilo.ts`): a todos el último correo del hilo de la cotización, aunque sea del cliente; si no hay hilo de la cotización, el último correo del cliente en cualquier hilo de los buzones de la casa (una consulta suele llegar antes que la cotización); si no hay ninguno, correo nuevo en contacto@. Con un borrador ya en ese hilo, no escribe otro.
- **Qué escribe**: la IA de «Generar seguimiento» con las mismas reglas y la guía de la casa, más el pedido de la persona («ESTA VEZ NO ES UN SEGUIMIENTO», `contexto.ts`). Salta solo si lo pedido va contra las reglas o falta un dato que no puede inventar. No mira el tope de calendario ni si el evento ya pasó. La nota de la bitácora dice «Borrador de respuesta con IA listo…».
- **Quién**: el mismo candado de la tarjeta (`alProponerSeguimiento`): solo con cotizaciones o requerimientos de clientes que el cargo ve según Permisos por cargo.
- La pregunta a la IA salió a `preguntar.ts` para que `seguimiento.service.ts` no pase de 800 líneas.

## 19. BelIA envía las solicitadas (27-11-2026, en el laboratorio)

**El pedido.** Felipe le pidió a BelIA enviar todas las cotizaciones en
Solicitada y ella se negó: no tenía herramienta y su lista de «nunca» decía
«enviar correos». No existía envío masivo: solo el botón «Enviar cotización»
de cada ficha, que sale de `hola@eventi-app.com` por Resend. Felipe (27-11):
*"que los envíe BelIA, pero que antes me muestre un detalle de qué le dirá a
cada uno, y que salgan desde contacto@valledelsolquillon.cl no desde
hola@eventi-app"*, con la estructura de siempre (la tabla verde, Aptos 11),
el trato de la skill `correos-valle-del-sol`, en el mismo hilo del cliente y
con un mini resumen de lo hablado en la bitácora.

**Cómo queda.**
1. «Envía las solicitadas» → `proponer_envio_de_cotizaciones` (vendedor para
   arriba, sección Cotizaciones, derecho `seguimiento_con_ia`). Sin números,
   todas las cotizaciones en Solicitada que el cargo ve (no los
   requerimientos), por fecha del evento, hasta 20 por pedido, 5 a la vez.
2. Por cada una, `EnvioConBeliaService.preparar`
   (`api-rest/src/quotations/envio-belia/`): el portero del botón
   (`reparosDelPortero`: correo de destino, total y precios en cero), se
   salta con tope de calendario, busca el hilo SOLO en contacto@
   (`decidirRespuesta`: el de la cotización o el último correo del cliente;
   con un borrador ya en el hilo, se salta), la IA escribe lo de antes y lo de
   después de la tabla (`instrucciones.ts`: la estructura de la casa más el
   cerebro de «escribir»), Eventia pone la tabla verde con sus cifras
   (`tabla.ts`) y la firma real de contacto@ (`firma-de-contacto.ts`, la de
   `graph_borrador.py`; desde el §25, `firma-del-complejo.ts`), y lo deja como borrador listo, sin aviso ámbar, en el
   hilo o en un correo nuevo. La IA también puede saltarla (pidió algo que
   requiere decisión de Felipe, no calza con el hilo).
3. Una tarjeta por cotización (propuesta tipo `envio`, migración 217): para,
   copia, desde, asunto, total y el correo completo en texto. «Sí, enviar» una
   por una o «Enviar todas (N)» arriba de las tarjetas.
4. Con el «Sí»: la cotización tiene que seguir solicitada y sin cambios (la
   huella) y el borrador seguir en Outlook; se le adjunta el MISMO PDF del
   botón (`generarPdf`) y se envía con la llave de la empresa (Mail.Send). La
   bitácora dice «Cotización enviada por correo a … desde contacto@, en su
   hilo, con el PDF adjunto. Lo hablado: …» (firma BelIA a pedido de quien
   aprobó; la marca cuenta como envío para las versiones) y pasa a Enviada con
   `marcarEnviada`, lo mismo que el botón.
5. Con el «No», el borrador se bota (Elementos eliminados).

**El laboratorio nunca le escribe a un cliente**: fuera del motor de
producción el buzón es el de ensayo (felipe@) y el correo va a ese mismo
buzón; la tarjeta dice a quién habría ido.

**Lo que cambia en las reglas.** La lista de «nunca» de BelIA queda con una
excepción: las cotizaciones en Solicitada, con esta herramienta y el «Sí,
enviar». Outlook ya puede enviar y botar, pero solo lo llama este servicio (lo
cuida `outlook.spec.ts`).

## 20. BelIA envía los seguimientos (28-11-2026, en el laboratorio)

**El pedido.** Con el envío de las solicitadas ya en producción (§19, PR
#411), Felipe preguntó cómo funciona el seguimiento: hoy queda como borrador
en Outlook, en el buzón donde está el hilo, y lo envía una persona. Le dijo
*"Sí, prepáralo"* a que BelIA también los envíe, y a la pregunta de qué hacer
cuando el hilo del cliente está en otro buzón (felipe@, camila@…):
*"Siempre desde contacto@"*.

**Cómo queda.**
1. «Envía los seguimientos» → `proponer_envio_de_seguimientos` (mismos
   cargos, sección y derecho que la de §19). Sin números, las que «Requieren
   seguimiento» con la regla del tablero (`semaforo` de
   `seguimientos-pendientes.ts`), solo enviadas y en negociación que el cargo
   ve, de la más urgente a la menos, hasta 20. Con números, esas, aunque su
   próximo contacto no haya vencido (como `proponer_seguimiento`).
2. Por cada una, `SeguimientoConBeliaService.preparar`
   (`api-rest/src/quotations/envio-belia/`): en la tanda se salta lo que
   tiene el próximo contacto por llamada o WhatsApp (`porQueNoVaEnLaTanda`,
   con su porqué para la persona); también el tope de calendario, un
   borrador de «✉ Generar seguimiento» que espera, el evento pasado y el
   cliente sin correo útil. El hilo se busca **solo en contacto@**
   (`decidirHilo`): si la conversación estaba en otro buzón, va como correo
   nuevo desde contacto@. La IA escribe con las mismas reglas del botón (el
   cerebro de «escribir») más lo propio de este correo
   (`instrucciones-del-seguimiento.ts`: sale tal cual, voz de contacto@ y la
   nota corta de lo hablado), y queda listo con la firma de contacto@, sin
   aviso ámbar y sin adjunto.
3. La misma tarjeta `envio` de §19, con `clase: 'seguimiento'` dentro de la
   propuesta (sin migración): «Envío del seguimiento», el correo completo,
   «Sí, enviar» o «Enviar todas».
4. Con el «Sí»: la cotización tiene que seguir enviada o en negociación y sin
   cambios (la huella), y el borrador seguir en Outlook. Se envía y la
   bitácora anota, firmado por BelIA a pedido de quien aprobó, el envío, lo
   hablado y el próximo contacto con la regla de siempre (doc 18 §9: 14 días
   por correo; con dos seguimientos sin respuesta, una llamada en 7). El
   estado no cambia.
5. Con el «No», el borrador se bota.

El botón «✉ Generar seguimiento» y `proponer_seguimiento` siguen igual: dejan
el borrador para revisarlo en Outlook. El laboratorio nunca le escribe a un
cliente (buzón de ensayo, igual que §19). `outlook.spec.ts` cuida que solo
estos dos servicios envíen.

## 21. BelIA lee las facturas de un evento y las adjunta a un correo (01-12-2026; en producción desde el 01-12-2026, PR #456)

**El pedido.** Felipe le pidió a BelIA un correo para Santo Tomás (evento
N° 481) con sus facturas. Ella contestó que no ve facturas, ni su número ni
el PDF, y que las adjuntara a mano en Outlook. Felipe: es demasiado limitada.
Era cierto: ninguna herramienta leía la facturación (doc 19).

**Cómo queda.**
1. «¿Qué facturas tiene el evento 481?» → `facturas_del_evento`
   (`herramientas/facturas.ts`). Solo lee. Trae cada factura, boleta y nota
   de crédito o de débito del evento con su N°, fecha, total, la orden de
   compra y su estado en la cadena de anulaciones (`notas/cadena.ts`, la
   misma de «Por facturar»): vigente, rebajada, o anulada y por cuál nota.
   También lo facturado y lo que queda por facturar. Lo rechazado y los
   borradores no salen. En producción lee solo lo emitido de verdad; en
   el laboratorio, lo de ensayo (simulado o de prueba), y lo dice.
2. **Quién.** De operaciones para arriba, con «Facturar eventos» o
   «Documentos y reporte» prendido (doc 22 §7) y el derecho `facturacion`
   del plan: los mismos que ven esos documentos en la sección Facturación.
   El vendedor y recepción no la tienen. La herramienta revisa el permiso de
   nuevo al correr, y lee siempre con la empresa de la sesión
   (`FacturasDelEventoService`, `facturacion/facturas/`). Con un tipo de
   cliente apagado (doc 22 §9), tampoco.
3. **El correo con las facturas.** No es un envío nuevo: es «Respóndele a
   este cliente» (§18, sprint 3) con `adjuntar_facturas` en
   `proponer_seguimiento`. La tarjeta dice qué facturas van adjuntas; con el
   «Sí, dejar el borrador» la IA del correo recibe la lista (N°, fecha,
   monto, OC) para nombrarlas tal cual, y el motor cuelga del borrador el PDF
   de cada factura **vigente** (`adjuntos-del-borrador.ts`). Una anulada por
   su nota de crédito no va; una rebajada va, con lo que vale hoy.
4. **De dónde sale el PDF.** De la copia propia que Eventia guarda al emitir
   (`pdf_path`, balde privado, doc 19 L10): no se le pide nada a
   facturacion.cl. Si una factura todavía no tiene su copia, la tarjeta lo
   avisa, el correo la nombra igual y la persona la adjunta a mano. Nunca se
   inventa un PDF. Tope: 3 MB por archivo.
5. **Por este camino es un borrador.** Queda en Outlook con el aviso ámbar
   y lo envía una persona. Para que lo envíe BelIA con el «Sí, enviar», es
   el correo a pedido de §22.
6. El permiso se revisa dos veces: al armar la tarjeta y en el «Sí» (las
   facturas se leen de nuevo ahí: van las vigentes de ese momento).

**Lo que no hace.** Emitir, anular o rebajar: eso sigue en la sección
Facturación. Tampoco adjunta el XML ni la nota de crédito, ni facturas de un
evento a un correo de otro evento.

**Sin migración y sin cambios en la pantalla** (la tarjeta `seguimiento` ya
muestra los avisos). Pruebas: `asistente/tests/facturas.spec.ts` (otra
empresa no ve nada, sin permiso no ve nada, la anulada sale como anulada y
no se adjunta, el «Sí» revisa el permiso de nuevo).


## 22. BelIA envía un correo a pedido, con las facturas (01-12-2026; en producción desde el 01-12-2026, PR #456)

**El pedido.** Con §21 en el laboratorio, Felipe preguntó por qué BelIA no
podía enviar ese correo. Se le explicó que la lista de «nunca» solo dejaba
salir las solicitadas y los seguimientos. Felipe (01-12): *"lo que necesito
es que BelIA sea capaz de hacer esas gestiones [...] que me proponga todos
los correos que va a enviar, le digo ok, y se envíen [...] una vez que yo le
confirme y ponga enviar, o enviar todos, para que no me haga pinchar uno por
uno"*. Del buzón dijo *"desde el buzón que corresponde [...] o deja todo por
contacto, no sé"*: se mantiene lo decidido el 28-11 (§20), **siempre desde
contacto@**, hasta que él decida otra cosa.

**Cómo queda.**
1. «Mándale las facturas a Santo Tomás», «escríbele que… y envíalo» →
   `proponer_envio_de_respuesta` (`herramientas/envio.ts`): vendedor para
   arriba, sección Cotizaciones, derecho `seguimiento_con_ia`, los mismos de
   §19 y §20. Una cotización o evento por llamada, **en cualquier estado**
   (lo pide una persona que la ve; se respeta el tipo de cliente de su cargo,
   doc 22 §9). Lleva `instruccion` (lo que quiere decirle) y, si se piden,
   `adjuntar_facturas`.
2. `RespuestaConBeliaService.preparar` (`quotations/envio-belia/`): el hilo
   SOLO en contacto@ y solo el de la cotización (`hiloDeLaCotizacion`); si
   no hay, correo nuevo desde contacto@, nunca otro hilo del cliente (en la
   prueba del laboratorio, el «último correo del cliente» era un aviso
   automático de Eventia y la IA se negó, con razón); la IA escribe
   lo pedido con las reglas de la casa (`instrucciones-de-la-respuesta.ts`:
   no es un seguimiento, no insiste en vender) y queda listo con la firma de
   contacto@, sin aviso ámbar.
3. **Las facturas.** Solo si el cargo ve la facturación (el mismo permiso de
   §21; quien vende puede enviar el correo, pero no adjuntarlas). Van las
   vigentes; la IA recibe la lista para nombrarlas tal cual. Si una vigente
   no tiene su PDF guardado, **no se prepara** y se dice cuál: el correo
   diría «adjunta» sin el archivo.
4. La misma tarjeta `envio` de §19, con `clase: 'respuesta'` (sin
   migración): «Envío de un correo», para, desde, asunto, **Adjunto**
   («Factura N° 386 ($2.805.800)» o «Sin adjuntos») y el correo completo.
   «Sí, enviar» una por una o «Enviar todas (N)».
5. Con el «Sí»: la cotización sin cambios (la huella) y el borrador todavía
   en Outlook; el permiso de facturación se revisa de nuevo y las facturas
   vigentes tienen que ser las mismas de la tarjeta (si cambiaron, no sale y
   se pide de nuevo). Se cuelgan los PDF y se envía; si un PDF no se puede
   colgar, el correo no sale. La bitácora anota, firmado por BelIA a pedido
   de quien aprobó: a quién, desde dónde, qué facturas y qué se le dijo. Sin
   próximo contacto y sin cambiar el estado.
6. Con el «No», el borrador se bota.

**El laboratorio nunca le escribe a un cliente**: va al buzón de ensayo
(felipe@) y la tarjeta dice a quién habría ido, igual que §19.

**Lo que cambia en las reglas.** Los correos que pueden salir son tres: las
solicitadas (§19), los seguimientos (§20) y este. `outlook.spec.ts` cuida que
solo esos tres servicios envíen. `proponer_seguimiento` sigue dejando el
borrador en Outlook para quien prefiera revisarlo allá (§21).

**Decidido después (§23):** el correo sale del buzón donde está el hilo, y
desde uno personal queda como borrador.

**Cambia la pantalla** (la tarjeta, `PropuestaDeBelia.tsx`): a producción va
el motor y después la vitrina. Pruebas: `respuesta-con-belia.spec.ts` y
`asistente/tests/facturas.spec.ts`.

## 23. De qué buzón salen los correos de BelIA (01-12-2026; en producción desde el 01-12-2026, PR #459)

**El pedido.** Con §22 en producción (PR #456), Felipe: *"que salga del
buzón donde está el hilo, yo creo"*. Se le planteó el riesgo de que alguien
enviara a nombre de otro (Camila desde felipe@). Felipe: *"tal vez lo mejor
es que si es del buzón personal de alguien, lo deje en borrador y si es de
contacto se envíe"*, y con reservas@ y recepcion@ como compartidos y la
regla para el correo a pedido y los seguimientos: *"me parece bien, vamos"*.
Esto reemplaza el «siempre desde contacto@» del 28-11 (§20) para esos dos.

**La regla** (`quotations/envio-belia/buzones.ts`):

| Dónde está el hilo de la cotización | Qué hace el «Sí» |
|---|---|
| contacto@, reservas@ o recepcion@ (compartidos) | Lo envía desde ese buzón, en el hilo, con su firma |
| felipe@ o camila@ (personales) | Lo deja como borrador ahí, en el hilo, con el aviso ámbar; lo envía su dueño desde Outlook |
| No hay hilo | Lo envía desde contacto@, como correo nuevo |

- El hilo se busca en los cinco buzones de la casa, en su orden de siempre
  (`BUZONES_DE_LA_CASA`), y se queda con el primero que tenga el de la
  cotización (`hiloDeLaCotizacion`), como «✉ Generar seguimiento».
- Un buzón que no está entre los compartidos es personal, también uno que se
  agregue mañana: nunca envía. El «Sí» lo revisa de nuevo con el buzón, no
  solo con lo que diga la propuesta guardada.
- La tarjeta dice «Desde» en negrita, «· queda como borrador» en ámbar, el
  aviso y el botón «Sí, dejar el borrador». «Enviar todas» envía las de los
  compartidos y deja como borrador las de los personales.
- La IA escribe siempre como Valle del Sol, en plural, también en felipe@
  (desde el 02-01-2027, doc 18 §14). Las firmas de reservas@ y recepcion@ se copiaron de
  «Borradores de correo/herramientas/firmas» (`firma-de-reservas.ts`,
  `firma-de-recepcion.ts`; desde el §25, una sola: `firma-del-complejo.ts`).
- El seguimiento que queda como borrador se registra como los del botón: al
  salir, Eventia anota el envío y el próximo contacto (doc 18 §9). El correo
  a pedido que queda como borrador se anota en la bitácora al dejarlo.
- Las solicitadas (§19) siguen siempre desde contacto@.
- En el laboratorio todo va al buzón de ensayo y se envía, como antes.

Sin migración. Pruebas: `respuesta-con-belia.spec.ts` y
`seguimiento-con-belia.spec.ts` (compartido envía, personal deja borrador y
nunca envía, sin hilo desde contacto@).

## 24. El PDF que falta, las firmas personales y el dueño que envía (02-12-2026; en producción desde el 02-12-2026, PR #462)

**El pedido.** Con §23 en producción (PR #459) se le propusieron tres
mejoras y Felipe dijo *"me gustan los 3"*.

1. **El PDF que falta se pide solo.** Si una factura vigente todavía no
   tiene su copia en Eventia, BelIA se la pide a facturacion.cl en ese
   momento, igual que «Pedir PDF» de la lista de Facturación
   (`NotasService.pedirPdf`), y queda guardada en el balde y en Documentos
   del evento (`guardarCopiaDelPdf`). Si facturacion.cl todavía no la tiene,
   no se prepara el correo y BelIA dice cuál falta: nunca se inventa
   (`FacturasDelEventoService.pedirLaCopia`).
2. **Los borradores de los buzones personales llevan la firma de su
   dueño.** felipe@ y camila@ se copiaron de «Borradores de
   correo/herramientas/firmas» (`firma-de-felipe.ts`, `firma-de-camila.ts`;
   el logo de Camila venía de 1732 px y se muestra a 168: se achicó a 336 px,
   de 1,6 MB a 130 KB). `OutlookDeLaCasa.borradorDeSeguimiento` recibe la
   firma opcional; el botón «✉ Generar seguimiento» sigue sin ella.
3. **El dueño de un buzón personal envía desde el suyo.** Es dueño quien
   entra a Eventia con ese mismo correo (felipe@ y camila@ entran así), sin
   otra configuración (`puedeEnviarDesde`). Si Felipe pide un correo cuyo
   hilo está en felipe@, la tarjeta dice «Sí, enviar» y sale desde ahí con su
   firma; si lo pide Camila, queda como borrador para Felipe, como en §23. El
   «Sí» lo revisa de nuevo con el correo de quien aprueba.

Sin migración y sin cambios en la pantalla. Pruebas:
`asistente/tests/facturas.spec.ts` (el PDF pedido a facturacion.cl, y el que
no llega), `respuesta-con-belia.spec.ts` (la firma en el borrador, el dueño
que envía, otra persona que no).

## 25. La firma nueva del complejo en los tres buzones compartidos (02-12-2026; en producción desde el 02-12-2026, PR #468; reemplazada por la de Outlook en el §25.1)

**El pedido.** El 02-12-2026 Felipe envió con BelIA la factura N° 412 desde
contacto@ y pidió que la firma del complejo mantenga sus datos pero con el
diseño de la suya y la de Camila. Aprobó la maqueta en el chat gerente
(*"Sí, déjala"*): el logo con «Naturaleza, descanso y momentos
inolvidables», la línea naranja vertical, «Complejo Turístico Valle del
Sol», «CONTACTO» en naranja, «Complejo turístico · Restaurante · Eventos»,
+56 9 7670 5424, www.valledelsolquillon.cl, la dirección de Los Guindos 467,
los íconos de Facebook, Instagram y WhatsApp con «Conéctate con nosotros» y
la despedida «Afectuosamente,».

**Qué cambió.**
- Una sola firma para contacto@, reservas@ y recepcion@:
  `envio-belia/firma-del-complejo.ts` (`FIRMA_DEL_COMPLEJO`), copiada tal
  cual de «Borradores de correo/herramientas/firmas/contacto.json» (reservas y
  recepcion son idénticos; las de antes quedaron en `firmas_antes_2026-12-02/`).
  Salen `firma-de-contacto.ts`, `firma-de-reservas.ts` y
  `firma-de-recepcion.ts`. `buzones.ts` apunta los tres a la misma, y
  también un buzón sin firma guardada. Las personales (felipe@, camila@) no
  cambian.
- 7 imágenes en línea (logo e íconos), cada una con el `contentId` que el
  html pide como `cid:`; ninguna sobra. Pesa unos 126 KB (antes, 23 KB con
  una imagen).
- El envío por Microsoft Graph no cambia: `borradorParaEnviar` y
  `borradorDeSeguimiento` pegan el html y suben cada imagen con su propio
  `POST …/attachments` (`isInline` y `contentId`, hasta 3 MB por llamada).
  Son 7 llamadas en vez de 1. El PDF va en su propia llamada, así que su
  límite es el mismo de antes.

**Qué correos la llevan.**
- «Envía las solicitadas» (§19): sí, siempre desde contacto@.
- «Envía los seguimientos» (§20) y el correo a pedido (§22): sí, cuando el
  hilo está en un compartido o no hay hilo (sale de contacto@).
- Los borradores de los buzones personales (§24): no, llevan la de su dueño.
- El botón «Enviar cotización» (sale de hola@eventi-app.com por Resend) y
  «✉ Generar seguimiento» (borrador sin firma, la pone Outlook): no.
- Los borradores de `graph_borrador.py` (fuera de Eventia) ya la usaban
  desde la carpeta de firmas.

Sin migración y sin cambios en la pantalla. Prueba:
`quotations/tests/unit/envio-belia/firma-del-complejo.spec.ts` (los tres
buzones con «Complejo Turístico Valle del Sol», «CONTACTO», el teléfono y
las 7 imágenes, cada `cid:` con la suya).

### 25.1 La firma, igual a la de Outlook (03-12-2026; en el laboratorio)

Con el §25 en producción, Felipe mostró la firma que contacto@ tiene en
Outlook y no calzaba con la que se copió de `contacto.json`: Outlook dice
«EVENTOS | ALOJAMIENTOS | PASEOS», «Valle del Sol Quillón» y el
+56 9 4058 8585; el archivo decía «CONTACTO» y el +56 9 7670 5424. Felipe:
*"igualala a mi outlook"*.

- `firma-del-complejo.ts` ahora es la firma de Outlook, copiada tal cual de
  un correo que contacto@ envió a mano desde Outlook (17-11-2026, el bloque
  `ms-outlook-mobile-signature`), con su despedida «Con afecto,» y sus 7
  imágenes en línea (unos 95 KB en base64). Sigue siendo una sola para
  contacto@, reservas@ y recepcion@.
- Microsoft Graph no deja leer ni cambiar la firma guardada en Outlook: si
  cambia ahí, se vuelve a copiar de un correo enviado desde contacto@.
- `contacto.json` de la carpeta de borradores sigue con la versión
  «CONTACTO» (la usa `graph_borrador.py`); no se tocó.

Sin migración y sin cambios en la pantalla. Pruebas:
`firma-del-complejo.spec.ts` (los textos de Outlook, el teléfono
+56 9 4058 8585, ninguno con el 7670 5424 y las 7 imágenes) y
`respuesta-con-belia.spec.ts`.

## 26. La revisión antes del envío en las tarjetas (08-12-2026, en producción desde el 08-12-2026, PR #487)

Felipe, 08-12-2026: que antes del envío masivo corra una revisión por si
falta algo grave. Las reglas viven en el doc 13 §«La revisión de lo que
lleva»; acá, lo que cambia en BelIA. Maqueta aprobada: *"Sirve, al lab"*.

- `EnvioConBeliaService.preparar` revisa después del portero y antes de
  pagar la IA. Con algo grave no escribe el correo: devuelve la saltada
  con `frenada: { graves, avisos }`.
- `EnvioDesdeElChat` guarda la frenada como propuesta `envio` sin correo
  y la tarjeta trae `frenada` en vez de `envio`. Es **roja**
  (`EnvioFrenado.tsx`, con la pieza `RevisionAntesDelEnvio`): lo grave,
  los avisos, «Abrir en el cotizador», «No» y «Revisado, sale igual» con
  el motivo obligatorio. No tiene «Sí, enviar», y aplicarla por la API da
  409.
- «Revisado, sale igual» → `POST /asistente/propuestas/:id/sale-igual`
  `{ motivo }` (`AsistenteController.saleIgual` → `EnvioDesdeElChat.saleIgual`, que revisa que sea de quien la pidió y que siga esperando):
  la nota va a la bitácora con el nombre de quien lo escribió, BelIA
  escribe el correo y la tarjeta roja cambia por la de siempre, con lo
  grave entre sus avisos.
- Los avisos de una lista salen en la tarjeta en ámbar, con «Revisión:»
  adelante.
- **«Enviar todas» no incluye las frenadas** ni las cuenta.
- La herramienta `proponer_envio_de_cotizaciones` devuelve aparte
  `frenadas_por_la_revision` (N°, cliente, lo grave), para que BelIA lo
  diga en una línea cada una.

Sin migración. Pruebas: `revision-del-servicio.spec.ts` (las reglas, con
la C-833) y `revision-del-envio.service.spec.ts` («sale igual»).


## 27. BelIA lee el comprobante de un pago (10-12-2026; EN EL LABORATORIO, no en producción)

Felipe aprobó la maqueta el 10-12-2026, junto con la varita «Ordenar
pagos» (doc 14 §Ordenar pagos). Rama `feature/varita-ordenar-pagos`.

**En «Registrar pago»** (Post-Venta, `FormularioDeRegistro`): al elegir un
JPG, PNG, WebP o PDF de hasta 5 MB, la pantalla lo manda a `POST
/payments/comprobantes/leer?quotationId=` (multipart `file`; operaciones y
el administrador, con el permiso `postventa`) y BelIA lo lee con Haiku:

- el **monto** (entero, positivo), la **fecha** del pago (AAAA-MM-DD,
  tal como la imprime el comprobante, la fecha local de Chile; nunca una
  del futuro) y el **medio** (uno de los cinco de la casa o ninguno);
- si no es un comprobante de pago, lo dice en `avisos` y **no propone
  nada**.

Los campos se llenan **marcados como propuestos**: el chip «BelIA lo
leyó», el borde de color de BelIA y la línea «Revisa y corrige si hace
falta: nada se guarda hasta que confirmes.» (regla 3: la IA propone, la
persona aprueba). **No pisa** un campo que la persona ya escribió a mano;
editar uno propuesto le saca la marca. Si el monto leído supera el saldo,
un aviso ámbar, **sin recortarlo**. Si la IA falla o no tiene llave, un
Toast suave: «No pude leer el comprobante; llena los datos a mano».

**En la varita** la misma lectura solo revisa: compara monto y fecha con lo
cargado (doc 14 §Ordenar pagos), hasta 12 por apretón, con la caché
`lecturas_de_comprobantes` (migración 240). La lectura de «Registrar pago»
no escribe en la caché: el archivo todavía no está subido.

**El gasto** se anota en `uso_de_ia` con la función `leer_comprobante`
(`UsoDeIaService`), como las lecturas hermanas; unos US$0,002 por
comprobante. **No usa el cupo de BelIA**: ese tope es solo de la
ventanilla de chat (§7).

| Pieza | Archivo |
|---|---|
| La lectura, pura | `api-rest/src/payments/comprobantes/leer-comprobante.ts` (`ESQUEMA_DEL_COMPROBANTE`, `lecturaDelComprobante`, `rutaDelComprobante`) |
| El servicio | `api-rest/src/payments/comprobantes/leer-comprobante.service.ts` |
| La pantalla | `frontend/src/hooks/useLeerComprobante.ts`, `frontend/src/pages/postventa/lecturaDelComprobante.ts` (la mezcla, pura) y `FormularioDeRegistro.tsx` |
| Pruebas | `payments/tests/leer-comprobante.spec.ts`; `frontend/src/pages/postventa/lecturaDelComprobante.test.ts` |

### 27.1 El comprobante primero (Felipe, 11-12-2026; EN EL LABORATORIO)

Felipe: *«para seguir bien el flujo lógico de cuando uno carga un pago, que
primero se suba el comprobante y mientras BelIA lee los comprobantes, que se
achure todo y (…) evitemos el error humano y lea sola automáticamente el
comprobante, se carguen los datos y dé la chance, después de que se cargan,
de que se puedan corregir»*. Rama `feature/comprobante-primero`.

Antes (medido ese día): el comprobante iba cuarto, después de monto, fecha
y medio; la lectura ya partía sola al elegirlo, pero mientras leía se podía
escribir (lo tipeado no se pisaba) y no había tiempo máximo.

Ahora, solo en **«Registrar pago»** (donde BelIA lee):

- El **comprobante va arriba**, antes de monto, fecha y medio.
- Al adjuntarlo BelIA lo lee sola, sin botón, y el resto del formulario
  (monto, fecha, medio, notas, la pregunta de lo que sobra) queda
  **achurado** dentro de un `fieldset` desactivado, con «BelIA está
  leyendo el comprobante: espera un momento, los datos se cargan solos.»;
  «Registrar» espera.
- Se **suelta siempre**: al terminar (lo leído queda cargado, con su chip,
  y todo se corrige a mano), al fallar (Toast), si no es un comprobante o no
  encontró nada («BelIA no encontró monto, fecha ni medio: llénalos a
  mano.») y a los **15 s** (`MAXIMO_DE_LECTURA_MS`; «BelIA tardó demasiado»,
  y la respuesta tardía ya no cuenta).
- Efectivo sigue sin exigir comprobante: sin adjuntar, nada se bloquea.

**Registrar y Editar reembolso** (mismo `FormularioDeRegistro`, en rojo)
siguen en su orden: ahí BelIA no lee y no hay nada que esperar. Si Felipe lo
quiere homogéneo, es una línea (`primero`).

Pruebas: `frontend/src/pages/postventa/FormularioDeRegistro.test.tsx`
(«El comprobante primero»: orden, bloqueado mientras lee, suelto al terminar,
al fallar, sin comprobante y por tiempo, lo leído se corrige, efectivo sin
adjuntar).
### 27.2 El voucher de tarjeta con propina (Felipe, 11 y 14-12-2026; EN PRODUCCIÓN desde el 14-12-2026, PR #513)

> Rama `feature/voucher-y-varita`; **migración 245** (se corre a mano,
> antes del motor). Felipe: *«los pagos con tarjeta a veces llevan propina,
> a veces no (…) BelIA debe ser capaz de distinguir la propina del total o
> del saldo nuestro cuando sea pago con tarjeta, débito o crédito»*.

- **Qué lee.** En un voucher de tarjeta BelIA lee el **consumo** (lo
  comprado sin propina), la **propina** (0 si no trae), el **total**
  cobrado y si fue **débito o crédito** (`ESQUEMA_DEL_COMPROBANTE`,
  `voucherDelComprobante` en `leer-comprobante.ts`).
- **La propina no entra al pago** (Felipe, 14-12-2026: *«una parte que es
  propina y una parte que es la cuota (…) que la propina no entre (…) en el
  registro de pago»*). En «Monto» va solo la cuota; el medio queda
  «Tarjeta». La propina no es pago, ni sobrante, ni reembolso o adicional,
  y no se conecta con el módulo de propinas: *«no es necesario anotar en
  ninguna parte»*. Una línea azul dice cuánto se descontó
  (`LineaDelVoucher.tsx`); sin propina no hay línea.
- **Cuadra, se descuenta o se pide a mano.** Cuota + propina tiene que dar
  el total. Si BelIA leyó el total como cuota, o no leyó la cuota pero sí
  la propina, el motor resta: total − propina. Si no cuadra de otra forma,
  no propone monto y pide en ámbar la cuota a mano. Reemplaza el «BelIA
  nunca corrige sola» del 11-12, que dejaba el monto con la propina.
- **La varita compara con el consumo.** La caché `lecturas_de_comprobantes`
  guarda además `propina`, `total` y `tarjeta` (245). Una lectura
  «Tarjeta» con la propina vacía es de antes de la 245 (su monto pudo ser
  el total con propina): la varita la vuelve a leer. En las nuevas la
  propina nunca queda vacía (0 si no se leyó).
- **El efectivo** sigue sin comprobante. Una transferencia no trae voucher
  aunque la IA invente una propina.
- **Pruebas.** Motor: `leer-comprobante.spec.ts` (con y sin propina, no
  cuadra, no separa, transferencia) y `ordenar-pagos.servicio.spec.ts`
  (la caché vieja se relee, la nueva no). Pantalla:
  `FormularioDeRegistro.test.tsx` («Voucher de tarjeta con propina»). Los
  vouchers de prueba son inventados (comercio y tarjeta de prueba, ****
  0000); no hay datos de ninguna tarjeta real en el repo.

## 28. «En el hilo»: el correo a pedido en el último hilo con el cliente (10-12-2026; rama `fix/belia-hilo-del-cliente`, sin fusionar)

**Lo que pasó.** El 10-12-2026, en producción, Felipe le pidió a BelIA que
enviara la factura N° 416 al cliente de la cotización 500 «en el hilo de
correos». Salió como correo nuevo desde contacto@: el hilo real estaba en
felipe@ con el asunto «Detalle PGP 2026 OT Caldera, hospedajes y
colaciones», y `hiloDeLaCotizacion` solo reconoce un hilo cuyo asunto nombra
el N° o dice «cotiz/presupuesto». La regla del §22 («nunca otro hilo del
cliente») se cumplió al pie de la letra contra lo que la persona pidió.

**Cómo queda.**
1. `proponer_envio_de_respuesta` tiene un parámetro nuevo, `en_el_hilo`, que
   el modelo pone **solo si la persona dijo expresamente «en el hilo»**
   (`herramientas/envio.ts`, `instrucciones.ts`). Viaja por
   `EnvioDesdeElChat.proponerRespuesta` hasta
   `RespuestaConBeliaService.preparar` (`enElHilo`).
2. Primero se busca, como siempre, el hilo de la cotización en los cinco
   buzones. Si no está y se pidió «en el hilo», con los mismos mensajes ya
   leídos (sin otra búsqueda en Outlook) corre `decidirRespuesta` de
   `seguimiento/hilo.ts`: el hilo del correo más reciente del cliente, en
   cualquier buzón. Los avisos de Eventia (`@eventi-app.com`) no cuentan como
   correo del cliente (lo que frenó la prueba del laboratorio en el §22).
3. La tarjeta muestra, antes del «Sí, enviar», «Desde» con el buzón,
   «Asunto» con el de ese hilo y el aviso ámbar «No hay hilo de esta
   cotización: va en el último hilo con el cliente, «asunto», en buzón.». La
   propuesta guarda `hilo_del_cliente: true`. **Sin cambios en la pantalla**:
   el aviso va en `avisos`, que la tarjeta ya pinta.
4. Si se pidió «en el hilo» y no hay ningún correo del cliente, va como
   correo nuevo desde contacto@ y la tarjeta lo dice: «No encontré un hilo
   con este cliente: va como correo nuevo.» (`sin_hilo_con_el_cliente`).
5. **Sin el pedido, todo igual que antes**: solo el hilo de la cotización, y
   si no, correo nuevo.
6. Siguen las reglas del §23 y §24: si ese hilo está en un buzón personal
   (felipe@, camila@), el «Sí» lo deja como borrador ahí, salvo que lo
   apruebe su dueño; y si el hilo ya tiene un borrador, no se escribe otro.
7. La bitácora dice la verdad: «en el hilo «asunto» (el último con el
   cliente; no es el de la cotización)», distinto de «en su hilo» y de
   «(correo nuevo)».

Sin migración. Pruebas: `respuesta-con-belia.spec.ts` (con pedido va en el
último hilo del cliente; sin pedido, correo nuevo; en felipe@ queda
borrador; con borrador no escribe otro; sin hilo avisa; el aviso de Eventia
no cuenta; la nota de la bitácora), `elegibles-y-hilo.spec.ts`
(`decidirRespuesta` para la 500) y `asistente/tests/facturas.spec.ts` (el
parámetro llega al servicio y la tarjeta trae los avisos).
