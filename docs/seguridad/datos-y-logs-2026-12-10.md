# Datos de menores y logs (BL2) · 10/12/2026

Repo público: este documento no lleva detalle explotable.

| Qué se revisó | Estado | Archivo |
|---|---|---|
| Logs del servidor (`console.*` en `app/` y `lib/`): nombre, email, respuesta, texto de pregunta, body | Corregido. Los logs que imprimían el texto de una pregunta (descartes del generador) o fragmentos de la respuesta del modelo ahora imprimen solo el largo. Los errores del SDK de IA ya no se imprimen enteros (arrastran el pedido): se usa `errorParaLog` (nombre, código, mensaje corto sin emails ni citas largas; los de esquema, solo ruta y código). | `lib/log-seguro.ts`, `lib/quiz-generation.ts`, `lib/modelos-ia.ts`, rutas de `app/api/quiz/*`, `app/api/ayuda`, `app/api/teacher/*`, `lib/ai-usage.ts` |
| Test que impide volver atrás | Nuevo: ningún log con texto de pregunta/respuesta/email; los archivos que llaman a la IA no pasan el objeto del error | `tests/datos-y-logs.test.ts` |
| Sentry (`beforeSend`) en servidor, edge y navegador | Correcto: las tres usan `scrubEvent` (eventos y transacciones), `sendDefaultPii: false`, replays en 0. Borra email, usuario, IP, cuerpo, cookies, encabezados y datos de breadcrumbs y spans. Ya tenía tests extensos; se sumó un test que fija el cableado de las tres configuraciones. | `lib/sentry-scrub.ts`, `lib/sentry-scrub.test.ts`, `tests/datos-y-logs.test.ts` |
| `captureConsoleIntegration` (los `console.error` van a Sentry) | Cubierto: lo que sale por `console.error` ya es el texto saneado, y además pasa por `scrubEvent`. | `sentry.server.config.ts` |
| `ai_usage_log` | Correcto: solo usuario, si es invitado, endpoint, modelo, estado, tokens, costo y conteos de preguntas. Sin prompt, respuesta ni email. Test con lista cerrada de columnas. | `lib/ai-usage.ts`, `tests/datos-y-logs.test.ts` |
| Lo que se manda a los modelos | Sin nombres ni emails de alumnos en ningún prompt (pistas, respuesta corta, TP/ensayo, revancha, corrección de tipos, «cómo hago»). Se manda solo lo necesario: la pregunta, la clave y la respuesta del alumno cuando hay que corregirla. Nada para recortar. | `lib/pista-ia.ts`, `lib/ensayo-ia.ts`, `lib/trabajo-practico-ia.ts`, `app/api/quiz/grade-short-answer/route.ts`, `app/api/quiz/revancha/route.ts` |
| `anonymize-staging` frente a las migraciones 063–068 | Faltaban 4 columnas, ahora cubiertas: `gasto_anuncios.cargado_por` (guardaba el email de quien cargó el gasto, que el chequeo de `users` no ve), `hitos_docente.ref`, `instituciones.nombre` y `invitaciones_institucion` (hash de tokens de invitación, se borran). Cada bloque se omite si la tabla no existe. | `scripts/anonymize-staging.ts`, `tests/anonimizacion-staging.test.ts` |
| Test de columnas nuevas | Toda columna TEXT nueva de 063–068 tiene que estar clasificada (anonimizada o sin datos personales); una columna nueva sin clasificar rompe el test. | `tests/anonimizacion-staging.test.ts` |

## Pendiente o para decidir

- `grade-short-answer` devuelve al propio alumno `details` con el mensaje del error. No es una filtración hacia terceros, pero conviene no mostrarlo en pantalla.
- La base de producción ya tiene `gasto_anuncios.cargado_por` con el email de quien cargó el gasto: es dato del administrador, no de menores. No se tocó.
- El chequeo `assertAnonymized` solo mira `users.email`; la tabla `gasto_anuncios` era un caso que se le escapaba. Los siguientes campos con email en otras tablas dependen de esta lista.
