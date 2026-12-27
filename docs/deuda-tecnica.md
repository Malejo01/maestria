# Deuda técnica

Relevado el **2026-08-03** sobre `feat/ai-usage-and-db-guardrails`, actualizado el mismo
día a medida que se fue cerrando. Ampliado el **2026-08-04** sobre
`feature/feedback-y-limpieza` con el relevamiento de ESLint (sección 4) y el diagnóstico de
los source maps de Sentry con Turbopack (sección 5).
Medido con `npx tsc --noEmit`, `npm audit`, `npm run lint` y `CI=1 npm run build`.

Versiones al momento de medir: `next@16.2.4`, `next-auth@5.0.0-beta.31`,
`postcss@8.5.14`, `typescript@5.7.3`, `eslint@9`, `eslint-config-next@16.2.4`.

**Estado: TypeScript en 0 errores y `ignoreBuildErrors` fuera. ESLint instalado y en
verde, con 70 warnings inventariados — arrancó en 93, y lo que falta es casi todo
`no-explicit-any` sobre filas de Neon. Source maps de Sentry diagnosticados y sin arreglar,
por pedido. Quedan las 6 vulnerabilidades de `npm audit`, ninguna resuelta.**

---

## Estado al 26/12/2026 (equipo B, EQC)

- **ESLint:** 1 error y 2 avisos en todo el proyecto. El error es una variable sin usar en un test de «Me preparo solo» (de A). Los avisos son dos `window.location.assign` a propósito.
- **`no-explicit-any`:** 0, con la regla en `error`. Quedan 8 excepciones escritas con `eslint-disable`. Todo lo que sigue sobre los 50 `any` es historia.
- **Tests lentos:** con la máquina cargada, el más lento tarda 13,2 s (límite de 60); el resto, 5,2 s o menos (límite de 15).

## Estado al 06/12/2026 (tanda AQ, ítem AQ5)

| Tema | Estado hoy |
|---|---|
| «Diagnóstico o práctica» por el título | **Hecho, con válvula.** Migración **062** (`scripts/062-tipo-de-cuestionario.sql`): `teacher_quizzes.variante TEXT NULL` (`'diagnostico'` o `'practica'`; `tipo` ya existía y vale `'diagnostico'` para los dos), rellenada en la misma migración desde el título con la regla de siempre, sólo en filas con `diagnostico_id`. El código la lee con `to_jsonb(q) ->> 'variante'` (NULL si no existe) y `tipoDeDiagnostico(titulos, variantes)` usa la columna si trae un valor válido y, si no, `tipoPorTitulo` (la regla del título). Al armar un diagnóstico, `guardarParaAprobar` escribe la columna sólo si `tieneLa062()`; un título propio del docente es `'practica'`. **Falta:** que el lead corra la 062 en staging (`npx tsx scripts/run-migration-062.ts --env=staging`) y, en producción, después del deploy (el código nuevo funciona sin ella). |
| `fetch` del docente sin `res.ok` | **Cerrado.** Se revisaron todos los de `components/docente`, `hooks`, `lib`, `app/(app)/teacher` y los componentes del docente fuera de esa carpeta. El único que se tragaba el error era `useCurriculumLookup` de `components/teacher-subject-wizard.tsx` (un 500 se veía como lista vacía): pasó a `pedirJson`. En `use-panel-docente.ts` el `.json()` de la lectura de tareas e historial ya no rompe con un cuerpo que no es JSON. Quedan **3 llamadas sin mirar la respuesta, a propósito** (mejor esfuerzo, sin interfaz que avisar): `POST /api/teacher/tour`, `lib/latido-en-vivo.ts` y el envoltorio de `hooks/use-pendientes-de-guardado.ts`. |
| `no-explicit-any` sobre filas de Neon | **73 → 49.** Tipadas con las columnas que cada consulta selecciona: el seguimiento del grupo (`classrooms/[id]/report`, 10), la ficha del alumno en el aula (`students/[userId]`, 4), `ai-usage` (5), `curriculum/grades` (1) y `FilaSql` en `lib/classrooms-server.ts` (4, `Record<string, unknown>`). Quedan: `quiz-generation.ts` (27) y `modelos-ia.ts` (11), que son tipos del SDK de IA y no filas; y 10 sueltas (`aulas-del-alumno-server`, `student/assignments/[id]`, `programs`, `user/tips`, `use-panel-docente`, `program-file-import`, `utils`). |
| Armado en papel duplicado | **Hecho.** `lib/pregunta-en-papel.ts` tiene el `switch` por tipo (`armarEnPapel`) y el baraje; `examen-ab` y `tarea-impresa` sólo difieren en `barajarIzquierda`. «Unir» y «ordenar» barajan **índices**, no textos: pasos o columnas derechas con el mismo texto ya no dan la misma letra en la clave (antes `indexOf` por texto devolvía siempre la primera). Para textos distintos el resultado es idéntico al de antes (misma semilla, misma permutación). |
| Source maps de Sentry con Turbopack (§5) | **Sin cambios, sólo diagnóstico** (abajo). |

**Source maps, lo que falta y qué tendría que hacer Mauro.** El diagnóstico de §5 sigue en pie: con Turbopack el SDK inyecta los debug IDs después de compilar (`runAfterProductionCompile`) y el bug upstream `sentry-javascript#18248` (nombres de función ofuscados) sigue abierto y bloqueado. Hoy: `next@16.2.12`, `@sentry/nextjs@10.78.0`. Lo que **no se pudo verificar desde el repo** es cuál de las hipótesis A, B o C pasa en producción, y eso pide mirar un evento real. Para Mauro, en orden: (1) abrir un error reciente en Sentry y mirar si el **archivo y la línea son correctos pero los nombres de función están ofuscados** (es A: no hay arreglo nuestro) o si no se ve código fuente (B o falta de subida); (2) confirmar que en Vercel están `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` y `SENTRY_PROJECT` para el entorno de producción (sin el token el build no sube nada y no avisa); (3) si es B o no sube, decidir entre `next build --webpack` (lo soporta Sentry; build más lento) y esperar el arreglo. Cambiar `widenClientFileUpload: true` es barato y cierra sólo el chunk de polyfills. No se tocó `next.config.mjs` ni `package.json`.

## Estado al 05/12/2026 (tanda AM, ítem AM12)

- **`topic_mastery` (§7): retirada.** Nada la lee ni la escribe: el «Dominio por tema» de Mi progreso sale de `quiz_attempts` (mejor nota por tema, intentos y último intento, sin diagnósticos). La migración **059** la borra, con copia previa de las filas en `scripts/backups/`. **En producción va después del deploy** (el código viejo la lee). Antes, los números eran sólo de los intentos aprobados; ahora cuentan todos.
- **`npm audit`: de 36 hallazgos (3 críticos, 14 altos) a 17 (1 crítico, 6 altos)** con `npm audit fix` sin `--force` (subió `@sentry/nextjs` a 10.78.0, que cierra el crítico del túnel, y dependencias transitivas). `next` sigue en **16.2.12**. Lo que queda, justificado:

  | Paquete | Severidad | Por qué queda | Qué lo cierra |
  |---|---|---|---|
  | `next` 16.2.12 | crítico (varios RCE) y alto | El arreglo es `next@16.5.0`: subir de línea menor está prohibido en el loop. **No son alcanzables hoy**: la optimización de imágenes está apagada (`images.unoptimized`), no hay `use cache` ni Server Actions, los dos `ImageResponse` de `next/og` son estáticos (`force-static`, parámetros de una lista fija) y Vercel no corre en Windows. Si algo de eso cambia, el riesgo vuelve. | Mauro: decidir subir a 16.5.x. Es **lo más urgente de dependencias**. |
  | `postcss`, `sharp` | alto | Vienen dentro de `next`. `sharp` sólo corre con la optimización de imágenes, que está apagada. `postcss` sólo procesa nuestro CSS en el build. | El mismo salto de `next`. |
  | `@vercel/blob` → `@vercel/oidc`, `@vercel/cli-config` | alto | El «arreglo» que propone npm es bajar a 2.4.0 (major). Sólo lo usa el respaldo diario (`lib/respaldo-server.ts`), con credenciales nuestras. | Una versión nueva de `@vercel/blob`. |
  | `zod` 3.25 | alto (memoria con colecciones gigantes) | El arreglo es zod 4 (major), y el AI SDK depende de la 3.25. No se relevó qué rutas validan colecciones que manda el cliente sin tope de tamaño. | Migración a zod 4 en una tanda de dependencias. |

## Estado al 30/11/2026 (tanda AL, ítem AL5)

Lo que cambió desde agosto, contra lo que dice el resto del documento. Los renglones
de abajo no se reescribieron: se tacharon o se anotaron donde corresponde.

