# LS318 · Errores que se tragan en silencio

Barrido de `lib/*-server.ts` y `app/api/**` (sin tests) el 11/12/2026, sobre `loop4/integracion`. Se contaron 559 manejadores de error (`catch` y `.catch(...)`). 382 ya relanzan, registran (`captureRouteFailure`, `console.*`) o ponen en cola; quedan 177 sin registro. De esos:

- **76** son `req.json().catch(() => null)` y parecidos: el cuerpo mal formado se contesta con 400 (clase a, no se tocan).
- **101** se revisaron uno por uno (tabla de abajo).

Clases: **(a)** válvula de migración o documentada, queda; **(b)** degradación a propósito, queda pero avisa a Sentry; **(c)** escritura o dato que se pierde sin que nadie se entere: bug.

Lo que se manda a Sentry/logs: `captureRouteFailure(error, { endpoint, operation })` (como los vecinos; el `beforeSend` lo pasa por `scrubEvent`) o `errorParaLog(error)` en `console.error` (solo nombre, código y causa, nunca el objeto). Ningún dato de personas ni de alumnos viaja en el contexto: solo el nombre de la operación.

## Qué se arregló

Tests nuevos (5, vistos en rojo con el código viejo): `lib/errores-silenciosos.test.ts` (feedback, lectura de feedbacks, evento a Meta) y `lib/ai-guard-cerrar.test.ts` (`cerrarComoFallida`, y que no imprima el objeto del error). Los demás avisos (clase b) son una línea de `captureRouteFailure` sin cambio de respuesta; no llevan test propio, y los 76 archivos de test que tocan estos módulos siguen verdes.

| Archivo | Qué se perdía | Clase | Arreglo |
|---|---|---|---|
| `lib/pagos-server.ts` (`dejarParaReintentar`) | Un pago aprobado cuya acreditación falló no volvía a «pendiente»: no se reintenta solo, y nadie lo sabía | **c** | `captureRouteFailure(... 'dejar_para_reintentar')` |
| `lib/pagos-server.ts` (cancelar pendiente, cancelar canje, liberar uso del código) | Fila de pago huérfana o uso de un código no devuelto; el error original sí se relanzaba, el secundario no | **c** | `captureRouteFailure` en los tres, mismo relanzamiento |
| `lib/gasto-ia-alerta-server.ts` | La alerta de gasto de IA por mail que no salió (exactamente la que nadie echa de menos) | **c** | `captureRouteFailure(... 'enviar_alerta')` |
| `lib/hitos-server.ts` (`alInsertar`) | El evento de conversión a Meta que falla se perdía | **c** | `captureRouteFailure(... 'evento_del_hito')` |
| `lib/respuestas-reveladas-server.ts` (`guardarFeedback`, `feedbacksDelIntento`) | El feedback de la corrección que no se guardaba o no se leía | **c** / **b** | `captureRouteFailure` en las dos |
| `app/api/quiz/pista/route.ts` (devolver el cupo, anotar apartados) | El alumno se quedaba sin el cupo de pista; el gasto del verificador sin anotar | **b** / **c** | `captureRouteFailure` en las dos |
| `lib/ai-guard.ts` (`cerrarComoFallida`) | Una fila de `ai_usage_log` quedaba `pending` y falseaba el gasto del día | **b** | `console.error` con `errorParaLog`; arregla de paso a `explain-error` y a los que ya lo usan |
| `app/api/teacher/programs/extract/route.ts` (2), `.../guide/route.ts` (1) | Mismo cierre de fila de uso, con `try/catch` vacío propio | **b** | Usan `cerrarComoFallida` (misma respuesta) |
| `lib/dividir-parrafo-server.ts` | La IA que divide temas falla y el tema queda sin dividir, sin saberlo | **b** | `captureRouteFailure` con `uso: 'dividir_parrafo'` |
| `lib/borrador-docente-server.ts` (`frenoPorBorrador`), `lib/destinatarios-server.ts` (`sinChequeo`) | El 503 «no pudimos saber» salía sin dejar rastro de por qué | **b** | `captureRouteFailure` con `status: 503` |
| `lib/mails-bienvenida-server.ts` (`rolYAltaDe`) | Sin leer el rol no sale el mail de bienvenida y nadie lo notaba | **b** | `captureRouteFailure` |
| `app/api/teacher/correcciones/[answerId]/sugerir/route.ts` | Cualquier error de la base se devolvía como 409 «todavía no disponible» | **b** | Se avisa salvo `42P01`/`42703` (la válvula de verdad) |
| `app/api/teacher/alumnos/[userId]/informes/route.ts` (examen) | El examen del informe no se leía y salía vacío | **b** | `captureRouteFailure` |
| `lib/esta-semana-server.ts` (tres lecturas que dan `0` o `[]`) | «Hoy» mostraba 0 por corregir sin que nadie viera que la consulta había fallado | **b** | `captureRouteFailure` en cada una |
| `lib/repaso-server.ts` (`quizzesRindibles`) | `null` deja afuera todo lo que viene de una tarea: un repaso vacío sin causa | **b** | `captureRouteFailure` (la respuesta no cambia) |
| `app/api/student/viewer/route.ts` | Ante una caída de la base contestaba «sin sesión» sin rastro | **b** | `captureRouteFailure` |
| `lib/practica-extra-server.ts` (`planVencido`) | Si falla, se sigue como plan no vencido | **b** | `captureRouteFailure` |

