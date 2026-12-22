# EQB4.5 · Rendimiento del lado docente

Medido el 22/12/2026 (horas en UTC; el local es UTC-3) contra el **build de producción** de `loopB/integracion` (EQB1 a EQB5, sin volver a construir), servido con `next start -p 3401` y las variables de `.env.staging.local` (base de staging, `deployment_env = staging`). Docente `eqb-laura-1` (curso, 24 alumnos). Sin datos reales.

## Cómo se midió

- **Entrada**: el ingreso de desarrollo no existe en `next start`, así que se sacó la cookie `authjs.session-token` del dev de `:3400` (`/api/auth/csrf` + `POST /api/auth/callback/dev`) y se reusó en `:3401` (mismo `AUTH_SECRET`, `http`). **Anduvo.** Todas las pantallas cargaron con su `<h1>` y sin redirección.
- **Navegador**: Playwright con Chromium, 390×844 móvil, caché desactivada. Por CDP: `Network.emulateNetworkConditions` con 400 ms, 400 kbps de bajada y de subida (50 KB/s); `Emulation.setCPUThrottlingRate` en 4.
- **Corridas**: una de calentamiento sin throttle (para no medir el arranque en frío del servidor) y **tres medidas por pantalla; la tabla es la mediana**. Hora de cada una en la tabla. La máquina tenía algo de carga de tests de otro agente: las tres corridas de cada pantalla dan valores muy parecidos (LCP con diferencia de ±0,5 s), así que no se nota, pero no se la midió.
- **LCP**: `PerformanceObserver` `largest-contentful-paint`. **TTFB**: `responseStart` de la navegación. **TTI aproximado**: el mayor entre FCP, `domContentLoaded` y el fin de la última long task (`PerformanceObserver longtask`); es una cota, no el TTI de Lighthouse. **JS** y **peso**: bytes de red (`encodedDataLength` de CDP) de los scripts y de todo, hasta 2 s sin pedidos pendientes.
- **Ojo con el TTFB**: Chromium aplica la latencia emulada al tráfico de red, pero contra `localhost` el documento llega con ~220 ms. Sirve para comparar pantallas entre sí, no como número absoluto de un 3G real (sumaría unos 800 ms más).

## Una tabla por pantalla (mediana de 3, 390 px, 3G + CPU ×4)

| Pantalla (URL) | LCP | TTFB | TTI aprox. | JS | Peso total | Pedidos | Corridas (UTC) |
|---|---|---|---|---|---|---|---|
| **Hoy** `/teacher` | **19,1 s** | 0,22 s | 18,7 s | 521 KB | 693 KB | 78 (14 a `/api`) | 08:03:50 · 08:04:12 · 08:04:35 |
| **Mis tareas** `/teacher?seccion=tareas` | **20,8 s** | 0,47 s | **23,3 s** | **699 KB** | **873 KB** | 75 (11 a `/api`) | 08:05:07 · 08:05:33 · 08:06:00 |
| **Corregir** `/teacher/correcciones` | 4,4 s | 0,51 s | 18,7 s | 490 KB | 667 KB | 58 (8) | 08:06:31 · 08:06:53 · 08:07:15 |
| **Grupo con «Quién hizo»** `/teacher/grupos/1161?pestaña=tareas&tarea=1323` | 3,3 s | 0,23 s | 20,7 s | 488 KB | 681 KB | 76 (18) | 08:07:49 · 08:08:13 · 08:08:36 |
| **Banco** `/teacher/banco` | 3,3 s | 0,22 s | 17,1 s | 502 KB | 667 KB | 60 (9) | 08:09:01 · 08:09:22 · 08:09:44 |
| **Ficha de un alumno** `/teacher/alumnos/eqb-alumno-02` | 4,4 s | 0,23 s | 17,5 s | 539 KB | 693 KB | 60 (7) | 08:10:12 · 08:10:33 · 08:10:54 |

Más datos de la misma tanda: FCP entre 2,7 y 3,0 s en todas; entre 10 y 15 *long tasks* por carga (2,0 a 3,0 s de bloqueo con CPU ×4); el documento HTML pesa 12 a 30 KB (el resto es JS y datos).

### Lo que dicen los números

