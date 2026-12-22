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
