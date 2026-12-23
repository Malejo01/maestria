# DB5 · La ficha del instituto lee en paralelo: el A/B

Tanda: [tanda-db-2026-12-21.md](../tandas/tanda-db-2026-12-21.md), ítem DB5 (C231). Fecha: 21/12/2026.

## Decisión: **queda**

El LCP de la pantalla 7 baja **21 %** a 390 y **20,5 %** a 1366 (regla: al menos 10 %), con el control (pantalla 1) en +0,9 % (regla: ±5 %). CLS 0 y JS sin cambio.

## Cómo se midió

- «Con»: `tanda-db/integracion` en `f4c9ee79`, build hecho en el worktree `db`. «Sin»: el mismo commit con `git revert --no-commit 3f0cd558` (solo DB5), build en el worktree `cy5a`. Los dos con `turbopack.root` puesto para el build y revertido. El «sin» se construyó sin las tres llaves del portal (son de ejecución, no de build; la pantalla anduvo igual).
- Cada rama se sirvió en :3200 con `scripts/qa/prod-contra-staging.mjs`, con las tres llaves y `ADMIN_EMAILS=stg-admin-qa@staging.invalid`. Sesiones desde un dev server en :3100 (`E2E_SESION_BASE`).
- `CY4_MEDIR=1`, `e2e/cy4-carga-del-piloto.spec.ts -g "(1|7|8) · "`: 390 × 844 (7b a 1366), CPU 4×, 4G lenta, sin caché, 3 cargas por corrida.
- Orden intercalado: sin 1, con 1, con 2, sin 2, sin 3, con 3 (3 corridas por rama = **9 cargas por rama y pantalla**).

## Tabla (mediana de 9 cargas; entre paréntesis, las tomas de cada corrida)

LCP en ms.

| Pantalla | sin | con | Cambio |
|---|---|---|---|
| 7a · ficha a 390 | **2676** | **2104** | **−21 %** |
| 7b · ficha a 1366 | **2652** | **2108** | **−20,5 %** |
| 1 · control, link del curso sin sesión | 1380 | 1392 | +0,9 % |

| Pantalla | LCP sin, por corrida | LCP con, por corrida |
|---|---|---|
| 7a | 1952/2680/2744 · 1928/2728/2664 · 1904/2676/2720 | 1780/2404/2448 · 1792/2400/2428 · 1748/2104/2088 |
| 7b | 1944/2676/2652 · 1920/2708/2672 · 1940/2644/2680 | 1832/2408/2400 · 1704/2420/2108 · 1768/2052/2108 |
| 1 | 1388/1380/1396 · 1372/1392/1364 · 1352/1420/1380 | 1388/1420/1368 · 1392/1400/1384 · 1436/1384/1460 |

Otras métricas (mediana de 9):

| | TBT sin | TBT con | CLS | JS KB |
|---|---|---|---|---|
| 7a | 382 | 484 | 0 / 0 | 383 / 383 |
| 7b | 512 | 492 | 0 / 0 | 383 / 383 |
| 1 (control) | 263 | 319 | 0 / 0 | 322 / 322 |

El TBT del control se movió +21 % entre ramas con una página idéntica: es ruido de la máquina (la misma pantalla 1, mismo JS). El TBT no entra en la regla de DB5. El TBT de la ficha tampoco muestra una mejora clara (el trabajo que se movió es del servidor), y no es lo que decide.

## Chequeos

- `ai_usage_log` de staging: 1279 antes y 1279 después en las 6 corridas; pedidos de IA 0 (test 8 verde).
- Filas `stg-cy4-` después de cada corrida: 0 usuarios, 0 cursos, 0 programas.
- `next.config.mjs` y `next-env.d.ts` quedaron sin cambios en los dos worktrees. :3100 y :3200 apagados; :3000 no se tocó.