1. **El JS es el cuello de botella en las seis pantallas.** Con 50 KB/s, 490 a 700 KB de JS son **10 a 14 s de descarga**, y eso fija el TTI en 17 a 23 s. El JS es casi el mismo en todas (los mismos 8 archivos grandes: 116, 82, 46, 44, 25, 22, 20 y 17 KB; el de 116 KB trae el cliente de Sentry y `browserTracingIntegration`). Mis tareas carga 180 a 210 KB más que el resto.
2. **Hoy y Mis tareas tienen el LCP más alto (19 y 21 s) porque el elemento más grande llega tarde.** En Hoy es la tarjeta «23 de 24 entregaron «EQB Tarea 1…»», que sale de `/api/teacher/esta-semana`: el navegador tiene que bajar el JS, hidratar y recién ahí pedir la API (1,6 a 2,3 s en el servidor de esta máquina). En Corregir, el Grupo, el Banco y la Ficha el LCP es un texto del HTML que ya viene del servidor (3 a 4 s).
3. **La ficha tarda ~3 s en el servidor** (38 consultas) pero el TTFB es de 0,23 s: el armazón sale antes. Bien.
4. **Pedidos del lado alumno en pantallas del docente**: `/api/student/viewer`, `/api/user/profile`, `/api/feedback/avisos` salen en todas, y Hoy suma `/api/quiz/history` (1,8 s en el servidor). Ninguna es de docente.

## Las 3 consultas más lentas (EXPLAIN (ANALYZE, BUFFERS), solo SELECT)

**Cómo**: se corrieron las funciones de lectura que usa cada pantalla (`planDelPanel`, `leerEstaSemana`, `avisosDelDocente`, `leerMandadas`, `ensayosParaCorregir`, `cortasParaRevisar`, `leerEnVivo`, `masErradasDeLaTarea`, `leerSeguimientoDelGrupo`, `leerBanco`, `leerFichaInicial`…) con un interceptor sobre `fetch` que **rechaza todo lo que no sea SELECT/WITH** (ninguna se bloqueó), se registraron las **120 consultas (81 distintas)** y se corrió `EXPLAIN (ANALYZE, BUFFERS)` de cada una. Se verificó `deployment_env = staging` con `resolveDbTarget` + `--env=staging` antes. Las rutas `GET /api/teacher/classrooms/[id]/report` y `/programs` tienen SQL en la propia ruta y no se pudieron ejecutar sin cambiar código: **quedan sin plan**.

**Resultado principal: ninguna consulta es lenta en la base.** La más lenta tarda 1,27 ms de ejecución; las 81 juntas suman 11,6 ms. El costo está en **cuántas** hay y en que van de a una por viaje de red (~190 ms por viaje desde esta máquina a Neon `us-east-1`).

| # | Consulta (función · pantalla) | Ejecución / planificación | Plan resumido |
|---|---|---|---|
| 1 | Mejor nota por alumno y tarea (`leerEstaSemana` · Hoy) | **1,27 ms** / 0,68 ms · 115 buffers | `GroupAggregate` → `Sort` → 2 `Hash Join`; `Seq Scan` en `classrooms` (3,39 de costo, 1 fila), `classroom_assignments` y `teacher_quizzes`; `Bitmap Index Scan idx_quiz_attempts_classroom`; 33 filas |
| 2 | Tareas mandadas con destinatarios (`leerMandadas` · Hoy y Mis tareas) | **0,86 ms** / 0,72 ms · 37 buffers | 7 `Seq Scan` (`classroom_assignments`, `classrooms`, `classroom_assignment_alumnos` ×3, `classroom_invitations`, `classroom_members`); `Nested Loop` ×3, `Sort`; 3 filas; subconsulta `to_jsonb(u) ->> 'modalidad'` |
| 3 | Última vez, intentos y práctica por alumno (`leerEstaSemana` · Hoy) | **0,73 ms** / 0,70 ms · 115 buffers | `GroupAggregate` → `Sort` → `Nested Loop`; `Seq Scan` en `classrooms`; `Bitmap Index Scan idx_quiz_attempts_classroom`; 69 filas → 23 |

Los `Seq Scan` son sobre tablas de 25 a 154 filas (`classrooms` 25, `classroom_members` 154, `classroom_assignments` 53, `teacher_quizzes` 86), donde el planificador elige bien; **no son un problema hoy**. Las tablas grandes (`quiz_attempts` 610, `quiz_answers` 4.899) van por índice. Con la escala de producción habrá que repetirlo: `classrooms(teacher_id)` y `classroom_assignments(classroom_id)` conviene confirmar que tengan índice.

**Dónde se va el tiempo de verdad: viajes de red a la base (consultas por pantalla, en el servidor, sin caché):**

| Pantalla | Consultas | Tiempo medido de las funciones |
|---|---|---|
| Ficha del alumno (`leerFichaInicial`) | **38** | **3,6 s** |
| Hoy (`leerEstaSemana` 30, `planDelPanel` 5, `avisosDelDocente` 12) | 50 | 1,4 s (plan) + 1,6 a 2,0 s (esta semana) + 0,8 s (avisos) |
| Grupo / Quién hizo (`leerEnVivo` 8, `masErradas` 3, `diagnósticos` 6…) | 22 | 0,76 s + 0,96 s + 1,1 s |
| Banco | 6 | 0,4 s |
| Corregir | 4 | 0,2 a 0,4 s |

