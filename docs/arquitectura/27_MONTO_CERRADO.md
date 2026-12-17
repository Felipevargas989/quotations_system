# 27 · El monto cerrado

> 17-12-2026. Rama `feature/monto-cerrado`, migración 254. **EN PRODUCCIÓN desde el 17-12-2026** (Felipe: *"Mandemos la producción"*); la 254 en las dos bases.

## 1. El problema

Una licitación trae cosas particulares y un precio ya adjudicado. Después el cliente cambia la cantidad y se sigue cobrando lo mismo. La 883 bajó la cena de 160 a 100 personas y se cobran los $11.890.000 adjudicados.

Hasta hoy el total salía solo de los servicios. Para llegar al precio adjudicado había que inventar un servicio en el catálogo. Felipe: *"no puedo estar creando y sacando productos cada vez para cada licitación"*.

## 2. Cómo funciona

| Qué | De dónde sale |
|---|---|
| Lo que se cobra | `quotations.monto_cerrado`, con IVA y sin propina. NULL = como siempre |
| Lo que se sirve | Los servicios y las personas de cada caja, que se cambian libres. Los leen la Ficha de Cocina y Compras |
| La diferencia | «Ajuste por monto cerrado» = monto cerrado − precio de lista. Se calcula, no se guarda. Puede ser a favor o en contra |
| Lo particular de las bases | El servicio estándar más una nota. Nunca un servicio nuevo |

La cuenta vive en `computeMoney` (`api-rest/src/quotations/utils/money.ts`), la misma para el motor y las pantallas. El total guardado es el cerrado, así que las cuotas, la factura, el saldo y la caja lo siguen sin cambios: la cascada del flujo 05 solo corre si el total cambia.

## 3. Reglas

1. **Monto cerrado o descuento, nunca los dos.** Con monto cerrado, los dos campos del descuento se guardan en 0 (`verifyMoney` lo exige).
2. **Lo pone, lo cambia y lo quita solo administración** (`revisarMontoCerrado`, 403 a los demás), porque pasa por encima del tope de descuento del cargo. Los otros cargos pueden cambiar servicios y personas.
3. **Al prenderlo parte en el total de hoy**: prenderlo no mueve plata.
4. **El cliente ve un solo precio.** La hoja, el portal y el correo nombran los servicios sin su precio, sin el ajuste y con Neto, IVA y Total. Lo propuso Claude y Felipe lo aprobó el 17-12-2026.
5. **Duplicar no lo copia**: es de ese negocio.
6. **BelIA** cambia personas y servicios sin mover el total, no propone descuentos sobre una con monto cerrado y no lo pone ella.
7. **Oportunidades:** si la oferta supera el catálogo, la nota dice que se use el monto cerrado (antes decía «Agrégalo para cuadrar»). Si la oferta es menor, sigue el descuento, que quita un monto cerrado anterior.

## 4. Dónde está

- Motor: `quotations/monto-cerrado.ts`, `utils/money.ts`, `hoja-publica.ts`, `correo-cotizacion.ts`.
- Pantalla: `components/servicios/PrecioDeLaCotizacion.tsx`, la misma tarjeta en el cotizador y en Post-Venta → Servicios.
- Pruebas: `quotations/tests/unit/monto-cerrado.spec.ts` y `PrecioDeLaCotizacion.test.tsx` y `ServiciosTab.montoCerrado.test.tsx` (la pantalla entera con la 883).

## 5. El orden al publicar

La migración 254 **antes** del motor, después el motor (main) y la vitrina. Para volver atrás, al revés (ver la reversa).
