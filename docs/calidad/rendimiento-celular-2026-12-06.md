# Rendimiento en celular con sesión · AQ1 (06/12/2026)

Continúa `rendimiento-celular-2026-12-05.md` (AM8). Quedaban dos pantallas fuera de la meta de LCP ≤ 2,5 s: inicio del docente (`/teacher`, 5,7 s) y Practicar (`/practicar`, 4,9 s).

## Qué era el LCP (por lectura del código)

- **`/practicar`**: el elemento grande era el selector de nivel (`CurriculumSelector`). `page.tsx` era un componente de cliente que no lo dibujaba hasta saber si el alumno tenía grupos: «Temas de tu profe» pedía `/api/student/classrooms` desde el navegador y la pantalla mostraba sólo «Cargando…» (`listo = status !== 'loading' && (!necesitaTemas || temasListos)`). Además `/api/autodidacta` se pedía aparte para la tarjeta «Me preparo solo». Cadena: HTML → JS (~435 KB) → hidratar → fetch de grupos → recién ahí el selector.
- **`/teacher` (Hoy)**: el HTML del servidor traía el esqueleto de «Mis alumnos» porque `seccionLista` (la sección del store de Zustand, que arranca en `materias`) sólo coincide con la URL después de un `useEffect`. Los accesos grandes de AN3 y los avisos del plan aparecían recién tras hidratar y tras `/api/teacher/plan`. La versión del plan decide además cuál es el cuarto acceso (placeholder hasta saberlo).

## Qué se cambió

1. **`/practicar`**: `page.tsx` es ahora un Server Component. Para un alumno con cuenta lee en paralelo `aulasDelAlumno(viewer)` (la misma lectura de `/aulas`) y `leerAutodidacta(viewer.id)`, y se las pasa a `practicar-cliente.tsx` (`inicial`). Con `inicial`: `temasListos` arranca en verdadero, `TemasDeTuProfe` dibuja los grupos sin pedirlos, la tarjeta de autodidacta ya sabe si va. El selector sale en el HTML del servidor. Docente e invitado no leen nada (como antes). Si la lectura falla, cae al camino de siempre (consultas del navegador).
2. **`/teacher`**: `page.tsx` es un Server Component que lee el plan (`lib/plan-del-panel-server.ts`, la misma lógica de `GET /api/teacher/plan`, con su válvula) y renderiza `components/docente/panel-del-docente.tsx` (el contenido de la página de antes, sin cambios de lógica ni de textos). «Hoy» ya no espera a que el store coincida con la URL: se dibuja en el HTML (avisos del plan, accesos grandes, buscador). `MisTareas` y `MisMaterias` se montan sólo con el store alineado (`seccionLista`), así que no se ve «Mis materias» un instante. `usePlanDocente` acepta el plan inicial y se salta la primera lectura.
3. `GET /api/teacher/plan` usa `planDelPanel` (una sola lectura, dos entradas).

## Lo que no se cambió (a propósito)

- Materias, tareas, «Esta semana» y «Tus primeros pasos» siguen por consulta del navegador. Quedan bajo el pliegue o son pequeños (el LCP sólo cuenta lo que está a la vista); `PrimerosPasos` lee `localStorage` al montar, y darle datos de servidor produciría un desajuste de hidratación.
- Ancho de JavaScript (~440 KB): sin tocar.
- Los `data-recorrido` quedan donde estaban (`accesos-grandes.tsx` no se tocó).

## Cómo medir (lo corre el lead)

Igual que en AM8: `npm run build`, `scripts/qa/prod-contra-staging.mjs` en :3100 y `scripts/qa/rendimiento-celular.mjs` con `MAESTRIA_COOKIE=<cookie de staging>` para docente Irina (`/teacher`) y alumna `stg-demo-sofia` (`/practicar`), mediana de 3. Mirar también `/history` y la página de un grupo (TBT), que no se tocaron en esta pasada.

## Tabla (mediana de 3)

| Pantalla | FCP antes → después | LCP antes → después | TBT antes → después | CLS antes → después | JS KB antes → después |
|---|---|---|---|---|---|
| `/teacher` | 980 → 1376 | 5668 → **1376** | 651 → 3119 (*) | 0,111 → 0,000 | 446 → 461 |
| `/practicar` | 904 → 1852 | 4868 → **1852** | 505 → 3616 (*) | 0,042 → 0,010 | 435 → 451 |
| `/aulas` (control, sin cambios) | 1016 → 1448 | 1036 → 1448 | 597 → 3796 (*) | 0,010 → 0,010 | 481 → 503 |

Medido por el lead el 06/12 (mediana de 3, build de producción contra staging en :3100, `scripts/qa/rendimiento-celular.mjs`). **Meta de LCP ≤ 2,5 s cumplida en las dos.** El LCP ahora es el primer pintado: el contenido sale en el HTML del servidor.

(*) El TBT y el FCP de esta corrida no son comparables: la máquina tenía a la vez dos dev servers (uno con ~11 GB) y varios agentes corriendo vitest. `/aulas`, que no cambió, subió igual (597 → 3796 ms). Repetir el TBT con la máquina libre antes de sacar conclusiones.

**Hallazgo:** la cookie de sesión armada a mano tiene que llevar `isOnboarded: true`; sin eso `OnboardingGate` muestra el onboarding («Cargando…») y se mide otra pantalla. Puede haber afectado la medición de `/teacher` de AM8.

## Riesgo a mirar al medir

- `/teacher` ahora se dibuja en el servidor con componentes que antes sólo corrían en el navegador: mirar la consola por avisos de hidratación en «Hoy» (docente nuevo, con plan en prueba, con plan vencido).
- El plan ahora se lee en la página (una consulta más por visita) y TTFB sube un poco; el LCP debería bajar bastante más.