| Tema | Estado hoy |
|---|---|
| `next` / `next-auth` (§3b) | **Hecho el 16/08**: `next@16.2.12`, `next-auth@5.0.0-beta.32`. Se queda en la línea 16.2.x (decisión del 16/08). |
| Rutas que se tragaban el error (§6b) | **Cerrado el 25/08/2026.** |
| `fetch` de cliente sin `res.ok` (§6a) | Camino del alumno cerrado el 25/08 (`lib/pedir-json.ts`). **Quedan 3 del lado docente** (también en el roadmap, «Deuda técnica abierta»). |
| Interfaces `Db*` sin uso de `lib/db.ts` | **Borradas el 25/08/2026** (comentario en `lib/db.ts`). |
| `student_misconceptions.resolved` (§7, «no es un caso aislado») | **Cerrado en O2** (PR [#77](https://github.com/Malejo01/maestria/pull/77), migración 031): 3 aciertos seguidos o el docente a mano. |
| `topic_mastery` (§7) | **Abierto**, con propuesta y números de staging abajo. Decide Mauro. |
| Fallas disfrazadas / tests que pasan con el bug (§6, §8) | Cerrados los de §6b y los 3 de §8; el resto, aceptado. |
| `components/ui/` y `tw-animate-css` (AL5) | **Hecho en AL**: 44 archivos sin uso fuera (en `components/ui/`, `hooks/` y `components/theme-provider.tsx`; algunos quedaron huérfanos por arrastre al borrar los primeros). `tw-animate-css` **se queda**: lo usan `alert-dialog`, `dialog`, `dropdown-menu`, `popover`, `toast` y componentes propios (`animate-in`, `fade-in`, `zoom-in`). |
| ESLint (§4) | **Subió: 128 warnings, 0 errores** (eran 70 el 06/08). Sin tanda que lo ataque; sigue siendo mayormente `no-explicit-any` sobre filas de Neon. |
| `npm audit` (§3b) | **Medido hoy: 34 hallazgos (5 low, 13 moderate, 14 high, 2 critical)**, contra los 3 high que quedaban el 16/08. No se analizó uno por uno: es lo primero que hay que mirar en una tanda de dependencias (la cadena `@vercel/blob → @vercel/oidc` aparece en la cola del reporte). |
| Source maps con Turbopack (§5) | **Sin arreglo** (bug upstream `sentry-javascript#18248`); workaround `next build --webpack`. |
| Migración 016 en dos pasos (Prioridades, 3) | Quedó como lección operativa; las migraciones siguientes llevan válvula (la app funciona sin ellas). |

Dependencias de `package.json` que quedaron sin ningún import (**no se tocó `package.json` ni el
lockfile**; lo hace el lead): `@hookform/resolvers`, `react-hook-form`, `cmdk`, `vaul`, `recharts`,
`sonner`, `next-themes`, `react-day-picker`, `date-fns`, `react-resizable-panels`, `input-otp`,
`embla-carousel-react`, y los `@radix-ui/react-*` de accordion, aspect-ratio, avatar, collapsible,
context-menu, hover-card, label, menubar, navigation-menu, radio-group, scroll-area, select,
separator, slider, switch, toggle, toggle-group y tooltip.

---

## Ya resuelto

| Commit | Qué |
|---|---|
| `b4917c8` | `tsconfig.tsbuildinfo` fuera del control de versiones (ignorado por glob `*.tsbuildinfo`) |
| `a285bea` | Tests del fail-closed de `resolveDbTarget` |
| `cff5453` | `pnpm-lock.yaml` y `test-export.ts` borrados; `packageManager: npm@10.9.8` declarado |
| `dcaece1` | `lib/moodle-export-no-imports.ts` borrado + tipos de Sentry alineados — **31 → 5 errores** |
| *(este)* | 4 filas de Neon tipadas + `@types/canvas-confetti` + `ignoreBuildErrors` fuera — **5 → 0** |

---

## 3a. Errores de TypeScript — **resuelto**

`typescript.ignoreBuildErrors` ya no está en [next.config.mjs](../next.config.mjs), así que
**`npm run build` typechequea de verdad**: un error de tipos ahora rompe el build y, por
lo tanto, CI. Verificado inyectando un error deliberado — el build sale con código 1 y
`Type error:` en la salida, no en verde.

Cómo se cerraron los 31:

| Origen | Errores | Cómo se resolvió |
|---|---|---|
| `lib/moodle-export-no-imports.ts` | 14 | Archivo muerto, borrado (`dcaece1`) |
| Borde Sentry ↔ `scrubEvent` | 12 | `ScrubbableEvent` alineado con el SDK (`dcaece1`) |
| Filas de Neon con `any` implícito | 4 | Tipadas con el shape real de cada query |
| `canvas-confetti` sin tipos | 1 | `npm i -D @types/canvas-confetti` |

### Las 4 filas de Neon

El problema de fondo era que el driver devuelve las filas sin forma, no hay ORM (decisión
explícita, ver CLAUDE.md), y entonces **el único lugar donde vivía el contrato de shape era
el string de SQL**. Ninguno de los cuatro rompía: los cuatro degradaban en silencio a "no
hay datos", indistinguible de un caso vacío legítimo.

Cada query declara ahora una interfaz con las columnas que realmente selecciona, y con un
comentario que apunta al `.sql` donde está el DDL. No se usó un tipo laxo genérico: donde
el schema no garantiza una forma, el tipo lo dice.

Tres decisiones que vale la pena recordar, porque no son obvias:

- **`curriculum.temas` es JSONB → `unknown`, no `string[]`.** Postgres garantiza JSON
  válido, no un arreglo de strings. El `as string[]` que había (comentado como *"cast for
  TS safety"*) no daba seguridad: la suprimía. Ahora la columna se estrecha con un guard
  (`toTopicList`) que descarta lo que no sea `string[]` en el servidor, donde se puede ver,
  en vez de dejarlo llegar al browser a romper el `.map`/`.join`.
  **Es el único cambio de comportamiento de la tanda**: datos malformados ahora devuelven
  lista vacía en lugar de romper del lado del cliente.
- **`quiz_attempts.score` es DECIMAL(4,2) → `string`.** El driver devuelve los `numeric`
  como string para no perder precisión. No es una elección de estilo: es la razón por la
  que todos los consumidores ya lo envolvían en `Number(...)`.
- **`completed_at` / `created_at` son `Date | null`.** En el schema sólo tienen
  `DEFAULT NOW()`, sin `NOT NULL`. Los call sites usan `?? 0`, que conserva exactamente el
  comportamiento previo (`new Date(null)` ya era la época).

### ~~Pendiente menor relacionado~~ — resuelto el 25/08/2026

`lib/db.ts` declaraba seis interfaces `Db*` que **no importaba nadie**, varias desalineadas
con el schema (`DbQuizAttempt.id` decía `string` contra un `SERIAL`, le faltaban
`incorrect_answers` y `passed`, tipaba `score` como `number` cuando el driver devuelve los
`DECIMAL` como string; `DbTopicMastery.max_score` no existe — la columna es `highest_score`).
**Se borraron las seis** en vez de corregirlas: la convención vigente es una interfaz por
query en el call site, y un tipo equivocado sin uso espera que alguien lo adopte de buena fe.
Queda un comentario en `lib/db.ts` diciendo por qué no están.

---

## 3b. `npm audit` — de 7 hallazgos a 3 (3 high, **0 critical**)

**Actualizado el 16/08/2026.** Las dos críticas están cerradas. Quedan tres high, las tres del mismo racimo y ninguna alcanzable por un cambio de rango.

| # | Paquete | Estado |
|---|---|---|
| 1 | `next` | ✅ 16.2.4 → **16.2.12**, cierra sus 22 advisories propias |
| 2 | `next-auth` | ✅ beta.31 → **beta.32** |
| 3 | `@auth/core` | ✅ 0.41.2 → **0.41.3**, vía `next-auth` |
| 4 | `postcss` | ⚠️ el directo se subió a 8.5.26; **queda el que `next` trae empaquetado** |
| 5 | `sharp` | ⚠️ abierta, no explotable hoy (ver abajo) |
| 6 | `vite` | ✅ 8.0.12 → **8.2.1**, vía `vitest` 4.1.10 |
| — | `nanoid` | ✅ → 3.3.18, entraba de arrastre por `postcss` |

### Las 3 que quedan se cierran juntas con `next@16.3.1`

`next` ya no aporta advisories propias: figura en el reporte sólo **via `postcss`, `sharp`**. Y esas dos no se arreglan subiendo el `postcss` de arriba —eso ya se hizo— porque el vulnerable es el que Next trae adentro, en `node_modules/next/node_modules/postcss@8.4.31`. npm lo dice explícito: `fixAvailable: {"name":"next","version":"16.3.1","isSemVerMajor":false}`.

**Decisión del 16/08/2026: quedarse en la línea 16.2.x.** No se salta de minor justo antes de invitar usuarios para ganar un reporte limpio, cuando ninguna de las tres es alcanzable: las de `postcss` son lectura de `.map` vía `sourceMappingURL` en build-time, y no hay CSS de un atacante en el build.

**Cuando toque subir de línea menor, `next@16.3.1` cierra las tres de un saque.** Es el momento de hacerlo: no requiere trabajo aparte, sólo que la subida esté decidida por otro motivo.

### 1. `next` — **directa**, high

`16.2.4`; el fix es `16.2.12`, **bump de patch, no cambia de major**.
Arrastra ~22 advisories. Los que importan acá:

- **Bypass de middleware / proxy** (varios high: `GHSA-267c-6grr-h53f`,
  `GHSA-492v-c6pp-mqqv`, `GHSA-26hh-7cqf-hhc6`). Es *el* que hay que mirar en este
  proyecto, porque [proxy.ts](../proxy.ts) es donde vive la protección de rutas.
  **Pero hay defensa en profundidad y aguanta**: verifiqué las 15 rutas de
  `app/api/teacher/` y las 15 revalidan el rol contra la base — 8 vía `getTeacherViewer()`
  y 7 con un `requireTeacher()` local que consulta `role` en Postgres. Un bypass del
  middleware **no** le da a un alumno acceso a los endpoints de docente.
  Lo que sí queda expuesto son las **páginas** `/teacher/*`, que dependen sólo del
  middleware. Ese es el hueco real.
- **DoS** (Server Components, Cache Components, Server Actions). Reales pero de bajo valor
  para este target.
- **DoS de Image Optimization** (2 advisories) — **no aplica**: `next.config.mjs` tiene
  `images.unoptimized: true`, el pipeline no corre.

*Veredicto: **hecho el 16/08/2026** (`16.2.12`). Cerró el hueco de las páginas `/teacher/*`, que era el único que no tenía defensa en profundidad detrás.*

### 2. `next-auth` — **directa**, critical

`5.0.0-beta.31`. Rango afectado `4.24.8 - 5.0.0-beta.31`.

- **`GHSA-8fpg-xm3f-6cx3` (critical)** — un error de configuración puede dejar el objeto
  `auth` poblado con un error, y ahí **los chequeos de autenticación basados en existencia
  fallan abiertos**. Es directamente relevante: `getViewer()` hace
  `if (session?.user?.id)` ([lib/auth-session.ts:52](../lib/auth-session.ts#L52)) y las 7
  rutas con auth inline hacen `const session = await auth(); if (!userId) return 401`.
  Todos son chequeos por existencia, que es justo el patrón que el advisory describe.
  Mitiga en parte que las rutas de docente después van a la base a buscar el rol: una
  sesión fail-open sin user id válido no resuelve a `DOCENTE`. Las rutas de alumno
  dependen de `getViewer()` sola.
- **`GHSA-7rqj-j65f-68wh` (critical, homoglifos en el normalizador de email)** —
  **no aplica**: sólo afecta al provider Email. [auth.ts](../auth.ts) configura únicamente
  Google + la cookie de invitado.
- **`GHSA-xmf8-cvqr-rfgj` (high)** — `getToken()` tira excepción no capturada ante un
  header `Bearer` malformado. Vector de DoS barato si algo llama a `getToken()`.

*Veredicto: **hecho el 16/08/2026** (beta.31 → beta.32), con el smoke test manual pendiente
de la lista de acá abajo.*

> **El arreglo de `GHSA-8fpg-xm3f-6cx3` puede DESTAPAR un problema, no sólo prevenirlo.**
> Lo que hacía era dejar pasar los chequeos por existencia ante un error de configuración.
> Corregido, esa misma configuración rota deja de pasar inadvertida y se manifiesta como
> login que falla. Si aparece un problema de login después de este bump, la primera
> hipótesis no es "lo rompió el bump" sino "había un error de config que hasta ahora venía
> fallando abierto".
>
> Smoke test manual, que no lo cubre ningún test automático — los de
> `tests/middleware-matcher.test.ts` son léxicos, verifican el patrón declarado en
> `proxy.ts` y no el runtime de Auth.js:
>
> 1. Login con Google.
> 2. Sesión de invitado entrando por código de aula.
> 3. Que el middleware siga bloqueando `/teacher` para un ALUMNO.
> 4. El switch de rol ALUMNO↔DOCENTE, que `getTeacherViewer()` lee de la base y no del JWT.

### 3. `@auth/core` — **transitiva** (vía `next-auth`), critical

Mismos advisories que arriba. Se resolvió con el mismo bump (0.41.2 → 0.41.3); no se tocó por separado.

### 4. `postcss` — **directa** (devDep `^8.5`) **y** transitiva vía `next`, high

`8.5.14`. Las tres advisories son lectura arbitraria de archivos y path traversal vía
`sourceMappingURL` en comentarios CSS, más un XSS por `</style>` sin escapar en el output.

**No explotable acá**: son rutas de *build*, y requieren CSS controlado por un atacante.
Todo el CSS del proyecto es propio (Tailwind + `globals.css`); no se procesa CSS subido
por nadie. El XSS de stringify requiere que se sirva el output de PostCSS sobre input
hostil, cosa que no pasa.

*Veredicto: **parcialmente hecho el 16/08/2026.** El `postcss` directo subió a 8.5.26 (y con
él `nanoid` a 3.3.18). El que sigue abierto es el que `next` trae empaquetado — ver arriba:
sólo lo cierra `next@16.3.1`. La premisa de "no explotable" no cambia: sigue siendo build-time
sobre CSS propio.*

### 5. `sharp` — **transitiva** (vía `next`), high

`<0.35.0`, CVEs heredadas de libvips (`CVE-2026-33327/33328/35590/35591`).

**No explotable en este proyecto**: `sharp` sólo lo invoca el pipeline de Image
Optimization de Next, y `next.config.mjs` lo tiene apagado con `images.unoptimized: true`.
Es código muerto en este deploy. La condición quedó anotada en un comentario **junto a la
flag misma**, que es donde alguien la va a leer antes de cambiarla.

> ⚠️ **Esto se enciende solo.** No hace falta tocar `sharp` ni actualizar nada: alcanza con
> que alguien ponga `images.unoptimized: false` —o borre la línea, porque el default de Next
> es optimizar— para que las cuatro CVEs de libvips pasen de código muerto a camino vivo, en
> el mismo commit y sin que ningún `npm audit` cambie de número. La mitigación no vive en el
> lockfile: vive en esa flag. Si se reactiva la optimización de imágenes, subir `next` a
> **16.3.1** (que trae `sharp` ≥ 0.35.0) deja de ser opcional y pasa a ser parte del mismo
> cambio.

*Veredicto: vivir con esto, con esa condición — y con el aviso de arriba.*

### 6. `vite` — **transitiva** (vía `vitest`, devDependency), high

`8.0.0 - 8.0.15`. Bypass de `server.fs.deny` en rutas alternativas de Windows, más una
fuga de hash NTLMv2 en `launch-editor` vía rutas UNC.

**Sin exposición en producción**: `vite` sólo existe dentro del test runner. Nunca se
bundlea ni se despliega — el dev server de este proyecto es el de Next, no el de Vite.
El bypass de `fs.deny` necesita un dev server de Vite corriendo y alcanzable por el
atacante; la fuga NTLM necesita que alguien haga click en el overlay de error de Vite
desde una página hostil.

*Veredicto: **hecho el 16/08/2026.** Se levantó de paso, como decía acá: `vitest` 4.1.6 →
4.1.10 lo lleva a `vite` 8.2.1. No hizo falta tocar `package.json` — caía dentro de `^4.1.6`.*

---

## 4. ESLint — instalado el 2026-08-04, **70 warnings** (arrancó en 93)

`npm run lint` venía fallando desde antes porque **ESLint no estaba instalado**: el script
decía `eslint .` y no había binario. No era una regla rota, era la herramienta ausente.

Se instaló `eslint@9` + `eslint-config-next@16.2.4`, pineado a la misma versión que `next`.
Desde la 16 ese paquete exporta configs planas directas, así que
[eslint.config.mjs](../eslint.config.mjs) no necesita `FlatCompat` ni `@eslint/eslintrc`; los
presets `core-web-vitals` y `typescript` ya traen typescript-eslint, react, react-hooks 7,
jsx-a11y e import. `next lint` está deprecado desde la 15 y no se usa.

La primera corrida dio **79 errores y 16 warnings**. Ninguno se arregló: se relevaron, se
clasificaron acá, y las cuatro reglas que producían errores se bajaron a `warn`.

**Por qué `warn` y no `off`.** `off` borra el hallazgo del reporte, y entonces nada distingue
"no lo arreglamos todavía" de "no existe". `warn` deja el lint en verde — ESLint sólo falla
por errores — y a la vez mantiene el inventario a la vista. Cada regla vuelve a `error` en
cuanto su bloque llegue a cero; el comentario que dice eso está al lado de cada una en la
config, no sólo acá.

**Esto no pone en verde nada que estuviera en rojo en CI**: [ci.yml](../.github/workflows/ci.yml)
corre `npm test` y `npm run build`, **no** el lint. La consecuencia de bajar a `warn` es
enteramente local. Que el lint no esté en CI es, por otro lado, su propia deuda — no tiene
sentido meterlo mientras queden decenas de warnings, porque el paso pasaría siempre.

### Estado al 2026-08-06

**93 → 70.** Se cerraron los pasos 1 a 4 del orden sugerido de más abajo, en dos tandas, con
`npm test` en verde después de cada una:

| Regla | Inicial | Ahora | Qué se hizo |
|---|---|---|---|
| `@typescript-eslint/no-explicit-any` | 52 | **50** | Sólo los 2 de `lib/db.ts`, importando el tipo del driver |
| `react-hooks/set-state-in-effect` | 22 | **16** | Los 5 de "estado derivado" + el `localStorage` del tour docente |
| `@typescript-eslint/no-unused-vars` | 14 | **2** | Borrado mecánico; quedan los `actionTypes` de `use-toast` (vendorizado) |
| `prefer-const` | 2 | **0** | `eslint --fix` |
| `@next/next/no-assign-module-variable` | 2 | **0** | Renombradas las dos variables `module` |
| `@next/next/no-img-element` | 1 | 1 | No aplica — ver 4c |
| `react-hooks/purity` | 1 | 1 | Código vendorizado — ver 4c |

Lo cerrado en `set-state-in-effect` es el grupo que la sección 4b marcaba como el que da bugs
de verdad:

- **`teacher-subject-wizard.tsx` (5 → 1).** Los tres lookups de currícula (años, materias,
  ejes) empezaban con un `setState([])` sincrónico para vaciar la lista. Ahora pasan por
  `useCurriculumLookup`, que guarda la respuesta junto a la URL que la produjo y deriva la
  lista de si esa URL sigue vigente. De paso arregla un bug real: al cambiar de nivel, los
  años del nivel anterior seguían en pantalla hasta que llegaba el fetch, y en esa ventana se
  podía elegir un año inexistente para el nivel recién elegido. El quinto era la
  autoselección de materia, que ahora es un `useMemo` sobre `browseMateriaChoice`, donde
  `null` ("todavía no eligió") dejó de ser lo mismo que `''` ("eligió ninguna").
- **`explanation-modal.tsx` (2 → 1).** El efecto máquina-de-escribir guardaba el texto ya
  revelado; ahora guarda `{ source, length }` y el texto se calcula, así que un enunciado
  nuevo reinicia la animación sin escribir estado desde el efecto.

**Los 2 que quedan en esos archivos no son estado derivado**: son "disparar una acción cuando
el diálogo se abre o se monta", que es la categoría *bootstrap* del final de esta sección. El
arreglo correcto es remontar el diálogo con `key` en vez de resetear a mano, y eso es un
cambio de cómo el padre renderiza un componente de 1200 líneas — no un lint fix.

### Clasificación

Los números de esta tabla son los del relevamiento inicial; la tabla de arriba tiene los
actuales.

| Regla | Cant. | Qué es | Riesgo real | Costo |
|---|---|---|---|---|
| `@typescript-eslint/no-explicit-any` | 52 | Tipos escapados a `any` | **Medio** | Alto |
| `react-hooks/set-state-in-effect` | 22 | `setState` dentro de `useEffect` | **Bajo-medio** | Medio |
| `@typescript-eslint/no-unused-vars` | 14 | Imports y bindings muertos | Ninguno | Trivial |
| `prefer-const` | 2 | `let` que nunca se reasigna | Ninguno | Trivial (autofix) |
| `@next/next/no-assign-module-variable` | 2 | Variable local llamada `module` | Bajo | Trivial |
| `@next/next/no-img-element` | 1 | `<img>` en vez de `next/image` | Ninguno acá | Ninguno |
| `react-hooks/purity` | 1 | `Math.random()` en render | Ninguno | No se toca |

### 4a. `no-explicit-any` — 52, el bloque grande

Concentración real, no disperso:

| Archivo | Cant. |
|---|---|
| `app/api/generate-quiz/route.ts` | 18 |
| `app/api/teacher/classrooms/[id]/report/route.ts` | 8 |
| `lib/ai-usage.ts` | 5 |
| `app/api/teacher/classrooms/[id]/students/[userId]/route.ts` | 4 |
| `app/(app)/teacher/page.tsx`, `app/api/student/classrooms/route.ts`, `lib/classrooms-server.ts`, `lib/db.ts` | 2 c/u |
| 9 archivos más | 1 c/u |

**Es la contracara de no tener ORM**, que es una decisión explícita (ver CLAUDE.md): el
driver de Neon devuelve las filas sin forma y `any` es el atajo. O sea que es exactamente el
mismo problema que ya se cerró a mano para cuatro queries en la sección 3a — y ahí quedó
documentado por qué importa: los cuatro **degradaban en silencio a "no hay datos"**,
indistinguible de un caso vacío legítimo.

Por eso el riesgo es medio y no cosmético: cada `any` sobre una fila de Postgres es un
contrato de shape que vive únicamente en el string de SQL. Pero el costo también es alto —
el arreglo correcto es declarar una interfaz por query, no un `Record<string, unknown>`
genérico, que suprimiría el problema igual que el `any`.

Dos de los 52 son distintos y hay que mirarlos aparte: los de `lib/db.ts` están en el
`sql` lazy (`let lazySql: any`), donde el `any` es el tipo del cliente de Neon y no de una
fila. Ese se arregla importando el tipo del driver, no escribiendo una interfaz.

### 4b. `react-hooks/set-state-in-effect` — 22, regla nueva

`eslint-plugin-react-hooks@7` la agregó; **no existía cuando se escribió este código**, así
que no es que alguien la ignoró.

| Archivo | Cant. |
|---|---|
| `components/teacher-subject-wizard.tsx` | 5 |
| `components/explanation-modal.tsx`, `components/teacher-classrooms.tsx` | 2 c/u |
| 13 archivos más (páginas de aulas/teacher, navbar, quiz-overlay, curriculum-selector, `use-mobile`…) | 1 c/u |

Se parten en dos grupos que no cuestan lo mismo:

- **Bootstrap de datos** (`navbar.tsx`, `aulas/page.tsx`, `teacher/page.tsx`): un `fetch` en
  un efecto que guarda la respuesta en estado. Es el patrón que la regla marca por defecto y
  el que menos vale la pena reescribir: la salida real es mover la carga al servidor, que es
  un cambio de arquitectura, no un lint fix.
- **Sincronización de estado derivado** (`teacher-subject-wizard.tsx`, `explanation-modal.tsx`):
  estado que se recalcula a partir de props o de otro estado. Estos **sí** conviene cerrarlos:
  son los que producen renders de más y estados imposibles, y el arreglo es derivar en vez de
  sincronizar. `quiz-overlay.tsx` es de este grupo y ya tiene un `eslint-disable` de
  `exhaustive-deps` puesto a mano, señal de que el efecto viene siendo incómodo hace rato.

### 4c. El resto — ruido, salvo dos

- **`no-unused-vars` (14)**: `app/(app)/teacher/page.tsx` (5) y `components/weak-points-section.tsx`
  (4) concentran la mayoría. Cero riesgo, borrado mecánico. Ya venía como warning en el
  preset, así que no bloqueaba nada.
- **`prefer-const` (2)**: `teoricoCollected` y `practicoCollected` en
  `app/api/generate-quiz/route.ts:712-713`. `eslint --fix` los cierra solos. Quedaron para no
  mezclar un cambio de código con el commit que instala la herramienta.
- **`no-assign-module-variable` (2)**: `const module = await import('word-extractor')` en
  `app/api/teacher/programs/extract/route.ts:238` y `.../guide/route.ts:165`. No reasigna
  nada — declara una variable llamada igual que el `module` de CommonJS, que el bundler puede
  terminar sombreando. Se arregla renombrando la variable. **Nota aparte: las dos rutas tienen
  el mismo helper de extracción duplicado**; el lint lo hizo visible de casualidad.
- **`no-img-element` (1)**: el avatar de Google en `components/navbar.tsx:283`. **No aplica**:
  `next.config.mjs` tiene `images.unoptimized: true`, así que `next/image` no optimizaría nada
  y sólo agregaría peso. Se deja como está, por la misma razón que el punto 5 de `npm audit`.
- **`react-hooks/purity` (1)**: `Math.random()` dentro de un `useMemo` en
  `components/ui/sidebar.tsx:611`, para el ancho del skeleton. Es código **vendorizado** de
  shadcn/ui, que CLAUDE.md dice componer y no reescribir. Arreglarlo se perdería en el
  próximo `npx shadcn add`. La regla queda en `warn` sólo para `components/ui/**`, con eso
  escrito en la config.

### Orden sugerido para cerrarlo

Por relación costo/beneficio, no por cantidad:

1. ~~**`prefer-const` + `no-unused-vars` (16)**~~ — **hecho**. Quedan 2 `no-unused-vars` en
   `use-toast`, que es vendorizado.
2. ~~**`no-assign-module-variable` (2)**~~ — **hecho**. Falta todavía decidir qué hacer con el
   helper de extracción duplicado que el lint dejó a la vista.
3. ~~**`no-explicit-any` en `lib/db.ts` (2)**~~ — **hecho**.
4. ~~**`set-state-in-effect`, grupo "estado derivado"**~~ — **hecho** (5 cerrados). Ver el
   detalle en "Estado al 2026-08-06".
5. **`no-explicit-any` sobre filas de Neon (50)** — *pendiente, y es lo que queda grande*.
   Archivo por archivo, empezando por `generate-quiz` que tiene 18. Mismo método que la
   sección 3a: una interfaz por query, con un comentario que apunte al `.sql` del DDL.
6. **`set-state-in-effect`, grupo "bootstrap" (16)** — último, porque el arreglo real es mover
   la carga al servidor, o remontar los diálogos con `key`, y eso no es un lint fix.

Recién con (5) hecho tiene sentido subir las reglas a `error` y meter `npm run lint` en CI.

### Nota: `run.log` estuvo trackeado

El commit `13a1867` incluyó `run.log` — 70 KB, UTF-16, 35.418 líneas, un volcado de
`gh run view --log`. Se sacó del índice con `git rm --cached` y se agregó a `.gitignore`
junto con `*.run.log`. Se le pasó un scan de secretos (tokens de Sentry, npm, claves de
Google, URLs de Postgres) y salió limpio, así que **no hizo falta reescribir la historia**:
el archivo sigue existiendo en los commits viejos y ahí puede quedarse.

---

## 5. Source maps de Sentry con Turbopack — **diagnóstico, sin arreglo**

**Síntoma reportado:** los mapas suben bien durante el build, pero Sentry no los aplica —
el stack llega minificado y el panel ofrece *"Unminify Code"*. En el log de subida varios
`.js.map` aparecen sin debug ID.

Relevado el 2026-08-04 con tres builds locales (`next@16.2.4`, `@sentry/nextjs@10.69.0`),
uno de ellos con `CI=1` para que el plugin dejara de estar en `silent` y escupiera el
*Source Map Upload Report* completo.

### Qué está pasando realmente

**Turbopack es el bundler.** El build imprime `▲ Next.js 16.2.4 (Turbopack)` y deja
`.next/turbopack/`. En Next 16 Turbopack es el default de `next build`, no hace falta ningún
flag — el proyecto migró de bundler sin que nadie lo pidiera explícitamente.

**Por eso Sentry ya no corre como plugin del bundler.** El log muestra:

```
Running next.config.js provided runAfterProductionCompile ...
[@sentry/nextjs - After Production Compile] Info: ...
```

Con webpack, Sentry inyecta los debug IDs *durante* la compilación, desde un plugin. Con
Turbopack no hay dónde engancharse, así que el SDK usa el hook `runAfterProductionCompile`
de Next y **post-procesa el `.next` ya escrito**, inyectando los debug IDs con `sentry-cli`.
Es un camino distinto, más nuevo, y es el que hay que mirar.

### Los `.js.map` sin debug ID: reales, y en su mayoría inofensivos

Los conté. **No son un único problema, son dos, y ninguno de los dos es el que rompe.**

**56 de 240 mapas del servidor no tienen debug ID.** Son exactamente los
`.next/server/app/**/page.js.map` y `**/route.js.map`. Ahora, esos `.js` **no tienen código
de la aplicación**: son stubs de carga de 371 a 966 bytes. `app/api/feedback/route.js`
entero es esto:

```js
var R=require("../../../chunks/[turbopack]_runtime.js")("server/app/api/feedback/route.js")
R.c("server/chunks/_next-internal_server_app_api_feedback_route_actions_0bigvl-.js")
module.exports=R.m(957982).exports
```

El código real vive en `server/chunks/*.js`, **y esos sí tienen debug ID** (184 de 240). Un
stack de servidor apunta a los chunks, no a los stubs. Que aparezcan sin ID en el log es
ruido del reporte, no una pérdida de simbolicación.

**1 de 31 chunks de cliente no tiene debug ID:** `03~yq9q893hmn.js`, 112 KB, el chunk de
polyfills (contiene el shim de `Object.assign`). Ese sí es una pérdida real, pero acotada, y
tiene causa conocida: `widenClientFileUpload` está en su default `false`, que según la
documentación de Sentry excluye *"Next.js-internal code and code from dependencies"*.

Los otros 30 chunks de cliente están **bien**: verifiqué que cada uno arranca con el snippet
de runtime que registra el ID contra el stack…

```js
;!function(){try{var e=...globalThis...,n=(new e.Error).stack;
n&&((e._debugIds||(e._debugIds={}))[n]="0a3168e3-1ce2-400d-aa14-223e15399943")}catch(e){}}();
```

…y termina con `//# debugId=0a3168e3-…`. Los dos extremos del mecanismo están puestos: el
que el navegador lee en runtime y el que `sentry-cli` usa para aparear artefacto y mapa.

**Conclusión incómoda pero importante: la línea del log que llamó la atención no es la causa
del stack minificado.** Los archivos sin debug ID son stubs sin código y un chunk de
polyfills. Arreglarlos no va a desminificar nada de la aplicación.

### Entonces, ¿por qué llega minificado?

Tres hipótesis que sí lo explicarían, ordenadas por probabilidad. **No se puede decidir entre
ellas desde el repo** — hace falta mirar un evento real y el deploy que lo produjo.

#### A. El bug upstream de Next 16 + Turbopack — *la más probable*

[getsentry/sentry-javascript#18248](https://github.com/getsentry/sentry-javascript/issues/18248),
*"Function names remain mangled in Sentry stack traces after upgrading to Next.js 16 +
Turbopack"*. Abierto, etiquetado **State: Blocked** (espera a Turbopack, no a Sentry).
Coincide en versión y en bundler con este proyecto.

**Cómo confirmarlo en 30 segundos:** mirar un stack en el panel. Si el **archivo y la línea
son correctos** pero los **nombres de función siguen ofuscados**, es este. Si no se ve nada
del código fuente, no es este.

#### B. El build que sube no es el que se sirve

Los debug IDs se inyectan **después** de compilar, mutando `.next` (la doc de
`useRunAfterProductionCompileHook` lo advierte: *"Enabling this option will mutate your
Next.js build output"*). Cualquier cosa que reemplace un chunk después de esa inyección —
caché de build reutilizando artefactos de un deploy anterior, un rebuild — deja el navegador
sirviendo un `.js` cuyo ID no está en ningún bundle subido.

**Cómo confirmarlo:** tomar la URL exacta de un frame minificado del issue, bajar ese chunk
de producción, y buscarle el `//# debugId=` del final. Si no lo tiene, o si ese UUID no
aparece en el *Source Map Upload Report* del deploy que lo sirvió, es esto.

#### C. `widenClientFileUpload: false`

Sólo explica frames dentro de código de Next o de dependencias (el chunk de polyfills, o un
frame `[native code]`). **No explica** un stack minificado en código propio. Es un agujero
real pero chico.

### Opciones

| # | Opción | Costo | Qué resuelve |
|---|---|---|---|
| 1 | **Diagnosticar antes de tocar**: mirar un evento real y decidir entre A, B y C | 15 min | Nada por sí solo, pero evita cambiar el build a ciegas |
| 2 | **Volver a webpack**: `next build --webpack` | 1 palabra en `package.json` + build más lento | A y B de una. Es el camino que Sentry soporta hace años |
| 3 | **`widenClientFileUpload: true`** | Build más lento | Sólo C |
| 4 | **Esperar el fix upstream** | Cero | A, cuando llegue. Está *Blocked*, sin fecha |
| 5 | **`next build --no-mangling`** | Bundle más pesado en producción | Enmascara A a costa del usuario final |

El flag `--webpack` **existe en `next@16.2.4`** — lo verifiqué con `npx next build --help`,
está junto a `--turbopack`. No es un downgrade ni un experimento: es la opción de salida que
Next mantiene explícitamente.

### Recomendación

**Hacer (1) y después (2), en ese orden.**

Primero (1) porque el reporte del log llevaba a un callejón: los `.js.map` sin debug ID son
stubs vacíos, y sin mirar un evento real se corre el riesgo de "arreglar" eso y no cambiar
nada. Son quince minutos y descartan o confirman B, que es la única hipótesis que un cambio
de bundler **no** arreglaría si el problema fuera de caché de deploy.

Después (2) `next build --webpack`, salvo que el diagnóstico apunte claro a B. Razones:

- Es el único camino que Sentry soporta plenamente. La subida con Turbopack existe desde
  `@sentry/nextjs@10.13.0`, es reciente, y tiene bugs abiertos y bloqueados justo en esta
  combinación de versiones.
- Es reversible con una palabra, y no toca ni una línea de código de la aplicación.
- El costo es tiempo de build. En un proyecto de este tamaño eso es barato; un stack
  minificado en el único canal de observabilidad que hay, no.

**(3) va de arriba igual**, con cualquiera de las dos decisiones: cuesta un flag y cierra el
chunk de polyfills. **(5) no**: `--no-mangling` le hace pagar al alumno, con bytes, la
comodidad de leer un stack.

Lo que **no** conviene es tocar `deleteSourcemapsAfterUpload`. Está bien como está: borra
sólo los mapas de cliente (`.next/static/`), que son los únicos públicos, y deja los de
servidor, que Sentry necesita en runtime y que nadie puede descargar. Verificado en el build:
0 mapas en `.next/static/`, 240 en `.next/server/`.

### Nota sobre los builds de este diagnóstico

`SENTRY_AUTH_TOKEN` está en `.env.local`, así que **los tres builds subieron bundles de
artefactos al proyecto real** (`personal-667/maestria`), con el `release` tomado del SHA del
commit local de esta rama. Los dos últimos reportaron *"Nothing to upload, all files are on
the server"* — se deduplicaron por hash. No se borró ni se pisó nada, pero quedan un par de
releases con nombre de commit de rama en el panel.

---

## 6. `numeric-answer` sin validación contra datos reales

Al enchufar la corrección determinista de respuestas cortas (2026-08-14) se validaron los dos
módulos contra las 238 respuestas `short_answer` de producción, con
[scripts/report-short-answer-regrade.ts](../scripts/report-short-answer-regrade.ts). El
resultado fue bueno para uno solo de los dos:

| | validación contra producción |
|---|---|
| `lib/short-answer-grading.ts` | **15 recuperadas, 0 falsos positivos** sobre 225 incorrectas |
| `lib/numeric-answer.ts` | **ningún caso**. El camino numérico no se ejecutó ni una vez |

Sigue respaldado sólo por sus 22 tests unitarios. No es bloqueante —su riesgo de falso
positivo es bajo: tolerancia 0 para enteros y `PLAIN_NUMBER` valida la cadena entera, así que
`"3n+2"` no se lee como 3— pero conviene no decir que está probado contra producción, porque
no lo está.

**Por qué no hubo casos.** No es que la coma estuviera bloqueada: `short-answer-input.tsx` es
un `<textarea>` y el examen tiene respuestas con coma (`"8,4"`, `"-4,0"`, `"3,14 < 22/7"`).
La razón es más simple: en ese examen las respuestas numéricas o coincidían literalmente
—el `1/3` de una alumna entró por texto, no por el parser— o estaban derecho mal (`4` contra
`0`, `12` contra `13`). No apareció ni una donde la equivalencia numérica fuera lo que
decidía.

### `type="number"` en `numeric-input.tsx` — **resuelto el 2026-08-14**

Era un bug con consecuencia directa: `numeric-input.tsx` usaba `type="number"`, que en la
mayoría de los navegadores **descarta la coma decimal**. Un alumno en es-AR que escribía
`3,5` obtenía un valor vacío, y el botón "Verificar" quedaba deshabilitado sin decir por qué.
Afectaba al tipo de pregunta `numeric`, no a `short_answer` (ese input siempre fue un
`<textarea>`).

Ahora es `type="text"` con `inputMode="decimal"`, interpretado con `parseNumericAnswer`
—coma, punto, fracción, LaTeX, porcentaje—, y con las dos mitades que hacían falta para que
aceptar más formas sirva de algo: le devuelve al alumno qué entendió ("Leímos: 3,5", con
`formatNumericAnswer`) y le avisa **antes** de enviar cuando no puede interpretar.

`isCorrectNumeric` pasó a delegar en `isNumericallyEquivalent`. El fallback era `?? 0`, o sea
igualdad exacta en punto flotante; ahora sin `tolerance` explícita aplica
`defaultToleranceFor`. **Ninguna pregunta de resultado entero cambia de veredicto** —para
enteros esa función también devuelve 0—; lo que cambia es el caso no entero, donde `0,33`
contra `1/3` ahora acierta y un `7/4` calculado por división ya no puede fallar contra `1.75`
por un error de representación de 1e-17.

**Queda pendiente volver a correr el reporte** cuando haya un examen nuevo: recién con datos
posteriores a este arreglo `numeric-answer` va a recibir las formas equivalentes que el input
viejo no dejaba escribir, y va a haber con qué validarlo contra producción.

---

## Riesgos latentes

Cosas que hoy no molestan y que van a morder si cambia una condición. No son tareas: son
avisos para el momento en que alguien toque justo eso.

### Corepack y el pin de `packageManager`

`package.json` declara `"packageManager": "npm@10.9.8"`, que es el npm que trae Node 22 —
la versión que fija CI ([ci.yml](../.github/workflows/ci.yml#L21)). El entorno de
desarrollo actual corre **Node 24 / npm 11**.

Hoy no pasa nada: Corepack está instalado (0.34.6) pero **no está interceptando `npm`**;
el binario que se ejecuta es el que viene con Node, así que el campo es metadata inerte y
sirve nada más para declarar que el gestor es npm y no pnpm.

Se enciende en dos escenarios:

1. **Alguien corre `corepack enable`.** Ahí Corepack empieza a hacer valer el pin, y la
   diferencia entre el npm declarado (10.9.8) y el local (11.x) pasa de ser cosmética a
   ser un error duro en cada comando.
2. **CI se actualiza dentro de Node 22.** El workflow fija `node-version: '22'`, no una
   versión exacta, así que cuando salga un Node 22 con otro npm, el número pineado deja de
   describir lo que CI realmente usa — que era justamente para lo que se puso.

Si alguna vez molesta, la salida es fijar la versión exacta de Node en el workflow y que
el pin de npm la siga. Se dejó como está a propósito: el valor del campo hoy es declarar
**qué gestor** se usa, no clavar una versión.

### `images.unoptimized: true` y `sharp`

Ver el punto 5 de `npm audit`. Está comentado en `next.config.mjs`.

### `feedback_reports` y el refresco de staging

La migración 019 agrega [`feedback_reports`](../scripts/019-feedback-reports.sql), que guarda
**texto libre escrito por personas reales**. No tiene columna de email, pero es dato personal
de hecho: un alumno que reporta un problema escribe lo que se le ocurre, incluido su nombre
o el de su docente.

[`scripts/anonymize-staging.ts`](../scripts/anonymize-staging.ts) ya borra las dos tablas
equivalentes (`verification_tokens` y `teacher_program_uploads`) y **todavía no borra esta**.
Hoy no molesta porque la tabla no existe en ninguna base; muerde el día que alguien clone
producción a staging después de correr la 019.

El arreglo es una línea (`DELETE FROM feedback_reports`) junto a las otras dos. Quedó sin
hacer a propósito: tocar el script de anonimización es tocar el procedimiento de refresco de
branch, y eso no entraba en el alcance del commit que agregó el botón.

> **Cerrado el 2026-08-12.** La migración 019 se corrió contra producción (era la causa de
> `NeonDbError: relation "feedback_reports" does not exist`, MAESTRIA-Z: el botón de reportes
> devolvía 500 y se perdía todo lo que escribían los alumnos). Con la tabla ya existiendo, el
> riesgo dejó de ser latente, así que el `DELETE FROM feedback_reports` se agregó en el mismo
> movimiento. Contexto completo en [plan-prueba-de-fuego.md](plan-prueba-de-fuego.md).

### Los worktrees de agentes se crean desde el commit base de la sesión, no desde HEAD

Relevado el **2026-08-12** trabajando el plan de la prueba de fuego. No es deuda del proyecto
sino del harness, pero muerde acá y conviene tenerlo escrito antes de la próxima tanda.

Cuando se lanza un agente con aislamiento por worktree, el worktree nuevo **no parte del HEAD
actual de la rama de trabajo**: parte del commit en el que estaba la sesión cuando arrancó.
Verificado sobre cinco worktrees de agentes: los cinco tenían como padre `a3bb055`, el commit
base de la sesión, aunque la rama ya estaba en `d8df17b`.

Es inofensivo mientras cada agente escriba archivos nuevos — cuatro de los cinco lo eran y las
cuatro ramas mergearon limpio. Se vuelve peligroso en el único caso que importa: un agente que
tiene que **modificar** un archivo que cambió después del inicio de la sesión. Ahí trabaja sobre
la versión vieja y, al integrar, o hay conflicto textual o —peor— revierte en silencio el trabajo
intermedio.

Pasó exactamente eso con el agente de layout móvil, y **no rompió nada porque el brief le pedía
verificar una precondición**: "confirmá que este marcador está en el archivo; si no está, PARÁ y
reportá". Paró sin escribir una línea. La lección no es sobre este bug puntual sino sobre la
forma del brief: a un agente que va a modificar código existente hay que darle **cómo verificar
que partió de la base correcta**, no sólo qué cambiar.

La remediación es una línea al principio del brief (`git merge --ff-only <sha>` dentro del
worktree, más la verificación), y así se lanzó el reintento. Mientras el harness siga
comportándose así, cualquier agente que modifique archivos existentes necesita ese paso cero.

---

## Prioridades abiertas

### Arreglar antes de invitar usuarios

1. ~~**`next` → 16.2.12.**~~ — **hecho el 16/08/2026.** Cerró la familia de bypass de
   middleware, y con ella la exposición de las páginas `/teacher/*`, que era lo único sin
   defensa en profundidad detrás.
2. ~~**`next-auth` → último 5.0.0-beta.**~~ — **hecho el 16/08/2026** (beta.32). **Queda
   pendiente el smoke test manual**: login con Google, invitado por código de aula, bloqueo
   de `/teacher` para ALUMNO y switch de rol. Sin eso el ítem no está cerrado del todo —
   ningún test automático cubre el runtime de Auth.js.
3. **Partir el deploy de la migración 016 en dos pasos.** Ya está documentado en
   [staging.md](staging.md#L170) pero no resuelto: las migraciones corren *después* del
   deploy, y la 016 **renombra** `ai_generation_log` → `ai_usage_log`. Deployada de una,
   hay una ventana en la que el código nuevo consulta una tabla que todavía no existe.
   Un `ADD COLUMN` tolera ese desfasaje; un rename no.

### Próximo sprint

4. ~~**Borrar o corregir las interfaces `Db*` sin uso de `lib/db.ts`**~~ — **hecho el 25/08/2026** (borradas).
5. ~~**Primeros dos pasos del orden sugerido de ESLint**~~ — **hecho**, junto con los pasos 3
   y 4 (93 → 70). Lo que sigue es el paso 5: los 50 `no-explicit-any` sobre filas de Neon,
   empezando por los 18 de `generate-quiz`.
6. **Decidir el bundler de producción** (ver 5): mirar un stack real para separar el bug
   upstream de Turbopack de un desfasaje de deploy, y a partir de eso decidir si `next build`
   vuelve a webpack. Mientras tanto, los stacks del panel no son confiables.

### Vivir con esto

5. **`postcss`** — sólo build, y todo el CSS es propio. **Corrección:** *no* se arregla con el
   bump a 16.2.12, como decía este renglón. El directo subió a 8.5.26, pero el vulnerable que
   queda es el que `next` trae empaquetado, y ése sólo lo cierra `next@16.3.1`.
6. **`sharp`** — camino de código muerto por `images.unoptimized: true`, **y sólo mientras esa
   flag siga en `true`**: se reactiva sola si alguien la da vuelta, sin que el audit cambie.
   Ahí `next@16.3.1` deja de ser opcional.
7. ~~**`vite`**~~ — **hecho el 16/08/2026**, vía `vitest` 4.1.10.

---

## 6. Fallas disfrazadas de estado normal — inventario del 24/08/2026

Relevado después del incidente de la migración 023, que dejó `/practicar` caído
**nueve días para todos los niveles** mostrando *"No hay temas cargados para esta
materia todavía"*. La causa era un 500; la pantalla decía "no hay datos".

Es la tercera vez que un fallo se disfraza de resultado válido en este proyecto:

1. **10/08** — `Boolean(undefined) = false` guardaba respuestas cortas como
   incorrectas en silencio.
2. **15/08** — el roadmap describía `scripts/create-staging-branch.ts` como
   existente cuando no existía; nadie lo notó porque el documento se leía bien.
3. **24/08** — este.

El patrón no es un bug: es una **forma**. Dos variantes, medidas sobre 158
archivos de `app/`, `components/` y `hooks/`, y las 40 rutas de `app/api/`.

### 6a. `fetch` de cliente que consumen el body sin mirar `res.ok`

**Actualizado el 25/08/2026: quedan 3 llamadas, las tres del lado docente.**
El camino de alumno está cerrado entero. `pedirJson` y `CargaFallida` ya no son
locales del selector: viven en [lib/pedir-json.ts](../lib/pedir-json.ts) y
[components/carga-fallida.tsx](../components/carga-fallida.tsx) (el helper
compartido que pedía §6c), y el arreglo nuevo es importar, no reescribir.

Cerradas el 25/08 (además de las cuatro del selector, que ya estaban):

| Archivo | Qué distingue ahora |
|---|---|
| `components/onboarding-screen.tsx` | el más caro: un 500 en grades decía "no hay años para tu nivel" a un alumno nuevo. `CargaFallida` con reintento. |
| `app/(app)/aulas/page.tsx` | "falló la consulta" ≠ "no estás en ninguna aula" |
| `app/(app)/history/page.tsx` | historial fallido ≠ vacío; el detalle de intento ya no guarda `[]` ante un 500; `explain-error` y `subjects/meta` con `res.ok` |
| `app/(app)/tips/page.tsx` | cofre vacío ≠ consulta caída |
| `components/diagnostic-report-card.tsx` | "no rendiste" (bloque oculto) ≠ "falló la consulta" (cartel) |
| `app/(app)/page.tsx`, `components/navbar.tsx` | guards de `res.ok`: el default es aceptable, pero el fallo cae al catch y no se parsea el body del error como dato |

**Las 3 que quedan** (lado docente, que sí reporta cuando algo no anda):
`components/share-quiz-dialog.tsx:83`, `components/teacher-classrooms.tsx:158`
y el `useCurriculumLookup` de `components/teacher-subject-wizard.tsx:138`.
No se cerraron con calzador: piden enhebrar estado de error por componentes
grandes (el wizard tiene 1200 líneas) y el retorno es menor.

### 6b. Route handlers cuyo `catch` no reporta — **CERRADO el 25/08/2026**

Las **20 rutas en silencio total** reportan ahora con `captureRouteFailure`
(tags `endpoint` + `operation`), en tres tandas por área: las 6 de alumno
primero (`classrooms/join` GET y POST, `student/*`, `quiz/save-result` — que
además pasó de sus tres `console.error` sin tags a la captura con tags), las 2
compartidas (`user/profile`, `subjects/meta`) y las 13 de docente. Las de
alumno tienen test propio
([tests/student-routes-report-failures.test.ts](../tests/student-routes-report-failures.test.ts)),
mismo contrato que el de curriculum: se afirma sobre la **llamada** al capture,
no sobre el status.

El inventario original, para referencia:

| | # | Qué pasa cuando falla |
|---|---|---|
| Llaman a un `captureXxx` de `lib/observability.ts` | **10** | evento con tags propios, filtrable |
| Sólo `console.error` | **8** | llega a Sentry por la integración de consola, sin tags |
| **Silencio total** | **20** | no llega nada |

Que la diferencia importa está medido: `relation "feedback_reports" does not
exist` (`MAESTRIA-Z`) llegó a Sentry porque `/api/feedback` hace
`console.error`. La de `/api/curriculum/topics` no hacía ni eso, y por eso duró
nueve días.

**Ya cerradas:** las cuatro de `app/api/curriculum/*` (`topics`, `careers`,
`grades`, `subjects`), con test en [tests/curriculum.test.ts](../tests/curriculum.test.ts)
que afirma sobre la **llamada** a `captureRouteFailure` y no sobre el status — el
500 ya se devolvía y no alcanzó.

Las 20 que estaban en silencio total (todas cerradas el 25/08):

```
app/api/classrooms/join/route.ts
app/api/student/assignments/[id]/route.ts
app/api/student/classrooms/route.ts
app/api/student/diagnostic-report/route.ts
app/api/student/guest/claim/route.ts
app/api/subjects/meta/route.ts
app/api/teacher/classrooms/route.ts
app/api/teacher/classrooms/[id]/route.ts
app/api/teacher/classrooms/[id]/assignments/route.ts
app/api/teacher/classrooms/[id]/assignments/[assignmentId]/route.ts
app/api/teacher/classrooms/[id]/members/route.ts
app/api/teacher/classrooms/[id]/members/[memberId]/route.ts
app/api/teacher/classrooms/[id]/report/route.ts
app/api/teacher/classrooms/[id]/students/[userId]/route.ts
app/api/teacher/diagnostic-report/route.ts
app/api/teacher/programs/cleanup-temp/route.ts
app/api/teacher/quizzes/route.ts
app/api/teacher/quizzes/[id]/route.ts
app/api/teacher/tour/route.ts
app/api/user/profile/route.ts
```

La prioridad con la que se cerraron fue la que decía este párrafo: las de
`student/*` y `classrooms/join` primero — las toca un alumno, que no reporta
nada, sólo se va — y son las únicas del grupo que un invitado sin cuenta puede
ejercitar. Por eso son también las únicas con test propio.

### 6c. Lo que haría falta para que no vuelva a crecer

**Hecho en su versión barata el 25/08/2026:** el helper compartido existe
([lib/pedir-json.ts](../lib/pedir-json.ts)) y todo el camino de alumno lo usa.
Lo que queda es de code review: que ningún `fetch` nuevo lo esquive. La regla
de ESLint a medida sigue sin escribirse y probablemente no haga falta.

---

## 7. `topic_mastery` es un caché que miente — relevado el 24/08/2026

Salió al diseñar el reporte de práctica. La tabla existe desde la migración 001
y **no modela lo que su nombre promete**. No se tocó en ese trabajo, por decisión
explícita: o se arregla para registrar todos los intentos, o se borra.

### Lo que está mal

Se escribe en un solo lugar, [save-result/route.ts:231](../app/api/quiz/save-result/route.ts#L231):

```ts
// 5. Actualizar topic_mastery si la nota es >= 6
if (score >= 6) { ... }
```

De ahí salen cuatro defectos, y los cuatro pegan justo donde haría falta:

| Defecto | Consecuencia |
|---|---|
| **Sólo escribe cuando el alumno aprueba** | un alumno que intentó un tema cinco veces y falló las cinco **no tiene ni una fila**. El alumno que más importa es invisible. |
| **`attempts_count` cuenta sólo los intentos aprobados** | el nombre miente; no es "cuántas veces lo intentó". |
| **`highest_score` guarda el máximo** | por construcción no hay trayectoria: 40% → 90% es indistinguible de 90% → 40%. |
| **`mastered_at` no lo escribe ningún camino de código** | la columna existe desde 001 y nunca se usó. |

### Medido en producción (24/08/2026)

```
filas: 77 · alumnos: 8 · temas: 65
attempts_count promedio: 1,03 · máximo: 3
mastered_at poblado: 0 de 77
```

El `mastered_at` en cero no es un dato faltante: es la confirmación de que la
columna es letra muerta. Y un `attempts_count` promedio de 1,03 sobre 77 filas
dice que casi nadie reintentó **y aprobó** el mismo tema — que es otra cosa que
"casi nadie reintentó".

### Por qué NO se extendió para el reporte de práctica

Porque los datos ya están en otro lado. `quiz_attempts` guarda **cada** intento
con `topics[]`, `score`, `completed_at`, `classroom_id` y `assignment_id`. La
trayectoria por alumno y por tema es una consulta ordenada por fecha sobre esa
tabla. No falta modelo: falta leerlo.

Agregarle columnas a `topic_mastery` habría sido construir una segunda fuente de
verdad sobre una primera que ya está rota.

### Las dos salidas

1. **Arreglarla** — que registre todo intento (apruebe o no), que
   `attempts_count` cuente intentos, y que `mastered_at` se escriba al cruzar el
   umbral por primera vez. Sirve como caché de lectura rápida.
2. **Borrarla** — migración que la elimina, y los consumidores
   ([quiz/history](../app/api/quiz/history/route.ts), el reclamo de invitado)
   pasan a derivar de `quiz_attempts`.

**No decidido.** Lo que no puede quedar es el estado actual: una tabla que
responde con seguridad a una pregunta que no sabe contestar.

> Ojo con el consumidor no obvio: `POST /api/student/guest/claim` fusiona
> `topic_mastery` al absorber un invitado en una cuenta, con `GREATEST` sobre
> `highest_score` y suma de `attempts_count`. Cualquiera de las dos salidas
> tiene que pasar por ahí.

### Propuesta para decidir (AL5, 30/11/2026) — sin ejecutar nada

**Números de staging, de sólo lectura** (staging es una clonación anonimizada con los
datos de los e2e y de prueba; la forma es la de producción, los valores no):

| Medida | Valor |
|---|---|
| Filas en `topic_mastery` | **433** · 76 alumnos · 349 temas distintos |
| `attempts_count` | promedio 1,40 · máximo 12 |
| `highest_score` | entre 6,00 y 10,00 (por construcción: sólo se escribe al aprobar) |
| `mastered_at` | **0 de 433** poblados (nulos: 433). Sigue siendo letra muerta. |
| `quiz_attempts` (la fuente que sí registra todo) | **444** intentos · 139 alumnos · 246 práctico, 194 mixto, 4 teórico |
| Filas de `topic_mastery` sin ningún intento de esa materia | 1 |
| Pares (alumno, materia) con un intento aprobado y **sin** fila en `topic_mastery` | 12 (intentos de diagnóstico viejos o de antes de la tabla; ya no se escriben, AK) |

Además, 139 alumnos tienen intentos y sólo 76 tienen fila: **63 alumnos no existen para
`topic_mastery`** (los que nunca aprobaron, que son los que importan).

**Usos en el código** (todos los lugares que tocan la tabla):

| Qué | Dónde |
|---|---|
| Escribe (la única vez, sólo si aprueba y no es diagnóstico) | [save-result/route.ts:398-430](../app/api/quiz/save-result/route.ts#L398) |
| Lee, para «Dominio por tema» de Mi progreso | [history/route.ts:112-122](../app/api/quiz/history/route.ts#L112) → [history/page.tsx:126](../app/(app)/history/page.tsx#L126) y [:446](../app/(app)/history/page.tsx#L446) → [dominio-por-tema.tsx](../components/alumno/progreso/dominio-por-tema.tsx) |
| Fusiona al absorber un invitado | [guest/claim/route.ts:64-81](../app/api/student/guest/claim/route.ts#L64) |
| Está en la lista de respaldo | [lib/respaldo.ts:41](../lib/respaldo.ts#L41) |
| Tipo `TopicMastery` | [lib/types.ts:478](../lib/types.ts#L478) |

Es **un solo consumidor visible** (la tarjeta «Dominio por tema») y tres caminos de código.

**Recomendación: borrarla.** `quiz_attempts` ya trae, por intento, `topics[]`, `score`,
`completed_at` y `mode`; el máximo por tema, la cantidad de intentos y la trayectoria salen
de una consulta (`unnest(topics)` agrupado por alumno, materia y tema, sin diagnósticos,
con `MAX(score)` y `COUNT(*)`). Arreglarla agregaría una segunda fuente de verdad que hay
que mantener sincronizada con la primera, y sin consumidor que necesite la velocidad.
Lo que cuesta borrar: (1) cambiar la consulta de `history/route.ts`; (2) sacar el bloque 5
de `save-result` (menos escrituras por intento); (3) sacar el `INSERT … ON CONFLICT` del
reclamo de invitado (los intentos ya se reasignan); (4) sacarla de `respaldo.ts`;
(5) una migración `DROP TABLE` **con válvula** (primero se despliega el código que ya no
la usa; recién después se dropea). Ojo: en producción el `unnest(topics)` hereda la
mala calidad de los nombres de tema (358 valores distintos en 1.680 respuestas, ver más
abajo); «Dominio por tema» hoy ya sufre eso, así que no empeora.

**Si Mauro prefiere arreglarla:** `save-result` escribe en todo intento no diagnóstico
(apruebe o no), `attempts_count` cuenta intentos, se agrega `ultimo_puntaje` y `mastered_at`
se escribe al cruzar 6 por primera vez; más un backfill desde `quiz_attempts` para los 63
alumnos faltantes. Es más trabajo que borrar y deja las dos fuentes.

### No es un caso aislado — 25/08/2026

`student_misconceptions.resolved` resultó ser el tercer caso de lo mismo:
columna que modela el cierre de un ciclo y que **ningún camino de código
escribe**. Los tres —`mastered_at`, `attempts_count` (que sólo cuenta el camino
de aprobado) y `resolved`— quedaron descritos como una lección propia en
[roadmap.md](roadmap.md), en "Lecciones operativas", con el chequeo de treinta
segundos para no volver a agregar una: buscar la columna fuera de su `.sql` y
ver si aparece en algún `UPDATE`/`INSERT`.

El de `resolved` ya tiene consecuencia visible para el alumno —la tarjeta
"A reforzar" de `/history` sólo puede crecer— así que subió a lo primero del
"Próximo sprint" del roadmap, con el relevamiento de qué soporta el modelo
para decidir quién marca un tema como superado.

---

## 8. Tests que pasan con el bug puesto — barrido del 25/08/2026

Buscado a raíz del mock de JSONB del 24/08: tests que verifican comportamiento
contra un mock que devuelve **exactamente lo que el código espera**, en vez de
lo que devolvería el sistema real. El veredicto general es mejor de lo
esperado — los incidentes de agosto ya endurecieron casi todo (los agregados
van con `::int`, los `DECIMAL` se envuelven en `Number()`, los tests de
grade-short-answer cubren truncamiento y reintento, los de curriculum y
pedagogy afirman sobre la llamada a Sentry). Lo que quedó:

### Cerrado en este barrido (los 3 más peligrosos)

1. **La suite de caracterización de generate-quiz pasaba con la corrupción de
   `\uXXXX` puesta** — todos sus mocks devolvían texto ya limpio. Era el más
   peligroso porque el bug **ya le llegó a un alumno real** (ids 1430-1448).
   Reproducido, arreglado (`decodeStrandedUnicodeEscapes`) y fijado con tres
   tests de regresión verificados en rojo sin el fix. La reproducción además
   exoneró a la regex de `repairQuizJson` que el backlog señalaba: nunca toca
   `\u`; el disparador es el modelo emitiendo doble backslash.
2. **El flujo de regenerar pregunta no tenía ningún test** y es un contrato
   cliente-servidor nuevo (24/08) con JSONB en el medio. Los dos tests nuevos
   usan la forma REAL de las respuestas de la ruta (`{question}` con id
   conservado y `origin: ai_regenerada`; el 502 con `{question: null, error}`)
   y fijan que regenerar NO guarda.
3. **Toda la suite de generate-quiz mockeaba `usage: {}`** — el caso degradado,
   no el real — así que un error en la suma de tokens (que es lo que factura)
   dejaba la suite en verde. Test nuevo con la forma real del SDK que afirma la
   suma de las dos tandas del modo mixto.

### Inventariado y aceptado (no son mocks mentirosos, pero conviene saberlo)

- **`tests/middleware-matcher.test.ts` es léxico**: verifica el patrón
  declarado en `proxy.ts`, no el runtime de Auth.js. Pasa con el runtime roto.
  Ya estaba documentado acá (§3b) y la salida es el smoke test manual
  pendiente, no un unit test.
- **`tests/deployment-env-updated-at.test.ts` es léxico por diseño** — mismo
  enfoque que `migrations.test.ts`, decisión registrada en el roadmap.
- **Los `vi.mock('@/lib/db', () => ({ sql: vi.fn() }))`** (5 archivos) exponen
  un `sql` invocable sin `.query`. Hoy es fiel al uso de esas rutas, pero un
  test futuro sobre código que use `sql.query` (p. ej.
  `lib/diagnostic-report-server.ts`, hoy sin tests) tiene que mockear también
  esa forma — el bug histórico de `lib/db.ts` era exactamente `sql.query`
  tipando bien y siendo `undefined` en runtime.
- **`lib/teacher-quizzes-server.test.ts`** mockea filas con numbers y es
  correcto: la query castea `::int` y el código envuelve en `Number()` igual.

## Racha (AO4, 6/12/2026)

La racha («aprobados seguidos») se sacó de la interfaz del alumno (pantalla de resultados), de los avisos de la campanita (`rachaEnRiesgo`) y del arranque de la app. Los mails nunca la mencionaron. `save-result` ya no la anota ni la devuelve.

**Queda a propósito (sin uso visible):**
- La tabla `rachas_alumno` (migración 032), con sus datos, y su respaldo en `lib/respaldo.ts`.
- `lib/racha.ts`, `lib/racha-server.ts` y sus tests; el texto `RACHA` de `lib/textos.ts` (lo usa `lib/racha.ts`).
- La ruta `app/api/student/racha` (GET/POST), que nadie llama, y `pasarRachaDeInvitado` en `app/api/student/guest/claim`.
- `userProgress.streak`, `updateStreak`/`setStreak` en `lib/store.ts` y la llamada de `components/quiz-overlay.tsx`: se calcula en el navegador, no se muestra.

**Cómo retirarlo del todo:** (1) borrar la ruta `app/api/student/racha` y `pasarRachaDeInvitado` del claim; (2) borrar `lib/racha.ts`, `lib/racha-server.ts`, sus tests y `RACHA` de `lib/textos.ts`; (3) sacar `streak` del store y de `UserProgress`; (4) migración que haga `DROP TABLE rachas_alumno` (antes, sacarla de `lib/respaldo.ts`) y, si se quiere, la columna de racha de la tabla de progreso.
