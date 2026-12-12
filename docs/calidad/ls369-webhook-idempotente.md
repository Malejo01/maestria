# LS369 · El webhook de Mercado Pago ante avisos repetidos, desordenados o ajenos

Revisión de `app/api/pagos/mercadopago/route.ts` y `procesarNotificacion` (lib/pagos-server.ts). Todo con la API y la base simuladas: nada contra Mercado Pago real (BQ1 sigue bloqueado sin credenciales TEST-).

## Las tres preguntas

**1. El mismo aviso dos veces a la vez: ¿se acredita dos veces?** No. El paso a «aprobado» es un único `UPDATE ... WHERE estado <> 'aprobado' RETURNING`: la base lo serializa por fila, así que solo una de las dos recibe la fila y acredita; la otra recibe `ya_estaba`. Ya había tests (BQ2: «dos notificaciones que llegan a la vez», «tres veces»); no hace falta una restricción en la base. Los pasos de después (premio de referido, uso del código, hito) cuelgan de esa misma fila devuelta.

**2. «approved» después de «refunded».** El aviso no trae el estado: el webhook consulta el pago a la API y manda lo que Mercado Pago dice *ahora*. Si el aviso viejo («approved») llega tarde pero el pago ya figura reembolsado, no acredita; si figura aprobado, acredita una sola vez (test nuevo). El caso inverso, **«refunded» después de acreditar**, deja la fila «aprobada» y el plan vigente (el `UPDATE` de los estados no aprobados no toca lo aprobado, a propósito: un rechazo tardío no puede desacreditar). Antes eso era silencioso: se perdía la plata devuelta sin que nadie se enterara.

**3. Un id de pago ajeno o inventado.** No puede acreditar nada: (a) la firma cubre el `data.id`, sin ella 401; (b) el pago se consulta con NUESTRO token, así que un id que no es de nuestra cuenta da 404 (200 con `ok:false` y Sentry); (c) la fila sale del `external_reference` que pusimos nosotros al crear la preferencia; (d) un pago de otra fila o de otro monto no acredita (BQ2b: moneda y monto tienen que coincidir). Había un hueco menor: `Number(external_reference)` aceptaba `'4.1e1'`, `'0x29'`, `' 41 '` (daban 41) y un número mayor que int4 hacía fallar el UPDATE.

## Cambios (lib/pagos-server.ts)

1. `external_reference` solo con dígitos y dentro de int4 (`idPositivoDeRuta`); si no, `desconocido` sin escribir.
2. Aviso a Sentry `reembolsoDeUnPagoAcreditado` cuando llega «refunded»/«charged_back» de una fila ya acreditada. No cambia el estado.
3. Aviso a Sentry `pagoDuplicado` cuando llega un pago aprobado con OTRO `mp_payment_id` contra una fila ya acreditada: la persona pagó dos veces y el segundo cobro quedaba sin rastro (respondía `ya_estaba`). El aviso repetido del mismo pago no avisa.

Ambos avisos son una lectura (`SELECT mp_payment_id FROM pagos`) que no lanza nunca: si falla, va a Sentry y el webhook sigue. Sin migración.

Tests nuevos en `app/api/pagos/mercadopago/route.fallas.test.ts` (bloque «LS369»): reembolso y contracargo después de acreditar (avisa, el plan sigue); reembolso sin acreditar (no avisa); approved tras refunded (acredita una vez); segundo pago aprobado (no acredita, avisa); mismo pago repetido (no avisa); ocho `external_reference` inválidos (no escribe); pago de 10.000 contra la fila de 20.000 de otra persona (no acredita a ninguna).

## Decisiones para Mauro

- **Reembolso de un pago acreditado: ¿se baja el plan?** Hoy no (se avisa). Desacreditar automáticamente exige decidir si se quitan los días, el pase, el premio del referido y el uso del código; mejor decidirlo antes de automatizarlo.
- **Cobro doble:** hay que devolver el segundo pago desde el panel de Mercado Pago; el aviso dice cuál.

## Restricción en la base: no hace falta, solo endurecimiento opcional

No encontré una carrera real. Como defensa en profundidad, para la 074 o la siguiente libre (no se corrió):

```sql
-- NNN-pagos-mp-payment-id-unico.sql (propuesta)
CREATE UNIQUE INDEX IF NOT EXISTS pagos_mp_payment_id_aprobado_uidx
  ON pagos (mp_payment_id) WHERE estado = 'aprobado' AND mp_payment_id IS NOT NULL;
```

Impediría que un mismo pago de Mercado Pago figure aprobado en dos filas. Válvula: la ruta no depende del índice (si no existe, la app funciona igual); antes de crearlo hay que comprobar que no haya duplicados (`SELECT mp_payment_id FROM pagos WHERE estado='aprobado' GROUP BY 1 HAVING count(*)>1`), porque si hay, el `CREATE` falla.

## Verificación

`npx vitest run app/api/pagos lib/pagos` y los tests que mencionan pagos-server: 114 y 96 verdes; `tsc` y eslint limpios.
