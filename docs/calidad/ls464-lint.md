# LS464 · `npm run lint` al día

## Antes y después

`npm run lint` (`eslint .`, 2381 archivos: `app` 434, `components` 515, `lib` 875, `hooks` 25, `tests` 149, `e2e` 102, `scripts` 264, más la configuración) sobre `ls/ls464-lint-al-dia` (sobre loop4):

| Regla | Errores antes | Avisos antes | Errores después | Avisos después |
|---|---|---|---|---|
| (todas) | 0 | 0 | 0 | 0 |

`eslint . --max-warnings 0` sale con código 0, y con `--report-unused-disable-directives` también: no hay directivas `eslint-disable` que ya no hagan falta. No había nada que arreglar y **no se cambió ningún archivo** en este ítem.

El lint ya había llegado a 0 avisos en tandas anteriores (121 → 43 en LS8–LS32, y 0 en LS57; el roadmap lo anota), y las tandas de después lo mantuvieron: este mismo ciclo corrió eslint sobre cada archivo tocado y salió limpio cada vez.

Se comprobó que las reglas siguen activas y no es un lint «mudo»: un archivo de prueba con un import sin uso, una variable sin uso y un `let` que nunca se reasigna da tres avisos (`@typescript-eslint/no-unused-vars` ×2 y `prefer-const`).

## Reglas que están en `warn` por configuración

La config (`eslint.config.mjs`) deja en `warn` y no en `error` un grupo de reglas, con su motivo escrito ahí (`no-explicit-any`, `react-hooks/set-state-in-effect`, `react-hooks/purity`, `ban-ts-comment`, `no-unused-vars` con `^_`). Hoy ninguna da avisos, así que podrían volver a `error` sin romper nada; **no se tocó la configuración** (el ítem lo pide así). Es una decisión de Mauro/lead: subirlas a `error` impediría que vuelvan sin que nadie lo note, porque el CI (`npm test` y `npm run build`) no corre el lint.

## Directivas `eslint-disable` que hay (42, en 33 archivos)

Ninguna sobra (ver arriba). Por regla:

| Regla | Directivas |
|---|---|
| `react-hooks/set-state-in-effect` | 25 (cargas de datos y relojes, anotadas en LS8–LS32) |
| `@typescript-eslint/no-explicit-any` | 8 (filas de Neon sin forma, p. ej. `lib/repaso-server.ts`, `lib/tarea-alumno-server.ts`) |
| `react-hooks/exhaustive-deps` | 4 |
| `@next/next/no-location-assign-relative-destination` | 3 |
| `@typescript-eslint/ban-ts-comment` | 1 |
| `@next/next/no-img-element` | 1 (`app/icono-pwa/[variante]/route.tsx`: una ruta que dibuja un PNG, no una pantalla) |

Las cuatro de `exhaustive-deps` y las que cambiarían comportamiento al sacarlas (agregar la dependencia haría repetir un pedido o reiniciar un reloj) **no se tocaron**. Cinco de esas directivas no llevan el motivo en la misma línea (`app/(app)/autodidacta/[id]/page.tsx:129`, `components/autodidacta/trabajo-practico.tsx:84`, `app/icono-pwa/[variante]/route.tsx:45`, `lib/repaso-server.ts:44`, `lib/tarea-alumno-server.ts:60`); en la mayoría el comentario de arriba lo explica, y quedan anotadas por si alguna vez se quiere un ` -- motivo` explícito.

## Verificación

`npx eslint . --max-warnings 0` (salida 0), `npx eslint . --report-unused-disable-directives --max-warnings 0` (salida 0). Sin cambios de código, no hay tests ni `tsc` que correr para este ítem.
