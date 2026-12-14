# LS423 · `getViewer` y `getTeacherViewer`, una lectura por render

## Qué se hizo
En `lib/auth-session.ts`, `getSession`, `getViewer` y `getTeacherViewer` van envueltos en `React.cache()`, y `getViewer` lee la sesión a través de `getSession` (antes llamaba a `auth()` aparte). Misma firma, mismo resultado; solo cambia que dentro de un mismo render de servidor se lee una vez.

## Cómo se verificó que `cache` hace solo eso (React 19.2.5 y Next 16.5.0, en `node_modules`)
- `react/cjs/react.react-server.development.js`, `exports.cache`: sin un «dispatcher» activo ejecuta la función tal cual (`if (!dispatcher) return fn.apply(null, arguments)`); con él, memoriza en el mapa que le da `dispatcher.getCacheForType`.
- `react-server-dom-webpack-server.node.development.js`, `DefaultAsyncDispatcher.getCacheForType`: `cache = resolveRequest() ? request.cache : new Map()`. El caché es el del **pedido** (el `request` del render, que se descarta al terminar) y, sin un render en curso, es un `Map` nuevo en cada llamada: no comparte nada.
- La versión de React que corre en las pruebas y en el cliente (`react.development.js`) define `cache` como `fn.apply(null, arguments)`: no memoriza.
- Conclusión: dedupe solo entre layout, página y `generateMetadata` del mismo pedido de RSC; en route handlers (no son un render de Flight) cada llamada lee como antes; **no hay caché de módulo ni entre pedidos**.

`getTeacherViewer` sigue releyendo el rol de la base en cada pedido (a propósito, para ver un cambio de rol sin cerrar sesión); lo único que cambia es que dos llamadas del mismo render comparten esa lectura.

## Medida (con `sql` y `auth` mockeados, `lib/auth-session.render.test.ts`)

| Un render | Antes | Después |
|---|---|---|
| invitado: layout (`getViewer`) + página (`getViewer`) | 2 `SELECT users` | 1 |
| layout (`getSession` + `getViewer`) + página (`getViewer`), cuenta | 3 `auth()` | 1 |
| docente: layout (`getViewer`) + página (`getTeacherViewer`) | 1 `SELECT role` + 2 `auth()` | 1 `SELECT role` + 1 `auth()` |
| `/teacher/alumnos/[userId]`: `generateMetadata` + página (`getTeacherViewer` ×2) | 2 `SELECT role` | 1 |
| `/aulas`: `getViewer` + `getTeacherViewer` | 1 `SELECT role` + 2 `auth()` | 1 `SELECT role` + 1 `auth()` |

(Los conteos de `auth()` salen de la lectura del código: lo que decodifica el JWT.)

## Tests (`lib/auth-session.render.test.ts`, 7)
Como la versión de React de las pruebas no memoriza, el test reemplaza `cache` por una que sí, con un «pedido» que se puede reiniciar. Estaban en rojo 3 (las de «un mismo render») antes de envolver:
- invitado: una sola consulta a `users`; `getSession` + `getViewer`: un solo `auth()`; `getViewer` + `getTeacherViewer`: un solo `SELECT role`.
- sin sesión ni invitado: null y cero consultas.
- **Entre pedidos**: un cambio de rol ALUMNO a DOCENTE se ve; un invitado reclamado por una cuenta deja de serlo; un cierre de sesión se ve (no hay caché de módulo).
Corrida: `lib` y `app/api` completos (593 archivos, 6714 tests), `app/(app)`, `app/(publica)` y `app/(entrada)`, en verde; tsc y eslint limpios.

## Rutas de API que lo llaman dos veces: ninguna lo hace en el mismo pedido
Las 10 rutas que aparecían con dos llamadas son handlers distintos (`GET` y `PUT`/`POST`/`PATCH` del mismo archivo) o ramas excluyentes (`pista`: con asignación o sin ella; `generate-quiz`: la práctica extra sale antes de la segunda lectura). No hubo nada que pasar por parámetro.

## Para mirar en el navegador
Nada visible. Un docente que cambia de rol (o un invitado que se registra) ve el cambio en la pantalla siguiente, igual que antes.

## Para Mauro
Sin migraciones ni variables. Es un cambio de Next/React a comprobar en un deploy de prueba: que el layout y la página sigan resolviendo el mismo viewer (los tests simulan el caché del render, no lo ejecutan Next de verdad).
