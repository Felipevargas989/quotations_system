# 29 · Contabilidad y caja

28-12-2026. Rama `feature/contabilidad-y-caja`, migración 286. En el laboratorio.

## 1. Qué es

Una sección propia, solo del administrador, con el resultado, la caja y el balance de la empresa mes a mes, y lo que viene al lado de lo real. Felipe: *"la idea es que traigamos este dashboard, poder ver el estado de resultado acá, el flujo de caja, ver las proyecciones… que se hagan automáticamente. Y luego nos desconectamos de Clay"*; y el 27-12: *"hay que sacar el balance completo, activo, pasivo, patrimonio, y dentro del patrimonio sacar bien el estado de resultados"*.

## 2. Decisiones

1. **Mismas cuentas que Clay.** En 2026 se trabaja y se reclasifica en Clay; al migrar no se hace un plan nuevo.
2. **Una sola línea de tiempo.** Un mes cerrado es lo real; el mes en curso, lo real más lo que falta; los de adelante, el forecast. La proyección guardada de un mes cerrado deja de contar.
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

## 4. Lo que el balance todavía no trae

El capital de la empresa, los bienes (la política de la casa manda todo a gasto), la deuda del convenio con Tesorería y las otras cuentas abiertas de 2025. La pantalla avisa las cuentas con el signo al revés y cualquier mes que no cuadre.

## 5. La carga

`POST /contabilidad/libros` recibe un archivo con las cuentas, los asientos, los movimientos sin asiento y la proyección. Entra todo o nada: un asiento descuadrado bota la carga. Es la misma puerta que usará la conexión con Clay.

## 6. Lo que sigue

1. Forecast calculado cada día desde Eventia y Aloha; hoy es una foto que viene en el archivo.
2. Lectura automática de Clay (falta su llave en el motor).
3. Cerrar el mes con un botón, guardando el forecast para comparar.
4. Banco directo (Fintoc u otra), conciliación y asientos en Eventia, y salida de Clay.

## 7. El menú agrupado y Finanzas (28-12-2026)

Felipe: *"me genera un poquito de ruido que finanzas y contabilidad y caja
estén distintos… quizás finanza un módulo más grande"*, y sobre la maqueta:
*"sí, me parece más ordenado así"*. El menú pasa de 17 entradas a 5:

| Entrada | Adentro |
|---|---|
| Dashboard | — |
| Calendario | — |
| Ventas | Requerimientos, Cotizaciones, Consultas, Comunicaciones, Clientes, Oportunidades, Marketing |
| Operación | Post-Venta, Catálogo, Proveedores, Inventario, Personal, Encuestas de Satisfacción |
| Finanzas | Facturación (`/facturacion`), Caja de recepción (`/caja`: Caja y Pulseras) y Contabilidad (`/contabilidad`) |

- Se abre un grupo a la vez y parte abierto el de la pantalla en que se está.
- Un grupo con una sola pantalla para ese cargo no se dibuja: va directo.
- Con «Ventas» cerrado, el número de chats por atender sale en el grupo.
- Los permisos por cargo no cambian. La sección `caja` pide cualquiera de los
  cuatro de la caja o «Pulseras»; `boletas` (Facturación), los demás.
- Las direcciones de antes siguen iguales; solo `/caja` es nueva.
- Los colores de Contabilidad son los del Dashboard: azul lo que entra, gris
  lo que sale, morado el saldo; cabecera de tabla clara.
