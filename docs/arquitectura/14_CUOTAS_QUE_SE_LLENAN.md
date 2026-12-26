# 14 · Cuotas que se llenan: el plan mantiene su forma

> **Estado: EN PRODUCCIÓN desde el 08-10-2026** (validado por Felipe en
> el laboratorio: "vamos a producción"). Migración 118 aplicada en el
> laboratorio (07-10) y en producción (08-10, antes del motor). Queda
> revisar una a una las cotizaciones viejas con cuotas partidas,
> partiendo por la 506.
>
> **28-10-2026 · Editar el plan** (sección propia más abajo; Felipe: «ok
> hazlo los 4»): «Editar plan de pagos» en Post-Venta, el plan parte con
> el abono de Mi empresa, no se acepta sin plan y Post-Venta muestra los
> eventos sin cuotas; al aprobar el laboratorio agregó que después del
> primer pago el plan ya no se edita. **EN PRODUCCIÓN desde el 28-10-2026**
> (Felipe: «a producción»), sin migración.
>
> **10-12-2026 · Ordenar pagos: la varita** (sección propia más abajo;
> Felipe aprobó la maqueta ese día): un botón en la cabecera del plan
> de Post-Venta que, con pagos registrados, deja una cuota por cada pago
> real y después el saldo de cada cuota por cobrar. **EN PRODUCCIÓN desde
> el 11-12-2026, PR #500** (migración 240).
> La fila de cada pago lleva solo el monto, la fecha y el chip (Felipe,
> 11-12-2026, tras el 353 real): la transferencia entera y lo cargado
> quedan en «Lo que dicen los comprobantes».
>
> **10-12-2026 · La varita y lo que sobra (caso 353)**: el comprobante
> manda (un pago cargado por otro monto queda en lo que dice su
> comprobante) y, si los comprobantes suman más que el evento, las cuotas
> no pasan del total y la varita pregunta «¿Se devuelve al cliente o se
> cobró un adicional?». **EN PRODUCCIÓN desde el 11-12-2026, PR #500**
> (migración 241). Ver
> «Pagaron de más» en la sección de la varita.
>
> **11-12-2026 · Lo que sobra al registrar un pago (caso 353, sprint 2)**:
> «Registrar pago», a mano o con lo que leyó BelIA, anota lo que llegó al
> banco aunque pase el saldo (también con el evento ya pagado) y pregunta
> lo mismo que la varita. **EN PRODUCCIÓN desde el 11-12-2026, PR #500**
> (migraciones 242 y 244). Ver
> «Pagaron de más», punto 8.
>
> Reemplaza la regla 2 ("cuadratura de la cuota", 20-07), las reglas 5 y
> 6 (rectificar no derrama; borrar no toca otras cuotas) y la regla 16
> ("si baja el total, desde la última") del mapa
> `mapa/03_PAGOS_REEMBOLSOS_Y_PORTAL.md`.

## Por qué

**07-10-2026, cotización 506 (Manantial de vida).** Felipe: *"ajusté la
cantidad de personas y el calendario de pagos se volvió loco"*. Medido:
una cuota de $1.125.000 quedó partida en tres filas por dos abonos
parciales, y al bajar las personas la última cuota quedó en **$0**.
Felipe: *"¿no será más simple que las cuotas queden estáticas y que se
vaya rellenando la cuota a medida que se van pagando…? Creo que la regla
es la que está mal."*

**Primer intento (07-10, laboratorio): repartir "según lo que le falta a
cada cuota".** Lo probó con Linde (cotización 456 del laboratorio): 4
cuotas de $1.590.750, abono de $1.000.000, el total baja a $3.801.000.
Quedó 1.308.539 / 830.821 / 830.820 / 830.820. Felipe: *"no me cuadra…
debieron quedar todas 950.250 y quedar totalmente pagada la primera y
parcialmente la segunda"*. De ahí la regla definitiva: **el plan mantiene
su forma.**

## La regla (aprobada por Felipe, 07/08-10-2026)

1. **Lo pagado llena las cuotas desde la primera.** Qué cuotas están
   pagadas depende SOLO de cuánto se ha pagado en total, no del orden de
   los pagos ni de a qué cuota se registraron.
2. **Si cambia el total, las cuotas cambian en proporción a su monto**:
   si eran iguales, siguen iguales.
   - **Baja** → todas las cuotas, también las pagadas ("forma completa").
     Lo que una cuota pagada deja de necesitar pasa a la siguiente.
   - **Sube** → solo las cuotas por pagar que **no han vencido**
     (opción B: lo nuevo nunca nace vencido; los cambios de personas
     llegan cerca del evento). Sin ninguna, nace una cuota nueva.
3. **Después de cualquier cambio, lo pagado se vuelve a repartir desde la
   primera.**

Como todo se recalcula desde cero, la regla **se corrige sola**: si algo
queda a medias (dos personas a la vez, un corte), el siguiente cambio lo
deja cuadrado.

## Los casos borde (aprobados por Felipe, 08-10-2026; el 21 salió de su QA en el laboratorio)