Además: 15 de las 120 son comprobaciones de migración (`SELECT … LIMIT 0`, `information_schema`) y 10 usan `to_jsonb(fila) ->> 'columna'` (la válvula de migración), que obliga a armar el JSON de cada fila. Medido con `curl` sin throttle, las rutas más lentas son `/teacher/alumnos/…` (3,0 s), `/api/teacher/esta-semana` (1,7 a 2,4 s), `/api/quiz/history` (1,8 s) y `/api/teacher/grupos/1161/diagnosticos` (1,7 s).

**Reserva importante**: estos tiempos incluyen ~190 ms por consulta por la distancia entre esta máquina y Neon. `vercel.json` no fija `regions`, así que en producción dependerá de la región de la función; si cae en la misma que Neon (`us-east-1`), cada viaje será de pocos ms y el costo real de las 38 consultas de la ficha bajará mucho. **No se midió en Vercel.** El número de consultas sigue siendo la métrica correcta para compararlo.

## Las 3 mejoras propuestas

| # | Mejora | Archivo(s) | Esfuerzo | Qué se espera |
|---|---|---|---|---|
| 1 | **Bajar el JS inicial del panel docente** (hoy 490 a 700 KB, 10 a 14 s a 50 KB/s). Sacar del arranque lo que no hace falta para pintar: el cliente de Sentry y su `browserTracingIntegration` (cargarlo diferido con `Sentry.lazyLoadIntegration` o después de `load`); cargar con `next/dynamic` los paneles que no se ven de entrada (Mis tareas pesa 200 KB más, Quién hizo, diálogos de Mandar/Importar); sacar los pedidos de alumno (`/api/student/viewer`, `/api/quiz/history`) del panel docente. Verificar con `@next/bundle-analyzer`, porque el build es de Turbopack y no se pudo atribuir cada KB. | `instrumentation-client.ts`, `components/docente/use-panel-docente.ts`, `components/docente/panel-del-docente.tsx`, `lib/viewer-cliente.ts` | M | Es lo único que mueve el TTI (17 a 23 s). Cada 100 KB menos son unos 2 s |
| 2 | **Que «Hoy» y «Mis tareas» lleguen con «Esta semana» ya leída** (como se hizo con el plan en AQ1) y no por una API pedida después de hidratar: leer `leerEstaSemana` en el servidor con `<Suspense>`, así el LCP deja de esperar JS + API (hoy 19 a 21 s, contra 3 a 4 s de las pantallas que ya vienen del servidor). De paso, bajar sus **30 consultas** (varias repiten la lectura de `classroom_members` y `quiz_attempts` por grupo) a unas pocas con `Promise.all` o una sola consulta con CTE. | `app/(app)/teacher/page.tsx`, `lib/esta-semana-server.ts`, `components/docente/use-panel-docente.ts` | M | LCP de Hoy de ~19 s a ~4 s; la API de 1,7 a 2,4 s a menos de 0,7 s |
| 3 | **Ficha del alumno: 38 consultas a pocas.** `leerFichaAlumno` corre en serie y después `leerFichaInicial` abre 5 lecturas en paralelo con varias consultas cada una (`leerPreparacionDe`, `leerFicha`, `leerEstadoDelDiagnostico`, `leerGruposParaMandar`, `leerTareasParaMandar`). Agrupar en una sola ida con el modo batch de Neon (`sql.transaction([...])`, que ya expone `lib/db.ts`), y **cachear en memoria las comprobaciones de migración** (`tieneLa0xx`, `diagnosticoDisponible`, 15 de 120 consultas) con el mismo patrón que ya tiene `tieneLa061`. Mismo criterio para `avisosDelDocente` (12) y `planDelPanel` (5). | `lib/ficha-inicial-server.ts`, `lib/alumnos-docente-server.ts` (`leerFichaAlumno`), `lib/diagnostico-estado-server.ts`, `lib/mandar-a-alumno-server.ts`, `lib/diagnostico-server.ts`, `lib/links-personales-server.ts` | M a L | Ficha de 3,6 s a menos de 1 s en el servidor (medido con 190 ms por viaje) |

Mejora de baja prioridad (S): los `Seq Scan` sobre tablas chicas no hay que tocarlos hoy. Cuando haya datos de producción, repetir este EXPLAIN y mirar `quiz_answers` y `quiz_attempts` por docente.

## Qué no se pudo medir

