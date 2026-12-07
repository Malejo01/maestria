# BA4 · Reglas de alerta en Sentry (pasos para Mauro)

Lo que BA4 dejó en el código: los errores de IA llegan a Sentry con los tags `uso`, `proveedor` y `modelo`, `error_kind` y un fingerprint propio. Un issue por uso y proveedor, no uno por mensaje. Los eventos salen sin nombres de alumnos, respuestas, emails, contenido de preguntas ni cuerpos de pedidos (`lib/sentry-scrub.ts`).

## Qué tags hay
| Tag | Valores | Para qué |
|---|---|---|
| `error_kind` | `ai_no_disponible` (fallaron los dos proveedores), `ai_provider` (falló uno, sin tipar), `ai_schema` (el modelo contestó algo que no cierra), `ai_budget`, `route`, `file_parsing` | El tipo de problema |
| `uso` | `generar_cuestionario`, `corregir`, `pista`, `leer_programa`, `extraer_programa`, `guia_programa`, `corregir_tipos`, `revancha`, … (`USOS_IA` de `lib/modelos-ia.ts`) | Qué función de la app |
| `proveedor` | `google`, `anthropic`, `desconocido` | Quién falló |
| `modelo` | id del modelo principal | Qué modelo |
| `status_proveedor` | `429`, `503`, … | El código HTTP que devolvió el proveedor (si lo hubo) |

Fingerprints: `['ia-no-disponible', uso, proveedor, clase]`, `['ia-proveedor', uso, proveedor, clase]`, `['ia-esquema', uso, proveedor]`. La `clase` es `429` (cupo), `5xx` (caído), otro código o `sin-status`: un cupo agotado y una caída son issues distintos porque se arreglan distinto.

Solo se etiquetan como IA los errores del SDK de IA (429, 5xx, cuota, red). Un corte de la base o un 404 de modelo mal configurado quedan como errores comunes (`error_kind:route`): tienen que verse como lo que son.

## Paso a paso (Sentry web)
1. Entrá al proyecto de MaestrIA → **Alerts** → **Create Alert** → **Issues**.
2. Entorno: `production`. Acción de todas: «Send a notification to» tu mail (o el canal que uses).
3. Creá estas tres reglas:

**Regla 1 · La IA se cayó (urgente)**
- When: «A new issue is created» **o** «The issue changes state from resolved to unresolved».
- If: «The event's tags match» `error_kind` igual a `ai_no_disponible`.
- Frecuencia de acción: una vez cada 30 minutos por issue.
- Cada uso afectado es un issue distinto: sabés cuál se rompió (por ejemplo `pista` o `generar_cuestionario`).

**Regla 2 · Un proveedor degradado**
- When: «The issue is seen more than 20 times in 10 minutes».
- If: tag `error_kind` igual a `ai_provider`.
- Quiere decir que un proveedor falla seguido aunque el respaldo esté salvando los pedidos.

**Regla 3 · El modelo contesta cosas raras**
- When: «The issue is seen more than 30 times in 1 hour».
- If: tag `error_kind` igual a `ai_schema`.
- Señal de que cambió el modelo o el prompt.

4. Búsquedas guardadas (Issues → Search → Save as):
   - `error_kind:ai_no_disponible is:unresolved`
   - `uso:pista is:unresolved`
   - `error_kind:ai_schema` agrupado por `proveedor`.
5. Los umbrales (20 en 10 minutos, 30 en una hora) son una sugerencia: ajustalos con el volumen real de la primera semana.
6. Para probar una regla: Alert → la regla → «Send Test Notification».

## Qué verificar después de prender las alertas
- Que en un evento real de IA aparezcan los tags `uso`, `proveedor` y `modelo`.
- Que en el detalle del evento (Additional Data, Request, Breadcrumbs) figure `[Filtrado]` donde hubiera nombres, respuestas o preguntas.
- Que un cuerpo de pedido llegue como `[Filtrado]` y que un error de esquema (Zod) muestre solo la ruta y el código (por ejemplo `invalid_type en questions.0.text`), nunca el valor.
- Si ves un dato personal en un evento, avisá: se agrega su clave a `SENSITIVE_KEYS` en `lib/sentry-scrub.ts` con un test.
