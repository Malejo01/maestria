# Rendimiento en celular con sesión · AM8 (05/12/2026)

Continúa `rendimiento-celular-2026-11-30.md` (AL3). Meta: algo útil visible en menos de 2,5 s (LCP, 4G emulado) en las pantallas con sesión más usadas.

## Método

- Build de producción del worktree (`npm run build`) servido con `scripts/qa/prod-contra-staging.mjs` en :3100, contra la base de staging. El script lee `.env.staging.local` y `.env.local` (de `MAESTRIA_RAIZ_ENV` o del cwd), se niega si las dos bases son la misma y no imprime los `.env`.
- Medición con `scripts/qa/rendimiento-celular.mjs`: Chromium móvil 412 × 823, CPU × 4, red 4G lenta (150 ms, 1,6 Mbps), caché apagada, mediana de 3. Ahora acepta `MAESTRIA_COOKIE=<archivo.json>` (la cookie de sesión de staging) e informa los KB de JavaScript transferidos.
- Sesiones: docente Irina (`stg-user-0008`) y alumna `stg-demo-sofia`. En `/sign-in/dev` no aparece ningún alumno (la lista muestra primero 60 docentes), así que la cookie de la alumna se armó con la misma clave de staging, sin imprimirla.
- «Antes»: la rama de integración donde arrancó AM8. «Después»: esta rama.
- LCP es el de Chromium: toma el elemento de texto o imagen más grande que se pintó. Una pantalla cuyo título sale rápido y cuyo contenido llega por una consulta del navegador puede marcar un LCP bueno con el contenido todavía en esqueleto (lo marco en la tabla).

## Tabla (mediana de 3)

| Pantalla | Rol | FCP antes → después | LCP antes → después | TBT antes → después | CLS antes → después | JS KB antes → después |
|---|---|---|---|---|---|---|
| Inicio del docente (`/teacher`) | docente | 4396 → 980 | 5864 → 5668 | 811 → 651 | 0,269 → 0,111 | 444 → 446 |
| Mis grupos (`/teacher?seccion=alumnos&vista=grupos`) | docente | 4308 → 964 | 4308 → 964 (*) | 735 → 564 | 0,004 → 0,017 | 444 → 446 |
| Ficha del alumno (`/teacher/alumnos/<id>`) | docente | 4592 → 964 | 4592 → 964 (*) | 707 → 692 | 0,010 → 0,084 | 477 → 482 |
| Inicio del alumno (`/aulas`) | alumno | 4360 → 1016 | 5916 → 1036 | 664 → 597 | 0,131 → 0,010 | 475 → 481 |
| Una tarea (`/aula/<código>`) | alumno | 856 → 2000 | 4272 → 2000 | 188 → 209 | 0,034 → 0,000 | 315 → 315 |
| Practicar (`/practicar`) | alumno | 4168 → 904 | 5740 → 4868 | 661 → 505 | 0,042 → 0,042 | 429 → 435 |

(*) El LCP es el título de la pantalla; el contenido de la pestaña (la lista de grupos, la ficha) lo pide el navegador después y sigue llegando por consulta. Para esas dos el número cuenta que algo útil (título, barra, esqueleto) aparece al segundo, no que los datos estén.

Cumplen LCP < 2,5 s: Mis grupos (*), ficha (*), inicio del alumno y tarea. No cumplen: inicio del docente (5,7 s) y Practicar (4,9 s). Una corrida intermedia del inicio del docente dio LCP 1640 con TBT 5800: la variación entre corridas de esa pantalla es grande porque el elemento más grande cambia según qué consulta llega primero.

## Qué se hizo

1. **La sesión baja con la página (causa A, la de mayor impacto).** `app/(app)/layout.tsx` y `app/(focus)/layout.tsx` envuelven todo en un `SessionProvider` con la sesión leída en el servidor (`getSession()`, en paralelo con `getViewer()`). Antes, `OnboardingGate` devolvía `null` hasta que el navegador bajaba el JavaScript, hidrataba y recibía `/api/auth/session`: el HTML del servidor llegaba vacío. Ahora el caparazón y el esqueleto de cada pantalla vienen en el primer HTML. FCP: de 4,2–4,6 s a ~1 s en todas las pantallas con sesión. `OnboardingGate` además dibuja el contenido (no `null`) si la sesión llegara a estar cargando.
2. **`app/(app)/loading.tsx`**: esqueleto inmediato al navegar entre pantallas con sesión.
3. **Inicio del alumno (`/aulas`) leído en el servidor (causa B).** La consulta de la ruta `/api/student/classrooms` se movió a `lib/aulas-del-alumno-server.ts`; la ruta y la página la usan. `app/(app)/aulas/page.tsx` es ahora un Server Component y la pantalla cliente pasó a `components/alumno/mis-aulas.tsx` con la lista inicial. Las tareas ya no esperan al repaso: sólo el repaso y la práctica (que van debajo) esperan. LCP 5,9 s → 1,0 s y CLS 0,131 → 0,010. El invitado sigue leyendo todo como antes (necesita además su contador de prácticas).
4. **Una tarea (`/aula/<código>`).** La vista previa del grupo se leyó en el servidor (`lib/vista-del-grupo-server.ts`, que usa también la ruta GET) y la sesión baja con la página: no hay «Buscando el grupo…» ni el salto del formulario de nombre a «Entrar como…». LCP 4,3 s → 2,0 s. FCP sube de 0,9 a 2,0 s porque el HTML ahora espera dos consultas en el servidor; el LCP baja a la mitad.
5. **`scripts/qa/prod-contra-staging.mjs`** y soporte de cookie y JS transferido en `rendimiento-celular.mjs`.

## Pendiente (por orden de impacto)

- **Inicio del docente (`/teacher`, «Hoy»).** Sigue en 5,7 s de LCP: el contenido grande (avisos, «Esta semana», tareas) llega de 10 a 15 consultas del navegador, en cascada (`/api/teacher/plan`, `onboarding`, `esta-semana`, `quizzes`, `avisos`…). Hace falta pasar la página a Server Component con esas consultas en paralelo y datos iniciales por props. Es el cambio grande; `components/docente/mis-tareas.tsx` y `revisar-cuestionario.tsx` están en manos de AM5 parte 2, por eso no se tocó.
- **Practicar (`/practicar`).** El bloque «Temas de tu profe» y la entrada al modo autodidacta se piden desde el navegador (`/api/student/classrooms`, `/api/autodidacta`). Mismo patrón que `/aulas`: la lectura al servidor.
- **Mis grupos y ficha del alumno:** los datos de la pestaña siguen llegando por consulta del navegador. El título sale en 1 s, el contenido no.
- **Ancho de JavaScript:** sigue en 440–480 KB transferidos; con ~1,6 Mbps eso son ~2,3 s sólo de descarga. Bajarlo (partir `app-guards`, los diálogos y el store) es el siguiente paso para que el contenido hidrate más pronto.
- **`/sign-in/dev` sin alumnos:** la lista se corta en 60 y los docentes van primero.