Las respuestas HTTP y los valores devueltos no cambian en ninguno. Los mocks de `extract` y `guide` (tests existentes) ahora exponen `cerrarComoFallida`.

## Qué queda como está, por archivo

### (a) Válvula de migración o documentada

| Archivo | Sitios | Nota |
|---|---|---|
| `lib/hitos-server.ts` | `tieneLa064`, `tieneLa067`, `marcarHito` (sin cookie), `marcarRegistro` | Válvulas con recuerdo del fallo (10 s) |
| `lib/respuestas-reveladas-server.ts` | `tieneLa057`, `tieneLa070` | Válvula |
| `lib/en-vivo-server.ts`, `lib/pistas-en-tareas-server.ts`, `lib/diagnostico-server.ts` (`tieneLa062`), `lib/materia-personal-server.ts` (`tieneLa068`), `lib/banco-guardadas-server.ts`, `lib/borrador-docente-server.ts` (`tieneLa0xx`), `lib/materia-de-ejemplo-server.ts`, `lib/instituciones-server.ts`, `lib/email/preferencias-server.ts`, `lib/tipos-moodle-server.ts` | una cada uno | Válvulas `tieneLaNNN` |
| `lib/avisos-docente-server.ts` (3), `lib/banco-server.ts` (1), `lib/avisos-guardados-server.ts` (1) | `.catch(() => [])` | Comentados como «sin la 0xx, ninguno»; ver nota 1 |
| `lib/planes-server.ts`, `lib/materia-personal-server.ts` (`materiaPersonalDelAlumno`), `lib/valoraciones-server.ts` | `null`/`false` | Lecturas opcionales con la válvula en el comentario |
| `lib/ayuda-server.ts`, `lib/novedades-server.ts` (2) | `null`/`[]` | Archivos `.md` que faltan o están mal armados: documentado |
| `lib/respaldo-server.ts` (2), `lib/salud-server.ts` | `null`/vacío | Páginas de admin; el segundo es la lectura de Sentry en sí |
| `lib/origen-server.ts`, `lib/modalidad-server.ts`, `lib/navegacion-del-docente-server.ts`, `lib/titulo-de-tarea-server.ts`, `lib/ingreso-email-server.ts`, `lib/email/enviar-server.ts` (`entornoDeLaBase`) | `null`/vacío | Lecturas de cookie o de una fila de apoyo, «nunca lanza» documentado |
| `lib/grado-server.ts`, `lib/practica-temas-server.ts`, `lib/practica-invitado-server.ts` | valor por defecto | Degradación documentada (ver nota 2) |
| `lib/extraer-preguntas-server.ts`, `lib/programas-compartidos-lectura-server.ts` (`fallo = true`) | cae a otra vía | El parser roto sigue al modelo; el fallo se refleja en el resultado |
| `app/api/avisos-mail/baja/route.ts`, `app/api/admin/programas/[clave]/route.ts`, `app/api/teacher/banco/importar/route.ts`, `app/api/explain-error/devolucion.ts` (`new URL`) | `JSON.parse`/`URL` mal formado | Entrada del usuario: 400 o el camino común |
| `app/api/explain-error/route.ts` (6), `app/api/generate-quiz/route.ts` (4), `app/api/teacher/programs/extract/route.ts` (cerrar el stream), `.../guide/route.ts` | cancelación del navegador, `controller.close()` ya cerrado | El stream ya estaba cerrado o cancelado: no hay nada que avisar |
| `app/api/quiz/save-result/route.ts` (`after` fuera de un pedido) | cae a `void` | Documentado: `after` solo existe dentro de un pedido de Next |
| `app/api/user/profile/route.ts` (2) | cae a `void` | Idem |
| `lib/pagos-server.ts` | — | Ver arriba, ya registrados |