| # | Caso | Cómo queda |
|---|---|---|
| | **Baja el total** | |
| 1 | Hay una cuota a medio pagar (Linde) | Todas bajan parejo ($950.250 c/u); la 1 queda pagada y la 2 con $49.750 |
| 2 | Hay cuotas ya pagadas | También bajan ("forma completa") y lo que les sobra pasa a la siguiente |
| 3 | Hay cuotas vencidas | También bajan: favorece al cliente |
| 4 | Baja por debajo de lo ya pagado | Todas quedan pagadas y la diferencia es reembolso. Nunca queda una cuota en $0 |
| | **Sube el total** | |
| 5 | Regla general | Crecen solo las cuotas por pagar que no han vencido, parejas entre ellas (opción B) |
| 6 | Ya no queda ninguna cuota que venga | Nace una cuota nueva; vence 7 días después del evento (como siempre) |
| 7 | Hay un reembolso pendiente | Primero se descuenta del reembolso (tarea #42) |
| 8 | Una cuota pagada | Nunca vuelve a deber |
| 9 | Baja de lo pagado y después vuelve a subir | El plan no recupera su forma: la subida va a una cuota nueva |
| | **Pagos** | |
| 10 | Registrar un pago | Llena desde la primera cuota y lo que sobra pasa a la siguiente, sin importar la fecha del pago |
| 11 | Un pago queda repartido en dos cuotas | Se ve, se corrige y se borra como uno solo (migración 118: `pago_grupo`) |
| 12 | Borrar un pago | Se reparte de nuevo desde la primera: se abre la ÚLTIMA cuota que estaba cubierta |
| 13 | Corregir un pago a un monto mayor | Se reparte solo; ya no hay que borrarlo y registrarlo de nuevo. Tope: lo que falta pagar del evento |
| | **Fechas, cobranza y portal** | |
| 14 | Una cuota que vence hoy | Sigue pendiente hasta la medianoche de Chile (ver "El reloj de la noche") |
| 15 | Correos de cobro | Cobran siempre lo que falta (el saldo). Una cuota que se reabre queda en rojo, sin correo extra (salen solo en 3 fechas fijas) |
| 16 | "Ya transferí" en el portal | El cliente paga la próxima cuota, hasta el saldo del evento; al confirmarlo, se reparte desde la primera aunque el plan haya cambiado |
| | **Otros** | |
| 17 | Redondeo | Lo que sobra al repartir va a la primera cuota (igual que el editor del plan, `repartirEnCuotas`) |
| 18 | Reembolso ya devuelto | No se cuenta como pagado: la rebaja solo descuenta lo que cabe en el saldo |
| 19 | Dos personas a la vez, o un corte a la mitad | El siguiente guardado lo deja cuadrado |
| 20 | Cotizaciones viejas con cuotas partidas | Funcionan, pero se ven partidas hasta revisarlas una a una |
| 21 | Suben las personas con una cuota pagada y después se borra ese pago | La cuota que estaba pagada no creció (caso 8) y queda chica; borrar el pago no vuelve a emparejar el plan, y un cambio de total posterior conserva esa forma. Visto en el QA de Felipe (lab, cot. 454, 08-10-2026): $675.000 → $168.750 frente a $443.750 en las demás. Felipe: correcto, "es difícil que ocurra"; no se agrega un botón de "repartir parejo" |

**Caso extra, medido al construir (08-10-2026): cuotas "pagadas por
fuera".** 40 cuotas están marcadas pagadas con una fecha de pago escrita
por una carga de datos (`paid_date`, que Eventia nunca escribe) y
**ningún pago registrado**. **Ninguna es de Valle del Sol**: todas son
de la empresa 52, *Vivo Corriendo SpA* (9 en cotizaciones aceptadas, 29
realizadas, 2 canceladas; clientes de ejemplo como "Forestal Nahuel" o
"Banco del Sur"), igual en producción que en el laboratorio. Recalcular
desde los pagos las habría reabierto. La regla las reconoce (pagada +
`paid_date` + sin registros) y **no las toca nunca**: no se escalan, no
reciben pagos y su monto no entra en lo que se reparte. Para Valle del
Sol no se activa nunca (Felipe, 08-10: en el laboratorio "puede no tener
mucho sentido").

**Una cuota que pierde sus pagos no queda «por fuera» (caso 407, CCU,
11-12-2026).** Felipe borró el único pago de la cuota 1 para cargarlo de
nuevo. Esa cuota tenía un `paid_date` de una carga de datos y quedó
pagada, con la fecha y sin pagos: igual que una por fuera, así que el
llenado no la reabrió, y el pago registrado otra vez entró entero a la
cuota 2 (el evento habría mostrado la cuota 1 más el pago: doble). Desde
ese día, **toda cuota de la que sale un pago suelta su `paid_date`**
(borrar, rectificar, la varita, el propio llenado): el llenado la ve viva
y le pone su estado. Las por fuera de verdad nunca tuvieron pagos y no
cambian. Va en las dos escrituras que sacan pagos de una cuota,
`PaymentsRepository.moverPieza` y `removeTransactionsByIds`
(`soltarFechaDePago`), para que ningún camino lo olvide; sin migración.
Medido en producción ese día (empresa 1): 7 cuotas pagadas con
`paid_date`, en 6 eventos; todas con pagos salvo la 407, que se corrigió
a mano. Rama `feature/cuota-reabre-al-borrar-pago`, **EN EL LABORATORIO,
no en producción**. Prueba: `cuota-reabre-al-borrar-pago.servicio.spec.ts`.

## Al anular, lo pagado es el 100% (Felipe, 22-10-2026)

*"Cuando un evento se anule, debemos generar una regla de dejar todo como
está (asumir que eso es el 100%, ya sea que tenga cuotas semi pagadas) y
generar el reembolso o no"*; *"lo pagado es el 100%"*.

Al pasar un evento de **aceptada** a **cancelada**, el plan se cierra en lo
que ya se pagó:

- una cuota pagada queda igual;
- una cuota a medio pagar queda en lo abonado, pagada;
- una cuota sin abonos se borra, y las que quedan se renumeran;
- las «pagadas por fuera» no se tocan, como en el resto de este documento.

Así no queda nada por cobrar: no sale cobranza, no aparece «Vencido» y la
ficha del cliente no muestra deuda. La cotización no cambia: total, ítems y
PDF quedan como estaban, así que en un anulado las cuotas suman lo pagado y
no el total. El reembolso sigue siendo la pregunta de siempre al anular
(«¿Se reembolsan?»): sí → nace el reembolso; no → la plata se queda.

Construido en `api-rest/src/payments/plan-al-anular.ts` (`planAlAnular`, con
su prueba), `PaymentsService.cerrarPlanAlAnular` y el paso final de
`QuotationsService.update`. Si cerrar el plan falla, la anulación queda igual
y el error va al registro. Los anulados de antes de la regla (465, 412, 545 y
479) se ordenan a mano, uno a uno y con respaldo.

## Editar el plan (Felipe, 28-10-2026)

**Por qué. Cotización 703, 27-10-2026.** Camila la aceptó y el editor le
propuso, como siempre, una sola cuota del 100% para ese mismo día. Quería
repartirla, pero Post-Venta solo movía la fecha y la nota de una cuota. Para
rehacer el plan la anuló, y la regla de arriba borró la cuota sin abonos. La
volvió a aceptar desde la búsqueda de Cotizaciones, que no abría el plan, y
quedó aceptada sin ninguna cuota: Post-Venta arma su lista desde las cuotas,
así que el evento desapareció. Felipe: *"ella quería editar las cuotas, igual
los eventos no deberían desaparecer"*. Medido ese día: además de la 703, había
6 eventos de post-venta sin cuotas, todos invisibles (412, 545 y 479 anulados;
386, 139 y 207 realizados).

Cuatro reglas, aprobadas por Felipe el 28-10-2026 (*"ok hazlo los 4"*):

1. **«Editar plan de pagos» en Post-Venta, solo antes del primer pago.** En la
   pestaña Pagos de un evento aceptado o realizado se cambian los montos, las
   fechas y la cantidad de cuotas, y entre todas suman al peso el total (el
   portero del caso 501). **Con un solo pago registrado, el plan ya no se
   edita** (Felipe, 28-10-2026, al aprobar el laboratorio: *"no creo que se
   deba poder editar después de cargar la primera cuota"*): el botón no
   aparece, la pestaña lo dice en gris y el motor responde 400
   (`PLAN_CON_PAGOS_NO_SE_EDITA`). Quedan el lápiz de fecha y nota de cada
   cuota sin plata (Nivel A) y, si el total cambia, la cascada de siempre. No
   cambia el estado ni manda correo: el cliente ve el plan nuevo en su portal.
   Un anulado no se edita: su plan quedó cerrado en lo pagado.
2. **El plan parte con el abono de Mi empresa.** La primera cuota es el
   abono para reservar (el % de `companies.abono_reserva_pct`, migración 160,
   sobre el total sin propina: el mismo monto que dice la hoja de la
   cotización bajo el TOTAL), para hoy, y la segunda el saldo, **7 días antes
   del evento**; si el evento surgió muy encima (falta menos de una semana),
   el mismo día del evento (Felipe, 10-11; en producción desde el 10-11, PR #353), y nunca antes de hoy. Siete es la mediana de los planes de dos
   cuotas de Valle del Sol desde junio (14 planes, medido el 28-10-2026; el
   abono promedio fue 34%). Agregar una cuota mantiene el abono y reparte el
   saldo parejo en las demás. Sin % en la empresa, una cuota por el total,
   como antes. Reemplaza la regla 23 del mapa 03 («plan sin plantillas»).
3. **No se acepta sin plan de pagos.** Aceptar desde cualquier pantalla abre
   el editor si el plan no cubre el total, también desde la búsqueda de
   Cotizaciones (el hueco del paso 3 del flujo 04) y al volver a aceptar un
   anulado que guardó solo lo pagado. El motor lo asegura: `PATCH
   /quotations/:id` hacia «aceptada» sin ninguna cuota responde 400
   (`ACEPTAR_SIN_PLAN_DE_PAGOS`). El plan se crea con `POST /payments/plan`,
   que acepta por el repositorio.
4. **Post-Venta muestra todos los eventos aceptados, realizados y anulados,
   con o sin cuotas.** Los que no tienen cuotas salen con la píldora «Sin
   plan de pagos» y, en la pestaña Pagos, el aviso ámbar con «Armar plan de
   pagos». Cuentan en los totales como pendiente (el total entero), salvo los
   anulados, que nunca cuentan.

**Armar el plan ya no borra todo.** `POST /payments/plan` (al aceptar) y `PUT
/payments/plan` (al editar, sin pagos) comparten la misma pieza: las cuotas con
plata quedan y solo se reemplazan las demás. Eso sirve al volver a aceptar un
anulado que guardó lo pagado: el editor muestra esas cuotas fijas y se completa
lo que falta. Antes, armar el plan borraba todas las
cuotas y las creaba de nuevo; con abonos encima el borrado fallaba en silencio
(la base no deja borrar una cuota con pagos) y el plan quedaba duplicado.

**De paso:** el correo «Plan de pagos» al cliente recibía la fecha de cada
cuota con hora (`2026-12-02T00:00:00.000Z`) y la plantilla espera
`AAAA-MM-DD`: lo más probable es que mostrara «Invalid Date». Ahora va el plan
como quedó, con su numeración final y la fecha que la plantilla sabe leer.

| Pieza | Archivo |
|---|---|
| La regla, pura | `api-rest/src/payments/plan-editado.ts` (`planEditado`, `tienePlata`) |
| El servicio | `PaymentsService.reemplazarCuotasSinPlata` (la usan `createPaymentPlan` y `editarPlan`), `PaymentsService.findEventosSinPlan` |
| Rutas | `PUT /payments/plan` (`EditarPlanDto`, cuota por cuota con `@ValidateNested`) y `GET /payments/eventos-sin-plan`, las dos `OPERATIONS_AND_UP` |
| El freno al aceptar | `QuotationsService.update` (`ACEPTAR_SIN_PLAN_DE_PAGOS` en `quotations/constants/constants.ts`) |
| El editor | `frontend/src/components/PaymentPlanEditor.tsx` (modos «aceptar» y «editar», con la ventana de la casa), reglas en `frontend/src/utils/planDePagos.ts`, abono con `montoDelAbono` de `utils/abonoParaReservar.ts` |
| Post-Venta | `pages/postventa/filasDePostVenta.ts` (`armarFilas`, sacado de `PostVentaPage`), `pages/postventa/PlanDePagosDelEvento.tsx` (la cabecera del calendario) |
| Aceptar | `QuotationsPage.applyStatusChange` y `NegocioPage.cambiarEstado` (`planCubreElTotal`) |
| Pruebas | `payments/tests/plan-editado.spec.ts`, `editar-plan.servicio.spec.ts`, `quotations/tests/unit/aceptar-sin-plan.spec.ts`, `frontend/src/utils/planDePagos.test.ts`, `pages/postventa/filasDePostVenta.test.ts` |

Queda para Felipe: la 386 (Municipalidad de Quillón, $330.000), la 139
(Sindicato de Supervisores Masisa, $2.380.000) y la 207 («Cliente test 1»,
$935.000) son realizadas sin plan ni pagos registrados; desde ahora se ven en
Post-Venta y suman al pendiente hasta que se arme su plan o se registren sus
pagos.

## Ordenar pagos: la varita (Felipe, 10-12-2026)

> **EN PRODUCCIÓN desde el 11-12-2026, PR #500** (migraciones 240, 241,
> 242 y 244). Interruptor `pagos_ordenar` (doc 22).

**Por qué.** Varias personas cargan pagos y, con la regla 1, una
transferencia queda repartida entre cuotas. El ejemplo de Felipe: cuotas
de $1.271.219, $949.718 y $305.763 (total $2.526.700) y dos
transferencias del 01-12, de $1.376.000 y $1.028.000. Hoy se ve la cuota 1
pagada, la 2 pagada con dos pedazos ($104.781 del primer pago y $844.937
del segundo) y la 3 con $183.063 abonados. Nadie reconoce ahí sus dos
transferencias.

**La regla** (pura, `api-rest/src/payments/plan-ordenado.ts`):

1. Un **pago real** son las piezas que comparten `pago_grupo` (migración
   118). Su monto es la suma; su fecha, la de sus piezas
   (`transaction_date`); su medio, su nota y su comprobante, los de la
   primera pieza. Van por fecha y, a igual fecha, por cuándo se
   registraron: el mismo orden del llenado (regla 1).
2. Las cuotas **pagadas por fuera** (pagada, con `paid_date`, sin piezas)
   no se tocan y quedan primero.
3. **Una cuota por pago**: monto = el pago, vence el día del pago,
   comentario «Pago N · <medio>» (sin medio, «Pago N»), pagada.
4. Después, **por cada cuota del plan que tras el llenado tiene saldo**,
   una cuota por ese saldo que conserva su fecha, su comentario y su nota
   (pendiente o vencida según la fecha en Chile). No se funden: el flujo
   de caja sigue viendo cuándo se espera cada peso.
   **Salvo la cuota que quedó a medias (Felipe, 11-12-2026, caso 798;
   EN PRODUCCIÓN desde el 14-12-2026, PR #513)**: lo
   que le faltó se **suma a la primera cuota pendiente que sigue**, que
   conserva su fecha, su comentario y su fila; las demás pendientes no se
   tocan y no hay umbral de «chica» (`juntarLaDiferencia`). Sin cuota que
   siga, ese saldo queda solo con la fecha de su cuota, que ya es la
   última del plan acordado. Felipe: *«cuando se ordene y falte plata (…)
   la diferencia siempre la junte en un pago más, no que genere cuotas
   pequeñas de 5.000 pesos»*. El 798 (total $686.000; cuotas de $205.800
   al 11-12 y $480.200 al 15-12; un pago de $200.000 del 01-12) quedaba en
   $200.000 pagada + $5.800 + $480.200; ahora queda en $200.000 pagada y
   **$486.000 al 15-12**. Convive con la regla madre (el llenado deja la
   primera pagada y la segunda por cobrar entera), con el tope del caso
   353 (con plata de sobra no hay cuota a medias) y con «ya ordenado»
   (aplicarla dos veces no cambia nada). Pruebas: `plan-ordenado.spec.ts`
   (798, sin cuota que siga, todo pagado, varias pendientes).
5. Todo suma **al peso** el total de la cotización (`pesos()`), y nunca
   queda una cuota en $0.
6. ~~La varita ordena con lo cargado~~ — **reemplazada el 10-12-2026 por
   «La varita ordena por el comprobante leído»** (caso 210, más abajo).
   Sigue sin corregir montos ni fechas: si lo leído no calza, no ordena.

El ejemplo queda: **$1.376.000** (Pago 1 · Transferencia, 01-12),
**$1.028.000** (Pago 2 · Transferencia, 01-12) y **$122.700** con la fecha,
el comentario y la nota de la cuota 3.

**«Ya ordenado»**, con precisión: las por fuera primero; después, con los
pagos en su orden, el pago k ocupa la cuota viva k entera (todas sus piezas
están ahí, ninguna pieza de otro pago la toca y la cuota vale exactamente
el pago); y las cuotas que siguen no tienen ninguna pieza. Es justo lo que
deja la varita, así que **aplicarla dos veces no cambia nada**. No exige
que cada pago esté en una sola pieza ni las etiquetas «Pago N».

**Cuándo no ordena** (lo dice en el modal, sin botón de aplicar): sin
pagos; un registro de $0; una pieza sin cuota; si las cuotas no suman el
total (el portero); si lo pagado supera lo que se cobra.

### La varita ordena por el comprobante leído (Felipe, 10-12-2026, caso 210)

En producción la varita ordenó el **210** (total $172.500) en **3 cuotas**
($131.250, $3.750 y $37.500) cuando lo real fueron **2 transferencias**:
$135.000 del 23-10-2025 (cargada en dos registros, con el **mismo archivo
subido dos veces**) y $37.500 del 14-12-2025. BelIA había leído bien los
comprobantes; el orden salió de lo cargado. Felipe: *«esto tiene que leer
las imágenes. Si son 2 comprobantes, dejar 2 comprobantes en total»*.

Reglas aprobadas con la maqueta (10-12-2026):

1. **Una línea por transferencia real**, y la transferencia real la define
   el comprobante leído (monto y fecha). Los pagos cuyos comprobantes dicen
   la misma transferencia y cuyo monto cargado **suma justo lo leído** se
   juntan en uno (el 210: $131.250 + $3.750 = $135.000).
2. **Efectivo**: sin comprobante, se ordena con lo cargado.
3. **Todo lo que no es efectivo** (transferencia, tarjeta, cheque, «Otro»)
   necesita su comprobante leído. Si falta, no se alcanzó a leer, no parece
   un comprobante o no se lee el monto o la fecha, la varita **no ordena**
   y lista cuáles faltan (se cargan con «Rectificar» en ese pago).
4. **El comprobante manda** (Felipe, 10-12-2026, caso 353: *«lo que dice
   el voucher es lo que recibimos y esto es un cruce justamente para
   validar que estamos anotando correctamente nuestros ingresos»*). Si
   **un** pago está cargado por otro monto que el de su comprobante, la
   varita propone dejar el registro en lo que dice el comprobante, por más
   o por menos, con el aviso «Pago 3: cargado por $888.350, el comprobante
   dice $925.700. El registro queda en $925.700». Si queda menos, la
   diferencia sigue por cobrar en su cuota; si queda más, llena lo que
   sigue. Cuando **varios** pagos dicen la misma transferencia y lo cargado
   no suma lo leído, no hay con qué saber cuál corregir: avisa y no ordena.
   Hasta el 353 la varita nunca corregía un monto.
   **La fecha no frena** (Felipe, 10-12-2026, caso 413: *«Sí, que ordene
   igual»*, sin tope de días): si el monto calza y solo difiere la fecha,
   la **cuota** queda con la fecha del comprobante y la propuesta lo avisa
   antes del «Sí, ordenar» («Pago 2 ($1.028.000): cargado el 02-12-2026,
   el comprobante dice 01-12-2026…»). La **pieza** (`transaction_date`) no
   se toca: la caja, los análisis y el portal siguen con la fecha cargada,
   y el orden de los pagos sigue siendo el de lo cargado, así
   `rellenarCuotas` no mueve nada. Un plan ya ordenado cuya cuota tiene
   otra fecha deja de estar «ya ordenado» y la varita la corrige. Los
   comprobantes se siguen agrupando por monto **y fecha leídos**: dos
   transferencias del mismo monto con comprobantes de días distintos nunca
   se juntan. El 413 ($844.937 + $183.063 cargados el 02-12, comprobante de
   $1.028.000 del 01-12) frenaba solo por ese día.
5. **Gemelos**: dos pagos cuyos comprobantes dicen el mismo monto y fecha y
   cada uno está cargado por ese monto pueden ser un pantallazo repetido o
   dos pagos iguales: la varita pregunta y no ordena.
   **Los distingue el número de operación (Felipe, 14-12-2026, caso 486;
   EN PRODUCCIÓN desde el 14-12-2026, PR #514, migración 248)**: BelIA lee además el código de
   aprobación del voucher, o el número de operación de la transferencia, y
   la hora. Con números distintos son pagos distintos y la varita ordena;
   con el mismo, dice que está cargado más de una vez. Si alguno no se lee,
   o dos números distintos traen la misma hora (un dígito mal leído), avisa
   y no ordena. Lo leído antes de la 248 se vuelve a leer solo si coincide
   en monto y día con otro, y esa relectura suma el número y la hora sin
   cambiar el monto ni la fecha. El 486 tenía dos vouchers de $20.800 y dos
   de $10.400 del mismo día, los cuatro de pagos distintos. Los registros que
   **suman** lo leído (el 210) se siguen juntando sin mirar el número.

### Pagaron de más: lo que sobra (Felipe, 10-12-2026, caso 353)

El **353** (Vicente Castillo, total $1.814.100) tiene tres transferencias:
$300.000, $625.750 y una cargada por $888.350 cuyo comprobante dice
$925.700 (la nota: «Se transfieren 37.350 adicional y se devolveran al
cliente»). Suman $1.851.450: sobran $37.350 y no había ningún reembolso.
Felipe: *«por reglas de venta no le puedo cargar más que el tope máximo que
me permite la cotización (…) si la suma de los comprobantes es más de lo
que cuesta el evento, hay un reembolso»*. Decidido con la maqueta ese día:

1. **Se anota exacto lo que llegó al banco.** El registro de $888.350 queda
   en $925.700 (regla 4). Post-Venta muestra pagado $1.851.450.
2. **Las cuotas nunca pasan del total.** El pago que cruza el total se
   queda con lo que cabe ($888.350, «de una transferencia de $925.700») y
   lo que sobra queda en esa misma cuota; un pago que ya no cabe va a la
   cuota del último que cupo. El llenado ya dejaba el sobrante en la última
   cuota («la plata nunca se pierde»), así que `rellenarCuotas` no parte
   nada.
3. **La varita pregunta: «¿Se devuelve al cliente o se cobró un
   adicional?»** (parte marcado «Se devuelve»). Se devuelve: nace un
   reembolso por lo que sobra en la tabla `refunds` de siempre, y la
   pregunta «¿Ya se le devolvió?»: No, queda pendiente y se registra
   después en «Reembolsos»; Sí, se piden la fecha (parte con hoy) y el
   medio (parte con Transferencia) y queda devuelto, con el mismo
   `RefundsService.registrar` de Post-Venta. Se cobró un adicional (algo
   que se cobró y no está en Eventia): sin reembolso; la cuota queda pagada
   con más de lo que vale y el plan lo marca en violeta, «pagada $925.700
   de $888.350». El adicional queda anotado en la foto de ese orden
   (`fotos_del_plan_de_pagos.adicional_cobrado`, migración 241) para que la
   varita no lo vuelva a preguntar.
4. **Lo que se pregunta es lo que sobra y todavía no tiene destino**: lo
   pagado por sobre el total, menos todos los reembolsos de la cotización
   (pendientes y devueltos), menos lo anotado como adicional. Un evento
   cuyo total bajó y ya tiene su reembolso (la cascada) se ordena sin
   preguntar.
5. **La caja cuadra con el banco**: Post-Venta calcula el saldo como total
   − (pagado − reembolsos devueltos), así que con el reembolso devuelto el
   353 queda en $0. El panel de caja («Cobrado», mapa 13) suma el monto de
   las cuotas pagadas y no lee reembolsos: con las cuotas topadas en el
   total, ya cuenta lo neto ($1.814.100).
6. **El permiso**: el reembolso lo crea quien puede ordenar (`pagos_ordenar`,
   que de fábrica tienen operaciones y administración, los mismos que
   registran reembolsos en Post-Venta).
7. **Alcance**: el sprint 1 fue solo la varita; el aviso al registrar un
   pago es el sprint 2 (punto 8), con la misma pieza (Felipe: «Dos
   sprints»).
8. **Al registrar un pago (sprint 2, 11-12-2026, EN PRODUCCIÓN, PR #500)**:
   «Registrar pago» deja escribir más que el saldo, a mano o con lo que leyó
   BelIA del comprobante (su aviso «supera el saldo» ahora dice «abajo eliges
   qué se hace con lo que sobra»). Se anota lo que llegó al banco, entero, en
   una sola pieza: llena las cuotas con saldo y lo que pasa queda en la
   última, que se ve violeta «pagada $X de $Y». Debajo, el aviso rojo «Este
   pago pasa el saldo: se anota $X, lo que llegó al banco» y la misma
   pregunta de la varita (`PreguntaDelSobrante`, compartida con
   `SobranteDeLaVarita`). Lo que se pregunta lo calcula el motor
   (`POST /payments/transactions/sobrante`, sin cambiar nada): lo pagado más
   este pago, menos lo que cuesta, menos lo que ya es reembolso o adicional.
   Sin decidir, el motor no registra (400); si cambió mientras se escribía,
   409. Decisiones de Felipe (11-12-2026): **con el evento ya pagado, el
   botón sigue** («Sí, dejarlo») y todo el monto va a la pregunta; **lo hace
   quien registra pagos** (el mismo `postventa` de «Registrar pago», sin
   permiso nuevo). Un evento anulado sin saldo no ofrece registrar. El
   adicional del registro no tiene foto de la varita: va a la tabla
   `adicionales_cobrados` (migración 242), que la varita también descuenta.
   Si el reembolso o el adicional no se alcanzan a anotar, el pago queda y
   la pantalla dice que se apriete la varita. **Fuera de este sprint**:
   confirmar un comprobante del portal sigue con el tope del saldo.
9. **El adicional no es saldo a favor (Felipe, 11-12-2026, EN EL
   LABORATORIO)**: con un adicional cobrado (de la varita o de «Registrar
   pago»), el evento queda en **saldo $0 y 100 %**, no en «Saldo $-50.000»
   y 103 %, y el adicional se ve aparte en violeta: «+ Adicional cobrado
   $50.000» bajo «Pagado · Saldo» de la cajita del monto total, y
   «· adicional $50.000» en la lista. Un saldo negativo queda solo para lo
   que sobra sin decidir o está por devolver (Felipe: «vamos con tu
   recomendación»). La cuenta es **una sola función pura**,
   `saldoDelEvento` (`api-rest/src/payments/saldo-del-evento.ts`): desde
   el punto 10, el precio es la cotización más lo cobrado como adicional,
   lo pagado es lo abonado menos lo devuelto y el saldo es precio menos
   pagado (el mismo $0 que antes). La usan el
   portal del cliente (`QuotationsService`, saldo de cada evento y
   `saldoTotal`) y la pantalla por el alias `@saldo`, como `@dinero`:
   `cuentaDeLaFila` en Post-Venta (la lista, sus totales de arriba, el
   estado que leen los filtros de cobranza y la cabecera del evento). El
   mapa de adicionales por evento es `GET /payments/adicionales-map`
   (241 + 242). **No cambian**, porque no calculan este saldo: el panel de
   caja («Cobrado» suma las cuotas pagadas, que no pasan del total), la
   ficha del cliente (suma las cuotas por cobrar), el PDF (no muestra
   saldo) y Negocio (sin saldo). Los tres lugares que quedaban a decidir
   los decidió Felipe en el punto 10.

10. **El adicional es parte íntegra del evento (Felipe, 11-12-2026, EN EL
   LABORATORIO)**: «un cliente que nos pidió una botella de vino, se la
   vendimos en 30 lucas (…) pasa a ser parte íntegra del evento y se trata
   con las mismas políticas de reembolsos, de pago y de cobranza (…).
   Tiremos todo a la misma juguera». Ninguna regla propia del adicional
   fuera de `saldoDelEvento`:
   - **Bajar el total** (aviso de Servicios y cascada): sobra lo pagado
     menos el precio nuevo (cotización nueva + adicional), nunca el
     adicional. El aviso de `ServiciosTab` recibe la plata del evento
     (`plata`: abonado, devuelto y adicional) y calcula con
     `saldoDelEvento`. La cascada (`cambiarTotalDelPlan`) reparte contra
     las cuotas lo abonado menos el adicional (`cubreLaCotizacion`, con
     `PaymentsRepository.adicionalDelEvento`); lo ya devuelto NO se
     descuenta ahí, porque las cuotas se cuentan contra lo abonado bruto
     (al bajar el total quedan en lo pagado y el reembolso va aparte), y
     restarlo haría que una segunda rebaja no devuelva nada. Ejemplo: la
     #496 ($1.814.100, abonado $1.901.450, devuelto $37.350, adicional
     $50.000) baja a $1.514.100 → reembolso de $300.000, no $350.000.
   - **Anular**: sin trato especial. Se propone todo lo abonado sin
     reembolsar, adicional incluido (`reembolsoInicial` = lo pagado neto de
     `saldoDelEvento`; en el motor, `disponibleParaReembolsar`), y la
     persona lo baja o responde «No» según la causa. «Lo pagado es el
     100 %» sigue cuadrando: la cuota que lleva el adicional queda cubierta
     de más y pagada en su monto (`planAlAnular`).
   - **Cobranza**: la cuota que lleva el adicional queda pagada; el reloj
     solo mira las pendientes y vencidas y se salta las que no tienen saldo,
     así que ningún aviso la cobra ni la da por vencida.
   Pruebas: `saldo-del-evento.spec.ts`, `cuotas-que-se-llenan.servicio.spec.ts`
   (rebaja con adicional, alza y rebaja, doble rebaja), `plan-al-anular.spec.ts`,
   `reembolso-al-anular.spec.ts`, `cobranza-sin-anulados.spec.ts` y
   `filasDePostVenta.test.ts`.

11. **Una sola base para lo que sobra y lo que no es de las cuotas
   (revisión del 11-12-2026; Felipe: «Sí, corrígelo»; EN EL
   LABORATORIO)**. Dos fallas de dinero y tres mejoras:
   - **Falla 1, lo que sobra al registrar después de una rebaja.** Se
     medía contra la suma de las cuotas, pero los reembolsos nacen contra
     el total; una rebaja con todo pagado deja las cuotas en lo pagado y
     las dos bases no calzaban: total $100.000 → $80.000 con $100.000
     pagados (reembolso pendiente de $20.000) y un pago de $10.000 entraba
     sin preguntar. Ahora `cuantoPasaDelTotal` mide contra el **total de la
     cotización menos las cuotas pagadas por fuera** (la misma base de la
     varita): sobran $30.000, menos los $20.000 del reembolso, y los
     $10.000 se preguntan.
   - **Falla 2, la plata que ya no es de las cuotas.** Lo abonado que es
     adicional o reembolso (pendiente o devuelto) no paga ninguna cuota:
     `plataFueraDeLasCuotas` (junto a `saldoDelEvento`) = reembolsos +
     adicional − lo que las cuotas ya traen adentro (el exceso de las
     cuotas sobre el total, la forma de las rebajas: el reembolso queda
     dentro de ellas); en un anulado, cero. El llenado (`planDeLlenado`,
     argumento `reserva`) deja esa plata aparte sobre la última cuota ya
     cubierta, sin contar para su estado. Antes, un alza después de un
     adicional o de una devolución creaba una cuota que el llenado pagaba
     con esa plata (todas «pagado» con saldo de $20.000), y borrar un pago
     dejaba todo pagado igual. La cascada (`cambiarTotalDelPlan`) calcula
     con números explícitos, porque el total nuevo se guarda después; al
     subir recibe lo que la compensación se comió de un reembolso pendiente
     (`consumido`) y las cuotas crecen igual (siguen al total), salvo lo
     que ya traían adentro. Tras crear la cuota nueva, `QuotationsService`
     vuelve a llenar contra el total nuevo (`rellenarCuotas(…, total)`). Se
     cumple: tras un alza, las cuotas por cobrar suman el saldo de la
     cuenta única. Medido en producción el 11-12-2026: 3 eventos
     realizados tienen la forma antigua de la rebaja y 2 anulados tienen
     reembolso; la fórmula los deja igual.
   - **Mejora 3, el rastro de la corrección al comprobante.** La bitácora
     dice «Corregido al comprobante: pago 3 de $888.350 a $925.700» por
     cada registro, y la propuesta muestra siempre «cargado», también con
     tope. Confirmar cada corrección o un tope de diferencia lo decide
     Felipe (no construido).
   - **Mejora 4, errores que no se tragan.** Solo una tabla o columna
     inexistente (42P01, 42703, PGRST204, PGRST205: `falta-la-migracion.ts`)
     se acepta en silencio al leer los adicionales; cualquier otro error
     corta, en `LoQueSobraService` y en `PaymentsRepository`. En pantalla,
     `getAdicionalesPorEvento` ya no devuelve `{}`: si falla, falla la lista
     de Post-Venta, como con los pagos.
   - **Mejora 5, un envío a la vez (migración 244).** `candados_de_pagos`,
     una fila por evento: «Sí, ordenar» y «Registrar pago» con sobrante
     corren con `PaymentsService.conCandado`; el segundo envío simultáneo
     recibe 409 y, al reintentar, la huella o el monto ya cambiaron. Un
     candado de más de 2 minutos se da por abandonado; sin la tabla, el
     motor sigue sin candado y lo avisa en su registro.
   - De paso, `SobranteDelRegistroDto.amount` es entero, como
     `SobranteDto.monto`.
   Pruebas: `registrar-con-sobrante.servicio.spec.ts` (rebaja, base caída,
   doble envío), `cuotas-que-se-llenan.servicio.spec.ts` (alza con
   adicional, con devuelto y con reembolso pendiente, rebaja antigua,
   pago borrado), `saldo-del-evento.spec.ts`,
   `ordenar-pagos-sobrante.servicio.spec.ts` (rastro y doble envío) y
   `adicionalesPorEvento.test.ts`.

Si el reembolso o el adicional no se alcanzan a anotar, lo ordenado queda,
la pantalla lo dice y la varita lo vuelve a proponer. «Sí, ordenar» manda
el monto que mostró la propuesta: si cambió entretanto, 409. La bitácora
dice además «Un registro quedó con el monto de su comprobante. Sobraba
plata: nace un reembolso de $37.350 por devolver al cliente».

La regla pura vive en `payments/transferencias-reales.ts`
(`revisarPorComprobante` y `juntarPorComprobante`); el servicio corre
primero los porteros de `planOrdenado` con lo cargado, después lee los
comprobantes, revisa, junta los pagos de una misma transferencia y recién
ahí arma el orden. Al aplicar, la pieza del primer registro crece al monto
de la transferencia y las demás se borran (la foto del plan las guarda).
Medido el 10-12-2026 en producción (VDS): 12 eventos tienen el mismo archivo
en dos pagos distintos (solo el 210 se ordenó) y 21 tienen algún pago que
no es efectivo sin comprobante; esos no se ordenan hasta cargarlo.

**Proponer y aplicar.** Proponer (`POST /payments/ordenar/propuesta`) no
cambia nada: devuelve los pagos, los saldos, el total, los avisos y una
**huella** del plan. «Sí, ordenar» (`POST /payments/ordenar`) manda la
huella; si el plan cambió entretanto, **409 «vuelve a apretar la
varita»**. Sin correo ni cambio de estado; deja en el Seguimiento «Se
ordenaron los pagos con la varita: …», firmada por quien apretó.

**El orden de los pasos al aplicar** (cada uno revisa su resultado y corta
con error):

| Paso | Qué hace | Por qué en ese orden |
|---|---|---|
| 1 | Guarda la **foto** (cuotas y piezas tal como estaban) en `fotos_del_plan_de_pagos` | Si falla, no se ordena nada. Con la foto se repone todo si algo se corta |
| 2 | Crea las cuotas nuevas (cuando hay más pagos que filas), ya con su número | Las piezas necesitan su cuota antes de moverse (la llave existe) |
| 3 | Cada pago queda en **una pieza**: la primera crece al total del pago y se mueve a su cuota; después se borran las demás. Si ese borrado falla, la primera vuelve a como estaba | `payment_transactions.payment_id` no tiene cascada: ninguna pieza puede quedar colgando de una fila que se va a borrar. La pieza que queda conserva fecha, medio, nota, `receipt_photo_url`, `pago_grupo` y `created_at` |
| 4 | Las filas que siguen se actualizan **en su misma fila**: monto, fecha, comentario, nota, estado y número | `portal_receipts.payment_id` es SET NULL y los avisos del móvil deduplican por id de cuota: borrar y crear los perdería |
| 5 | Borra las filas que sobran (ya sin piezas); el número queda 1..n | Al final, cuando ya nadie las usa |
| 6 | `rellenarCuotas` | Con el plan ordenado no mueve, ni crea, ni borra nada (lo demuestra `ordenar-pagos.servicio.spec.ts`); si algún día lo hiciera, queda en el registro |

**Las piezas del ejemplo**:

| Pieza | Antes | Después |
|---|---|---|
| Pago 1, primera ($1.271.219) | cuota 1 | cuota 1, **$1.376.000** |
| Pago 1, segunda ($104.781) | cuota 2 | se borra (juntada en la primera) |
| Pago 2, primera ($844.937) | cuota 2 | cuota 2, **$1.028.000** |
| Pago 2, segunda ($183.063) | cuota 3 | se borra (juntada en la primera) |
| — | cuota 3: $305.763 | cuota 3 (misma fila): **$122.700**, su fecha y su nota |

**La IA solo revisa.** Al proponer, BelIA lee con Haiku el comprobante de
cada pago (`receipt_photo_url`) y compara el monto y la fecha leídos con
los cargados: «calza», «no calza» (con el aviso ámbar de qué no calza),
«sin comprobante» o «sin leer». Lee hasta **12 comprobantes por apretón**;
los demás quedan «sin leer» y el siguiente apretón sigue (lo leído se
guarda en `lecturas_de_comprobantes`, una caché por ruta). Una lectura que
falla queda «sin leer» y no bota la propuesta.

**El abono visto en el banco también vale (Felipe, 14-12-2026, casos 411, 481
y 552; EN PRODUCCIÓN desde el 14-12-2026, PR #515, sin migración).** El equipo respalda muchas
transferencias con el pantallazo de Clay (la ficha del abono) o con la línea
de la cartola, y BelIA los rechazaba: «no parece un comprobante». Ahora los
lee si son un **abono**; un cargo no vale. Toma el monto y la fecha del
movimiento, nunca los de la factura asociada. No guarda número de operación
ni hora: la glosa trae el RUT del cliente, que se repite en cada pago, y dos
pagos distintos parecerían uno repetido. Si coinciden en monto y día con otro,
la varita avisa y no ordena. Lo que no pareció un comprobante no se da por
leído: se mira otra vez en cada apretón, después de los que nunca se leyeron.

**El comprobante «operación Express» del Banco de Chile (Felipe, 25-12-2026,
casos 499 y 887; EN EL LABORATORIO, sin migración).** Bela rechazaba el PDF que
el banco le da a la empresa que paga. Las instrucciones ahora separan el
comprobante que emite el banco del cliente (vale siempre, aunque muestre la
cuenta de origen y diga «La operación se ha iniciado») de un movimiento de
nuestra cuenta (donde un cargo sigue sin valer). Al rechazar un archivo, el
registro del motor anota el motivo, sin montos ni nombres
(`motivoDelRechazo`).

#### Rectificar un pago (Felipe, 11-12-2026, falla del 496)

En el #496 del laboratorio (el 353 con su reembolso de $37.350 y un
adicional de $50.000), «Rectificar pago» daba 400 aunque el monto no
cambiara: el tope viejo (`total de cuotas − pagado + el pago`) no contaba
ni el adicional ni lo devuelto (1.814.100 − 1.901.450 + 925.700 = 838.350
< 925.700).

1. **Con el monto igual o menor, se guarda sin tope** (medio, fecha, nota,
   comprobante o un monto menor).
2. **Si el monto sube**, el tope sale de la cuenta única
   (`saldoDelEvento`): lo que el pago ya tenía más lo que falta pagar del
   evento (el adicional y los reembolsos adentro). Si lo pasa, se rechaza:
   «El monto supera lo que falta pagar del evento: este pago puede quedar
   en $X como máximo. Si el cliente pagó de más, registra la diferencia con
   «Registrar pago».».
3. **El error del motor se lee en español** (`humanizeApiError`), nunca
   «Request failed with status code 400» (`RectificarPagoModal`, que salió
   de `PostVentaPage`). «Registrar reembolso» y la edición de un reembolso
   ya mostraban el texto del motor.

**En pausa** (Felipe, 11-12-2026: *«dejemos de inventar casos
supuestos… veamos la historia, simulemos cómo se comportaría el ordenar
con los eventos ya cargados y pagados en producción, y luego definimos
bordes y reglas»*): que rectificar pregunte «¿se devuelve o se cobró un
adicional?» al pasar el saldo. Lo construido vive en la rama
`pausa/rectificar-pregunta-sobrante`, sin mezclar.

**Un comprobante que no se abre** (falla del 496, 11-12-2026): si el
archivo no se puede descargar (no está, o la ruta no sirve), la varita ya
no dice «vuelve a apretar la varita», que no lo arreglaba nunca: dice «su
comprobante no se puede abrir (el archivo no está). Cárgalo de nuevo con
«Rectificar» en ese pago.». No queda en la caché de lecturas. «Vuelve a
apretar» queda solo para lo que de verdad se arregla apretando: el tope de
lecturas por apretón o una falla del lector.

**El plan acordado.** La foto más antigua es el plan que se acordó con el
cliente. Bajo el calendario, la línea discreta «Plan acordado: 3 cuotas ·
ver» lo despliega (comentario, vencimiento y monto), con `GET
/payments/plan-acordado?quotationId=`. Sin varita apretada, no hay línea.

**Lo conservador** (no lo dijo Felipe; se eligió lo que no cambia nada):
un pago de $0 frena la varita; el plan que no cuadra frena la varita; la
cuota de un pago no lleva nota (la nota del pago queda en su pieza); la
cuota del saldo pierde su `paid_date` viejo (como el llenado, cuando una
cuota queda sin cubrir).

| Pieza | Archivo |
|---|---|
| La regla, pura | `api-rest/src/payments/plan-ordenado.ts` (`planOrdenado`, `pagosReales`, `huellaDelPlan`, `revisarComprobante`) |
| El servicio | `api-rest/src/payments/ordenar/ordenar-pagos.service.ts` (`proponer`, `aplicar`, `planAcordado`) y `ordenar-pagos.repository.ts`; lo que sobra en `lo-que-sobra.service.ts` (caso 353) y la fecha del comprobante en `fecha-del-comprobante.ts` (caso 413) |
| La lectura | `api-rest/src/payments/comprobantes/leer-comprobante.ts` (pura) y `leer-comprobante.service.ts` (doc 20 §27) |
| Rutas | `payments.controller.ts`: `proponerOrden`, `aplicarOrden`, `planAcordado`, `leerElComprobante` |
| Base | `docs/migrations/240_plan_de_pagos_acordado.sql`, `241_varita_adicional_cobrado.sql` y `242_adicionales_cobrados.sql` (y sus reversas) |
| Pantalla | `frontend/src/pages/postventa/OrdenarPagos.tsx` (el modal), `SobranteDeLaVarita.tsx`, `PreguntaDelSobrante.tsx` y `decisionDelSobrante.ts` (lo que sobra), `RegistrarPagoPanel.tsx` (registrar con lo que sobra), `RectificarPagoModal.tsx` (rectificar, con el tope del motor), `filasDePostVenta.ts` (`cuentaDeLaFila`, el saldo con `@saldo`), `EventoCajitas.tsx` (el adicional aparte), `PlanAcordado.tsx`, el botón en `PlanDePagosDelEvento.tsx`, `pagadaDeMas` en `estadoCuota.tsx` |
| Pruebas | `payments/tests/plan-ordenado.spec.ts` (el ejemplo de Felipe, los casos, «ya ordenado» e idempotencia), `ordenar-pagos.servicio.spec.ts` (de punta a punta, la foto primero, 409 y el llenado que no parte nada), `ordenar-pagos-sobrante.servicio.spec.ts` (el 353: reembolso pendiente, devuelto, adicional y comprobante por menos), `registrar-con-sobrante.servicio.spec.ts` (sprint 2: el 353 a mano, 400, 409, reembolso, devuelto, adicional, saldo $0; y rectificar en el 496, con su tope), con la base en memoria en `base-de-la-varita.ts`; en pantalla, `RegistrarPagoPanel.test.tsx` y `RectificarPagoModal.test.tsx` |

## El reloj de la noche (error encontrado el 07-10-2026)

`updateOverduePayments` corría a la 1 AM del servidor (UTC = **22:00 en
Chile**) y marcaba vencida toda cuota con `due_date <= ahora (UTC)`: la
noche ANTES de su vencimiento. Medido: la cuota 2 de la **552** (vence
07-10) quedó vencida el 06-10 a las 22:00, y por eso su correo de "vence
hoy" (que busca cuotas `pendiente`) no pudo salir. Arreglo: corre a las
**00:05 de Chile** (`@Cron('5 0 * * *', { timeZone: 'America/Santiago' })`)
y marca solo `due_date < hoy en Chile`. El mismo criterio (`hoyEnChile`)
usan el llenado, el calendario de la cuota y el reparto.

## Cómo está construido

| Pieza | Archivo | Qué hace |
|---|---|---|
| La regla, pura | `api-rest/src/payments/cuotas-que-se-llenan.ts` | `repartirRebaja` (forma completa), `repartirAlza` (opción B), `planDeLlenado` (vuelve a repartir los pagos desde la primera, reutilizando las piezas), `escalarEnProporcion` (resto a la primera), `hoyEnChile`, `estaVencida` |
| El servicio | `api-rest/src/payments/payments.service.ts` | `leerPlan`, `aplicarLlenado`, `rellenarCuotas`, `cambiarTotalDelPlan`; registrar (`createOverflowPaymentTransaction`: una pieza con `pago_grupo` nuevo + llenado), corregir (`updatePaymentTransaction`: el pago entero) y borrar (`removePaymentTransaction`: todas las piezas del grupo). `normalizePaymentAfterTransactions` ya no existe |
| La cascada | `api-rest/src/quotations/quotations.service.ts` `update` | Llama `cambiarTotalDelPlan`; el reembolso y la cuota nueva se resuelven como siempre |
| El portal | `quotations.service.ts` `submitPortalReceipt`, `portal-receipts.controller.ts` `confirm`, `PortalPage.tsx` | Tope = saldo del evento; confirmar entra por el derrame y ya no exige que la cuota siga existiendo; el botón solo en la próxima cuota |
| Base | `docs/migrations/118_un_pago_repartido_en_cuotas_es_uno_solo.sql` | `payment_transactions.pago_grupo` (uuid, default `gen_random_uuid()`, segura antes del deploy) |
| Post-Venta | `PostVentaPage.tsx`, `pagoRepartido.ts`, `estadoCuota.tsx` | Rectificar abre el pago entero; borrar avisa "está repartido en N cuotas y se elimina entero"; etiqueta "· parcial" |
| Lo que ya funcionaba | ficha 360°, panel de caja, fila HOY, app móvil, correos | Leen lo abonado por cuota desde los registros: el llenado les deja los registros donde corresponde |
| Pruebas | `payments/tests/cuotas-que-se-llenan.spec.ts` (21, los casos borde), `cuotas-que-se-llenan.servicio.spec.ts` (10, de punta a punta con base simulada), `frontend/.../pagoRepartido.test.ts` (4) | |

## Datos existentes (decisión de Felipe, 07-10-2026)

Medido en producción: **10 cotizaciones** tienen cuotas partidas por la
regla vieja (465, 490, 506, 520, 552 aceptadas; 148, 332, 449, 486, 499
realizadas) y **2 cuotas en $0** (506 cuota 6 pendiente; 494 cuota 2
vencida, sin abonos). Felipe: *"primero hagamos el cambio y luego
revisamos las cotizaciones una a una"*. La 506 quedaría:

| Hoy | Después |
|---|---|
| 1 · $195.000 pagado · 2 · $795.000 pagado · 3 · $135.000 vencido | 1 · $1.125.000 · parcial $990.000 |
| 4 · $3.375.000 pendiente | 2 · $3.375.000 pendiente |
| 5 · $2.056.100 pendiente | 3 · $2.056.100 pendiente |
| 6 · $0 pendiente | (se borra) |

## Orden de construcción

1. ~~Sprint 1, motor (primer intento, "según lo que falta")~~ — 07-10,
   reemplazado.
2. **Regla definitiva** — HECHA en `pruebas` el 08-10-2026: motor,
   migración 118 (lab), Post-Venta, portal y aviso ámbar.
3. ~~Felipe valida en el laboratorio → migración 118 en producción →
   producción~~ — HECHO el 08-10-2026. Sigue: revisión una a una
   (partiendo por la 506).
