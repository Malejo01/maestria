# LS375 · El cron y las tareas programadas

Rutas revisadas: los tres cron de `vercel.json` (`/api/cron/respaldo`, `/api/cron/aviso-semanal`, `/api/cron/mails-docente`) y `POST /api/teacher/programs/cleanup-temp`, que también usa `CRON_SECRET` (no está en vercel.json: hoy no lo llama nadie). Todo con mocks: no se disparó ningún cron ni se mandó un mail.

## Las cinco preguntas

| Pregunta | Resultado |
|---|---|
| ¿Secreto con comparación de tiempo constante? | Los tres cron usan `pedidoAutorizado` (lib/respaldo.ts): compara el `Bearer <secreto>` carácter a carácter con XOR, sin cortar en el primer distinto; solo el largo se ve (no es secreto). Sin secreto cargado, 401. **Hueco corregido:** `cleanup-temp` comparaba con `!==` (corta en el primer carácter distinto). Ahora usa `pedidoAutorizado`. |
| ¿Dos corridas a la vez o reintento? | Idempotentes: `aviso-semanal` guarda el aviso con clave de la semana (conflicto → `yaEstaban`) y el mail con `reservarEnvio` (INSERT que falla si la clave existe) más `Idempotency-Key` de Resend; `mails-docente` igual, una clave por mail (`unico`, el día, el día evaluado para la alerta de gasto); `respaldo` escribe el mismo nombre del día con `allowOverwrite` (la segunda pisa a la primera con el mismo contenido). No hay carrera real: no hace falta restricción en la base. |
| ¿Corte de tiempo antes del límite? | `aviso-semanal`: sí (240 s sobre 300, LS anterior). **`mails-docente`: no tenía.** Revisa hasta 2000 candidatos y los que no corresponden no cuentan para el tope de mails, así que con muchos docentes podía pasarse de los 300 s y Vercel la mataba a mitad de un mail. Ahora corta a los 240 s en la bienvenida, en los «tu alumno practicó» y en los de seguimiento, y devuelve `cortadoPorTiempo: true`. Lo que queda se retoma al día siguiente (las ventanas son de varios días y cada mail tiene su clave). `respaldo` (60 s): ver «Para decidir». **También sin corte:** la alerta de gasto llamaba a Resend sin timeout; ahora lleva el mismo de 20 s que los mails de docente. |
| ¿Avisan a Sentry si fallan a mitad de camino? | Sí, cada docente y cada mail que falla se captura con su `operation` (`docente`, `mail`, `correrMailsDelDocente`, `pendientes`, `alerta_gasto`, `limpiar_viejos`...). **Hueco corregido:** un corte por tiempo (en aviso semanal y en mails) solo aparecía en el JSON de la respuesta, que nadie lee: ahora genera un aviso `cortadoPorTiempo` con cuántos docentes quedaron sin procesar. |
| ¿Un GET anónimo puede dispararlas? | No: `/api/cron` es público en el proxy a propósito (cada ruta exige su secreto), y sin `Authorization: Bearer <secreto>` da 401 antes de leer nada. Un Bearer vacío, `Bearer undefined` (secreto sin cargar) o con otra mayúscula también dan 401. `respaldo` además se niega fuera de producción (403, LS305). |

## Corregido (un test cada uno)

1. `cleanup-temp`: comparación de largo fijo (`app/api/teacher/programs/cleanup-temp/route.test.ts`: 5 cabeceras malas, secreto vacío y el caso feliz; la ruta no tenía test).
2. `mails-docente`: corte a los 240 s con `cortadoPorTiempo` (3 tests en `lib/mails-bienvenida-server.test.ts`: corta entre docentes, no corta si hay tiempo, frena los «tu alumno practicó»).
3. Alerta de gasto: timeout a Resend (`lib/gasto-ia-alerta-server.test.ts`).
4. Aviso a Sentry del corte, en las dos rutas (`app/api/cron/aviso-semanal/route.test.ts` y `.../mails-docente/route.test.ts`, con y sin corte).
5. Candado `tests/crons-con-secreto.test.ts`: cada cron de vercel.json existe, es GET, usa `pedidoAutorizado` y declara `maxDuration`; ninguna ruta de `app/api` compara `authorization` con `===`/`!==`.

## Para decidir (sin cambiar)

- **El respaldo (60 s)** arma toda la base en memoria, la comprime y la sube. No tiene corte propio: si la base crece y se pasa, Vercel lo mata sin que corra el aviso a Sentry (la salud del sistema lo mostraría como «último respaldo viejo»). Propuesta: subir `maxDuration` (sujeto al plan de Vercel, no lo toqué) o partir el respaldo por tablas en varios archivos. Hoy no hay medición del tiempo real.
- **Respuestas 401/503 informativas:** `aviso-semanal` y `mails-docente` dicen `configurado: true/false` y `respaldo` lista las variables que faltan (`faltan`) a cualquiera que lo pida sin secreto. No permite disparar nada, pero cuenta qué está configurado. Lo dejé: lo usan los avisos de «falta cargar» de /admin/salud; si se prefiere, devolver ese detalle solo con el secreto correcto.
- **`cleanup-temp`** no está en vercel.json: los archivos temporales de programas no se limpian solos. Si se quiere, agregar un cron (POST no lo permite Vercel Cron: habría que pasarlo a GET).
- Sin migraciones.

## Verificación

`npx vitest run app/api/cron app/api/teacher/programs tests/crons-con-secreto lib/respaldo lib/mails lib/gasto-ia`: verdes; `tsc` y eslint limpios.
