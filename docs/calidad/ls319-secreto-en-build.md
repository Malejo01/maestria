# LS319 · `MissingSecret` durante el build (CERRADO en LS319b)

Desde LS285 (`lib/secreto-servidor.ts`, `secretoDeAuth()`), con `NODE_ENV=production` y sin `AUTH_SECRET` ni `NEXTAUTH_SECRET`, el secreto de Auth.js es `undefined`. El build local (sin variables) imprime 4 veces `[auth][error] MissingSecret` y sale con exit 0. Los logs de los lotes 62 a 65 lo muestran; los lotes 60 y 61 (anteriores a LS285) no.

## Qué se pudo verificar

1. **Ninguna ruta estática llama a la sesión.** El último listado completo anterior a LS285 (10/12) tiene 11 rutas estáticas, y ninguna lee sesión: `/manifest.webmanifest`, `/opengraph-image`, `/precios/opengraph-image-…`, `/precios/twitter-image-…`, `/profes`, `/profes/opengraph-image-…`, `/profes/twitter-image-…`, `/robots.txt`, `/sin-conexion`, `/sitemap.xml` y `/twitter-image`. `/profes` y `/sin-conexion` son `force-static` y viven bajo `app/(entrada)/layout.tsx`, que no lee sesión. Una página estática no puede hornear «visitante» ni un error de sesión si no la pide.
2. **El resto del listado es dinámico y no depende del secreto en build.** Los layouts `(publica)`, `(app)`, `(aula)` y `admin` llaman a `getViewer()`/`getSession()`. En `next-auth` 5.0.0-beta.32, `auth()` sin argumentos hace `await headers()` antes de leer la configuración: en un prerender eso hace dinámica a la ruta. `/ayuda/[slug]`, `/novedades/[slug]` y `/probar/[nivel]` tienen `generateStaticParams`, pero salen `ƒ` por ese layout (`ayuda`, `novedades` y `probar` figuran `ƒ` en el listado del 10/12). Es el comportamiento de antes de LS285.
3. **Vercel.** Ahí hay `AUTH_SECRET`: `secretoDeAuth()` devuelve el secreto y el error no se produce. El listado de rutas no depende de él, porque lo decide `headers()`/`cookies()` y no el secreto.
4. `app/not-found.tsx` llama a `getViewer()` dentro de un `try/catch` y cae a `/`: si la sesión falla, se muestra igual (y `/_not-found` figura `ƒ`).

## Qué NO se pudo verificar

- **De qué páginas salen exactamente los 4 errores.** El log del build no trae ruta ni traza, y los `verif-lote*.log` guardados son solo la cola (sin listado ○/ƒ), así que no se pudo comparar el listado de un lote posterior a LS285 con el anterior.
- **No se pudo correr el build en este worktree**: `node_modules` es un enlace a la raíz del repo y Turbopack se niega (`Could not find the Next.js package`). Con `turbopack.root` apuntando a la raíz, Turbopack entra en pánico (`TaskId`); con `--webpack` falla el chequeo de tipos de `.next/types` (las rutas `en-vivo/route.ts` y `members/route.ts` exportan helpers `etagDe` e `idsDeAlumnos`, que Next no admite como exports de una ruta). Cambios temporales a `next.config.mjs` revertidos; no queda nada tocado.

## Para cerrarlo (quien tenga un build que funcione, p. ej. el de los lotes)

1. Guardar el log completo del build (no solo la cola) y comparar el listado ○/ƒ/● con el del 10/12 (`build.log`): si es igual, no hay página que cambió de estática a dinámica ni al revés.
2. Para saber de dónde salen los 4 errores, correr una vez con `AUTH_DEBUG=1` o con un `console.trace` temporal en `secretoDeAuth()` cuando devuelve `undefined`.

Sin cambios de código en este ítem. Hasta que se confirme el punto 1, el riesgo que preguntaba el ítem (página horneada «como visitante» o con error) no aparece en lo que se pudo leer.

## LS319b · Cierre (lead, 11/12 noche)

Build de `loop4` (677fed89) en el worktree de los lotes, con `turbopack.root` y un `console.trace` temporal en `secretoDeAuth()` cuando devuelve `undefined` (revertido; nada commiteado). Log completo guardado fuera del repo.

1. **El listado ○/●/ƒ no cambió.** Las rutas estáticas (○) son las mismas 11 del 10/12, anteriores a LS285: `/manifest.webmanifest`, `/opengraph-image`, `/precios/opengraph-image-…`, `/precios/twitter-image-…`, `/profes`, `/profes/opengraph-image-…`, `/profes/twitter-image-…`, `/robots.txt`, `/sin-conexion`, `/sitemap.xml` y `/twitter-image`; más `/icono-pwa/[variante]` (●). Ninguna página pasó de dinámica a estática ni al revés. `/_not-found` sigue `ƒ`.
2. **De dónde salen los 4 errores.** `secretoDeAuth()` se evalúa al cargar el módulo de Auth.js (24 veces, una por worker y bundle: lo importan `lib/ingreso-email.ts` y el bundle de servidor de `lib/`). Eso no imprime nada. Los 4 `[auth][error] MissingSecret` salen **durante «Generating static pages»**, desde `auth()` en el bundle SSR de `lib/`: son los intentos de prerender de páginas que leen la sesión (el `getViewer()` de los layouts y de `app/not-found.tsx`, que lo atrapa en un `try/catch`). Esas páginas igual quedan `ƒ` por `headers()`, como antes; el error se imprime y se descarta.
3. **En Vercel no pasa:** hay `AUTH_SECRET`, `secretoDeAuth()` devuelve el secreto y `auth()` no se queja.

**Conclusión:** el aviso es ruido del build local sin variables; no hornea ninguna página «como visitante» ni con error. No se cambia código. Si molesta en los logs, una opción (para Mauro) es que el build local defina un `AUTH_SECRET` de prueba; no se hizo porque tocaría `.env*`.