### (b) con aviso previo o ya registrados por el vecino

| Archivo | Nota |
|---|---|
| `lib/email/enviar-server.ts` (`.catch(() => undefined)` tras cerrar el envío) | El error de fondo se registra justo después con `captureRouteFailure`; el secundario es solo el cierre de la fila |
| `app/api/teacher/grupos/.../generar/route.ts` (`liberarGeneracion().catch`) | Idem: el `captureRouteFailure` del error original va en la línea siguiente |
| `app/api/teacher/quizzes/[id]/regenerate-question/route.ts` (el verificador lanza) | Cae a «sin_verificar» con motivo explícito en la respuesta; el uso queda anotado por `anotaciones` |
| `lib/pagos-server.ts`/`lib/hitos-server.ts` | ver «Qué se arregló» |

### Sin tocar a propósito

- `app/api/teacher/programs/route.ts` (los dos `catch` anidados): reintento con una consulta más vieja si falta una columna; es una válvula, y si también falla sube el error.
- `lib/repaso-server.ts` (`diasAlExamenDeLaMateria`): `null` es «sin fecha de examen», el repaso sigue con los intervalos de siempre.

## Notas para decidir (no cambiadas)

1. **Las válvulas `tieneLaNNN` tragaban cualquier error (resuelto en LS318b).** Corrección a lo que dije al principio: casi todas preguntan con `to_regclass` o `information_schema`, que no fallan cuando falta la tabla o la columna (devuelven vacío); un error ahí siempre era la base (red, timeout). Y la mayoría ya no recordaba el fallo: devolvía `false` para ese pedido y el siguiente volvía a preguntar. Lo que sí pasaba: no avisaba a nadie, y `tieneLa067` tomaba el error por un «no» y lo recordaba 5 minutos. LS318b: helper `lib/valvula-de-migracion.ts` (avisa a Sentry sin datos, una vez por minuto y por válvula, y no avisa ante 42P01/42703), usado en las 13 válvulas que tragaban el error; `tieneLa067` ya no recuerda el fallo. Quedan, a propósito, los 10 segundos de memoria del fallo de `tieneLa064` y `tieneLa066` (para no insistirle a una base caída).
2. **`practicasQueQuedanAlInvitado` devuelve el tope entero si falla** (le da más prácticas al invitado de las que le tocan). Es la elección de «no bloquear»; si la base cae, el guard de IA tampoco deja pasar. Lo anoto por si se prefiere cerrar.
3. Los `.catch(() => [])` de `avisos-docente-server` y `banco-server` (pagos, premios, alertas, guardadas) dicen «sin la 0xx, ninguno» pero también tragan fallos reales; mismo criterio que la nota 1.