- **Producción real / Vercel**: no se midió. Las cifras de servidor tienen el viaje de red de esta máquina a Neon.
- **`/api/teacher/classrooms/[id]/report`, `/api/teacher/programs`, `/api/teacher/avisos` (parte inline)**: SQL dentro de la ruta; no hay forma de ejecutarlo sin tocar la app, así que no tienen plan. Sí se midió su tiempo total con `curl` (report 1,0 a 1,4 s, programs 0,45 s).
- **Atribución exacta del JS por librería**: el build es de Turbopack y no hay `app-build-manifest`; se ve el tamaño de cada archivo por red, no qué módulos tiene adentro.
- **El TTI es aproximado** (long tasks + `domContentLoaded`), no el de Lighthouse; el TTFB emulado no suma toda la latencia contra `localhost`.

## Scripts (no van al repo)

`C:\Users\lizar\AppData\Local\Temp\claude\s\820074312063\scratchpad\eqb45\`: `medir.mjs` (Playwright + CDP), `traza.ts` (intercepta `fetch`, bloquea todo lo que no sea SELECT, hace EXPLAIN), `resultados.json`, `traza.json` (planes completos), `apis.out` (tiempos con `curl`).

`next start -p 3401` quedó **detenido**; el dev de `:3400` no se tocó.

## Después de EQB7 (22/12)

Mismas condiciones que arriba (390 px, CDP 400 ms, 400 kbps de bajada y subida, CPU ×4, caché desactivada, una corrida de calentamiento y 3 medidas, mediana), contra el build de `tanda-eqb7` con EQB7.1 a 7.4 integradas, sin reconstruir. `next start -p 3401` con `.env.staging.local` (staging), cookie del dev de `:3400`, docente `eqb-laura-1`. Corridas entre 09:19 y 09:27 UTC. Sin datos reales. Máquina con carga ajena sin medir; las diferencias menores de 1 s no son concluyentes.

### Tabla antes / después (mediana de 3)

| Pantalla | LCP antes → después | TTFB antes → después | TTI aprox. antes → después | JS antes → después | Peso antes → después | Pedidos antes → después |
|---|---|---|---|---|---|---|
| Hoy | 19,1 → **18,5 s** | 0,22 → **0,90 s** | 18,7 → 18,5 s | 520 → 520 KB | 693 → 687 KB | 78 → 71 |
| Mis tareas | 20,8 → **17,5 s** | 0,47 → 0,22 s | 23,3 → **17,9 s** | 699 → 520 KB | 873 → 686 KB | 75 → 70 |
| Corregir | 4,4 → 3,9 s | 0,51 → 0,24 s | 18,7 → 17,7 s | 489 → 489 KB | 666 → 668 KB | 58 → 57 |
| Grupo «Quién hizo» | 3,3 → 3,3 s | 0,23 → 0,44 s | 20,7 → **26,6 s** | 488 → 626 KB | 680 → 819 KB | 76 → 75 |
| Banco | 3,3 → 3,7 s | 0,22 → 0,78 s | 17,1 → 20,3 s | 502 → 577 KB | 667 → 737 KB | 60 → 58 |
| Ficha | 4,4 → 3,8 s | 0,23 → 0,33 s | 17,5 → 18,6 s | 538 → 561 KB | 693 → 719 KB | 60 → 58 |

Valores por corrida (para ver la dispersión): el JS salta entre un piso y un piso + 60 a 180 KB según la corrida (Hoy 520/520/697, Mis tareas 520/687/520, Grupo 576/626/626, Banco 502/577/577). Antes también pasaba (Corregir 570/489/489, Banco 502/502/583). Es un chunk que llega o no dentro de la ventana de 2 s sin pedidos; la mediana de 3 lo agarra o no al azar. Por eso Mis tareas "baja 180 KB" y Grupo y Banco "suben": **el piso real de JS no cambió (490 a 520 KB)**. El TTI del Grupo (26,6 s) sale de una corrida con 3,2 s de *long tasks* y 626 KB; las 3 corridas dieron 22,8 / 26,6 / 26,7 s, así que es peor que antes (20,7 s), pero atribuirlo a EQB7 requiere repetirlo sin carga ajena.

### TTFB de `/teacher` (Hoy)

Antes 0,22 s; **ahora 0,86 / 0,90 / 0,97 s (mediana 0,90 s)**. Es lo esperado: el servidor espera a `leerEstaSemana` antes de enviar el HTML (`app/(app)/teacher/page.tsx`, con tope de 4 s). Con `curl` sin throttle: primer byte 0,82 s en Hoy contra 0,27 s en Mis tareas, es decir unos 0,55 s de espera. El HTML trae los datos de «Esta semana» (en el payload RSC) y el panel ya no pide `/api/teacher/esta-semana`. A cambio, no mejoró el LCP (ver abajo).

### Pedidos al cargar

- **Hoy** (14 pedidos a `/api` antes, 10 ahora): **ya no aparecen** `/api/student/viewer`, `/api/quiz/history` ni `/api/teacher/esta-semana`. Quedan `user/profile`, `feedback/avisos`, `teacher/programs`, `duplicados`, `avisos`, `quizzes`, `ejemplo`, `onboarding`, `plan`, `referidos`. (`/api/teacher/plan` y `onboarding` se piden aunque el plan ya viene del servidor.)
- **Mis tareas** (11 antes, 10 ahora): `/api/student/viewer` ya no sale. **Sigue `/api/quiz/history`**, y `user/profile`, `feedback/avisos`, `programs`, `plan`, `avisos`, `quizzes`, `ejemplo`, `correcciones` y `correcciones/cortas`.

### Consultas de la ficha (interceptor de solo SELECT, mismo método)

`leerFichaInicial` con el interceptor que rechaza todo lo que no sea SELECT/WITH (nada se bloqueó; `deployment_env = staging` verificado): **1.ª vez 39 consultas (3,4 s); 2.ª vez, en el mismo proceso, 31 (1,7 s)**. Antes: 38 consultas (3,6 s). Es decir: la caché de las válvulas ahorra 8 consultas en la segunda lectura, pero **la primera vez, que es la que paga el docente tras cada arranque en frío de una función, no bajó** (39 contra 38). Las 31 restantes siguen yendo de a una por viaje. En Vercel, con la función en la región de Neon, el costo sería mucho menor (no medido).

### Por qué Mis tareas sigue lenta (LCP 17,5 a 20,7 s)

Medido con `PerformanceObserver` (`element`): el LCP es el párrafo `<p class="cuerpo-s mt-1 text-texto">` «Programada para el 25/12/26, 01:33, en EQB 2.º A» (12 KB de tamaño pintado), la línea de estado de la primera tarea de la lista. El HTML de `/teacher?seccion=tareas` no la trae (0 apariciones; 56 KB). La lista de tareas se pide desde el navegador en `use-panel-docente.ts` (línea ~415, `fetchCompartido('/api/teacher/quizzes?…')`) después de bajar el JS (520 KB, 10 s a 50 KB/s) e hidratar. El LCP ocurre ~0 a 3 s después del TTI. En Hoy pasa lo mismo aunque el dato ya venga en el HTML: el LCP es la tarjeta «23 de 24 entregaron «EQB Tarea 1…»» (`<p class="cuerpo-s min-w-0 flex-1 text-texto">`), que es un componente de cliente: **se dibuja recién al hidratar**, así que el dato en el servidor no alcanzó para adelantarla; solo subió el TTFB.

### Qué mejoró y qué no

- Mejoró: Hoy y Mis tareas ya no piden `viewer`, `history` ni `esta-semana` (Hoy −4 pedidos a `/api`); Mis tareas LCP −3 s y TTI −5 s (en parte, según la mediana, por la dispersión del chunk de 170 KB); Corregir y Ficha −0,5 a −0,6 s de LCP.
- No mejoró: el piso de JS (490 a 520 KB; sigue el chunk de 116 KB con Sentry y el de 82 KB), el TTI de las seis pantallas (17 a 27 s), el LCP de Hoy (18,5 s), las consultas de la ficha en la primera lectura (39).
- Empeoró: el TTFB de Hoy (+0,7 s, esperable y acotado por el tope de 4 s). Grupo y Banco muestran más TTI y JS, pero por la dispersión de chunks tardíos y la carga de la máquina; hay que repetirlo antes de culpar a EQB7.

### Tres mejoras siguientes

1. **Que «Hoy» y «Mis tareas» pinten su elemento más grande en el HTML del servidor.** Hoy ya trae «Esta semana» en el payload, pero la tarjeta se dibuja al hidratar. Renderizar la tarjeta (y la primera tarea de Mis tareas) como componente de servidor o con `initial` ya dibujado y hidratarla solo para la interacción, y pasar a `<Suspense>` con streaming en vez de bloquear el TTFB con `leerEstaSemana`. Archivos: `app/(app)/teacher/page.tsx`, `components/docente/panel-del-docente.tsx`, `components/docente/use-panel-docente.ts` (línea ~415: leer `quizzes?` de tareas también en el servidor). Esperado: LCP de ~18 s a ~4 s en las dos; TTFB de Hoy de vuelta a ~0,3 s.
2. **Bajar el piso de JS (490 a 520 KB).** Es el cuello del TTI en las seis pantallas y EQB7.3 no lo movió: sacar del arranque el cliente de Sentry con `browserTracingIntegration` (chunk de 116 KB: `Sentry.lazyLoadIntegration` o iniciarlo tras `load`) y revisar con `@next/bundle-analyzer` qué trae el de 82 KB. Archivos: `instrumentation-client.ts`, `sentry.client.config.*` o equivalente, `next.config.mjs`. Cada 100 KB menos son unos 2 s de TTI. Fijar el chunk tardío (60 a 180 KB, según la corrida) para que las mediciones sean estables.
3. **Ficha: bajar la primera lectura de 39 consultas.** Cachear las comprobaciones de migración también en frío (mismo patrón de `tieneLa061`, o resolverlas en una sola consulta al arrancar) y agrupar las lecturas en una ida con `sql.transaction([...])`. Archivos: `lib/ficha-inicial-server.ts`, `lib/alumnos-docente-server.ts` (`leerFichaAlumno`), `lib/diagnostico-estado-server.ts`, `lib/mandar-a-alumno-server.ts`, `lib/links-personales-server.ts`. De paso, no pedir `/api/quiz/history` en Mis tareas ni `/api/teacher/plan` y `onboarding` en Hoy cuando el servidor ya los entregó (`components/docente/use-panel-docente.ts`).

### Scripts y cierre

`C:\Users\lizar\AppData\Local\Temp\claude\s\820074312063\scratchpad\eqb7\`: `medir.mjs`, `detalle.mjs` (elemento del LCP), `traza2.ts` (consultas de la ficha), `resultados.json`, `antes.json`, `detalle.json`, `ficha-q.json`. El `next start -p 3401` de esta medición quedó **detenido** (por su PID); el dev de `:3400` no se tocó.

## Después de EQB9 (22/12)

Mismo método (390 px, CDP 400 ms y 400 kbps, CPU ×4, caché desactivada, una corrida de calentamiento sin throttle y mediana), contra el build de `loopB/integracion` con EQB1 a EQB9 integradas, sin reconstruir. `next start -p 3401` con `.env.staging.local` (staging), cookie del dev de `:3400` (`POST /api/auth/callback/dev`), docente `eqb-laura-1`. Corridas entre 12:26 y 12:44 UTC. Sin datos reales.

**Limitaciones.** Otro agente volvió a sembrar el seed de EQB mientras medía (12:31 y 12:40 UTC): los ids del grupo y de las tareas cambiaron (1161 → 1169 → 1171), así que repetí Hoy, Mis tareas y Quién hizo con datos nuevos y descarté las corridas que cayeron en «No encontramos esta página» o redirigieron a `/teacher`. Hoy y Mis tareas: 5 corridas; Quién hizo, Banco y Ficha: 3; **Corregir: 2 válidas** (la tercera cayó en el reseed). La máquina tiene carga ajena sin medir; diferencias menores de 1 s no son concluyentes.

### Tabla antes (EQB7) → después (EQB9), mediana

| Pantalla | LCP | TTFB | TTI aprox. | JS | Peso | Pedidos (a `/api`) |
|---|---|---|---|---|---|---|
| Hoy | 18,5 → **4,0 s** | 0,90 → 0,76 s | 18,5 → 19,6 s | 520 → 523 KB | 687 → 690 KB | 71 → 72 (10 → 10) |
| Mis tareas | 17,5 → **3,1 s** | 0,22 → 0,22 s | 17,9 → 18,6 s | 520 → 550 KB | 686 → 718 KB | 70 → 70 (10 → 10) |
| Corregir | 3,9 → 4,5 s | 0,24 → 0,70 s | 17,7 → 16,8 s | 489 → 492 KB | 668 → 663 KB | 57 → 57 |
| Quién hizo | 3,3 → 2,9 s | 0,44 → 0,22 s | 26,6 → 20,5 s | 626 → 490 KB | 819 → 681 KB | 75 → 73 (17) |
| Banco | 3,7 → 3,4 s | 0,78 → 0,69 s | 20,3 → 18,1 s | 577 → 504 KB | 737 → 680 KB | 58 → 59 |
| Ficha | 3,8 → 4,0 s | 0,33 → 0,28 s | 18,6 → 18,1 s | 561 → 540 KB | 719 → 693 KB | 58 → 58 |

Valores por corrida (dispersión):
- **Hoy**: LCP 4,0 / 4,4 / **19,8** / 3,2 / 3,2 s; TTI 21,8 / 21,2 / 19,6 / 17,3 / 17,1 s. JS fijo en 523 KB.
- **Mis tareas**: LCP 2,9 / 3,4 / 3,1 / 3,1 / 3,1 s; JS 624 / 690 / 550 / 550 / 550 KB (el chunk tardío entra o no, como antes).
- **Quién hizo**: JS 490 / 577 / 490 KB. **Banco**: 504 / 578 / 504 KB.

Antes de la resiembra, con el seed viejo (3 corridas de Hoy, solo la consola): LCP 17,8 / 17,6 / 3,3 s. La mejora de Hoy está, pero no es estable (ver abajo).

### Lo que cambió

- **Hoy**: el LCP deja de ser 18 s. El elemento es ahora «10 de 24 entregaron «Tarea 2 · Función lineal» y 1…», que viene en el HTML del servidor (EQB8.5 y EQB9.5), y se pinta a los 3 a 4 s. **Una corrida de cinco (19,8 s)** tuvo otro LCP: el párrafo «Con una materia y alumnos de ejemplo, botón por botón…» (la ayuda de ejemplo), que aparece al hidratar y es más grande que la tarjeta, así que desplaza al LCP. Con una mediana de 5 queda en 4,0 s, pero conviene vigilarlo. TTFB 0,76 s: el HTML todavía espera a `leerEstaSemana`.
- **Mis tareas**: LCP 17,5 → 3,1 s en las cinco corridas. El elemento es «Programada para el 25/12/26… en EQB 2.º A», ya en el HTML. **`/api/teacher/quizzes` ya no se pide al montar** (EQB9.1). Siguen `/api/quiz/history`, `plan` (dos veces), `correcciones`, `correcciones/cortas`, `avisos`, `ejemplo`, `programs`, `user/profile`, `feedback/avisos`.
- **Hoy** sigue pidiendo `/api/teacher/quizzes?` y `plan`, `onboarding`, `ejemplo`, `referidos`, `duplicados`, `avisos`, `programs`, `user/profile` y `feedback/avisos` (10).
- **Corregir, Quién hizo, Banco y Ficha**: sin cambios reales. Quién hizo y Banco muestran el chunk tardío en una de tres corridas; el TTI de Quién hizo ya no sale de 26 s (20,5 s).
- **TTI**: no mejoró en ninguna pantalla (16,8 a 20,5 s). Es el JS (490 a 550 KB, 10 a 11 s a 50 KB/s) más 2 a 3 s de *long tasks*.

### Hidratación (§3.9 de `recorrido-2/informe.md`)

Build de producción recién levantado (la primera carga de Laura a 1280 fue en frío). **48 cargas**: Laura y Mónica × 1280 y 390 × Hoy y Mis tareas × 6 cargas (la primera es la fría y 5 más), consola capturada (`error` y `warning`, más `pageerror`), 3,5 s de espera tras `load`, sin throttle.

- **Resultado: 0 de 48 con error #418 ni #425, ni con ningún aviso de hidratación** («hydrat…»). Ningún `pageerror`. La primera carga en frío de Laura a 1280 tampoco.
- Lo único que sale en la consola, en todas las cargas: `404` de `/_vercel/insights/script.js` («MIME type text/plain»). Es esperable fuera de Vercel; no es de la app.
- En las cargas de **Mónica** aparecieron 3 a 6 errores de red `401`/`403` por carga (en 1280 las 12; en 390 hasta 10 de 12). Al repetirlo después a solas (3 cargas de `/teacher`) no pasó y todas las respuestas fueron 2xx. Probablemente coincidió con el reseed del seed (el login se tomó antes de la resiembra); no pude identificar las URLs (la captura de consola no las trae). Si vuelve, hay que registrar `response.url()` de cada 401/403.
- Limitación: en producción React no da el detalle, así que un desajuste sin error #418/#425 no se vería. No se probó con `DEV_LOGIN`.

### Lo que más pesa ahora y qué conviene hacer

1. **El JS inicial (490 a 550 KB) es lo que fija el TTI de 17 a 22 s**; EQB8 y EQB9 no lo tocaron. Es lo próximo: sacar del arranque el cliente de Sentry con `browserTracingIntegration` (chunk de 116 KB) y cargar con `next/dynamic` lo que no se ve de entrada, y revisarlo con `@next/bundle-analyzer`.
2. **El LCP de Hoy es frágil**: se corrige con la tarjeta en el HTML, pero cualquier texto de cliente más grande que aparezca al hidratar (la ayuda de ejemplo) lo desplaza a 19 s. Conviene que ese bloque no sea el elemento mayor (o que también venga del servidor).
3. **TTFB de Hoy 0,76 s**: el HTML espera `leerEstaSemana`. `<Suspense>` con streaming lo bajaría a ~0,3 s sin perder la tarjeta.
4. **Pedidos que ya no hacen falta**: `/api/quiz/history` en Mis tareas, `plan` doble en Mis tareas, y `plan`/`onboarding`/`quizzes` en Hoy cuando el servidor ya los trajo. Y la ficha, que sigue en ~39 consultas en la primera lectura (no remedido).

### Scripts

`C:\Users\lizar\AppData\Local\Temp\claude\s\820074312063\scratchpad\eqb95\`: `hid.mjs` y `hid.json` (48 cargas), `medir.mjs`, `medir*.log`, `resultados-final.json`. Ojo: `medir.mjs` escribió sobre `eqb7\resultados.json`, que ahora tiene los datos de esta medición (los de EQB7 siguen en el informe). El `next start -p 3401` quedó **detenido** (PID 4416); el dev de `:3400` no se tocó.

## Después de EQB13 (22/12) · EQB14.4, re-medición de Hoy

Mismo método (390 px, CDP 400 ms y 400 kbps, CPU ×4, caché desactivada, una carga de calentamiento sin throttle, mediana), contra el build de `.next` de EQB13 (12:40 local, con EQB12.1 y EQB12.2), sin reconstruir. `next start -p 3401` con las variables de `.env.staging.local`, cookie del dev de `:3400` (`POST /api/auth/callback/dev`), docente `eqb-laura-1`. **10 cargas de Hoy y 5 de Mis tareas**, entre 16:26 y 16:32 UTC. No se corrió el seed ni se escribió en la base.

**Limitación:** otra sesión tenía una corrida de Playwright e2e abierta en esta máquina (worktree `l7pre`) durante la medición; se esperaron unos 10 minutos y seguía. CPU en 21 % justo antes de medir. Aun así, la dispersión fue chica.

### Tabla EQB9 → EQB13 (mediana)

| Dato | Hoy EQB9 (5 cargas) | Hoy EQB13 (10) | Mis tareas EQB9 (5) | Mis tareas EQB13 (5) |
|---|---|---|---|---|
| LCP, mediana | 4,0 s | **3,2 s** | 3,1 s | **2,9 s** |
| LCP, peor carga | **19,8 s** | **3,3 s** | 3,4 s | 2,9 s |
| Cargas con LCP > 10 s | 1 de 5 | **0 de 10** | 0 de 5 | 0 de 5 |
| TTFB | 0,76 s | 0,64 s | 0,22 s | 0,21 s |
| TTI aprox., mediana (peor) | 19,6 s (21,8) | 16,9 s (17,2) | 18,6 s (22,0) | 16,7 s (17,2) |
| Cargas con TTI > 10 s | 5 de 5 | 10 de 10 | 5 de 5 | 5 de 5 |
| JS transferido | 523 KB | 523 KB | 550 KB | 551 KB |
| Peso total | 690 KB | 685 KB | 718 KB | 719 KB |
| GET `/api/teacher/plan` | 1 | **1** (10 de 10) | 2 | **2** (5 de 5) |
| GET `/api/teacher/quizzes` | 1 | 1 | 0 | 0 |
| GET `/api/teacher/onboarding` | 2 en 3 cargas, 1 en 2 | 2 en 9 cargas, 1 en 1 | 0 | 0 |

### Lo que se ve

- **La carga de 19,8 s desapareció** (EQB12.1). En las 10 de Hoy el LCP fue entre 3,08 y 3,28 s y el elemento fue siempre la tarjeta «10 de 24 entregaron «Tarea 2 · Función lineal» y 1 tarea más», que viene en el HTML. El párrafo de la ayuda de ejemplo no ganó el LCP en ninguna.
- **Hoy hace 1 GET a `/api/teacher/plan`**, el mismo número que en EQB9: EQB12.2 no lo baja en esta medición. **Mis tareas sigue haciendo 2.** Causa probable, sin verificar: el avatar (`components/caparazon/menu-usuario.tsx`, `usePlanEnElAvatar`) lo pide antes de que el panel siembre lo que trajo el servidor.
- **`onboarding` sale dos veces** en 9 de 10 cargas de Hoy (ya pasaba en EQB9).
- **TTI y JS**: el JS no cambió. El TTI baja unos 2 s, pero con la carga ajena de la máquina sin controlar no se lo puedo atribuir a EQB10–13; sigue por encima de 15 s en todas.
- **Hidratación**: 0 avisos #418 o #425 y ningún otro aviso de hidratación en las 15 cargas. En consola solo el `404` de `/_vercel/insights/script.js` (esperable fuera de Vercel). Sin respuestas 401 o 403.

Scripts y datos en `C:\Users\lizar\AppData\Local\Temp\claude\s\820074312063\scratchpad\eqb144\` (`medir.mjs`, `resultados.json`, `medir.log`). El `next start -p 3401` quedó **detenido**; el dev de `:3400` no se tocó.
