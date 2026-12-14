# LS306 · Lo que se expone al compilar

Revisado sobre `loop4/integracion` (11/12/2026), leyendo el código y la configuración. No leí `.env*`, no compilé y no hice pedidos a ningún sitio. Lo que no se pudo verificar sin compilar o sin mirar producción está marcado.

Resultado: **no encontré nada que se filtre hoy**. Dejé una guardia nueva (`tests/exposicion-al-compilar.test.ts`) que sostiene los dos puntos que se pueden comprobar por código. Quedan tres cosas para mirar a mano (source maps, `server-only`, `cause` en un log).

## 1. Variables `NEXT_PUBLIC_*`

Se incrustan en el JS público. Las que usa el código (solo nombres):

| Variable | Dónde | ¿Secreto? |
|---|---|---|
| `NEXT_PUBLIC_SENTRY_DSN` | `instrumentation-client.ts`, `sentry.*.config.ts`, CSP | No: un DSN solo permite **enviar** eventos al proyecto; es público por diseño de Sentry |
| `NEXT_PUBLIC_SITE_URL` | `lib/sitio.ts` | No: dominio del sitio |
| `NEXT_PUBLIC_VIDEO_DEMO_URL` | portada, CSP | No: link de YouTube o Vimeo (`lib/portada.ts` no deja pasar otro host) |
| `NEXT_PUBLIC_DEFAULT_JURISDICTION` | `lib/curriculum-config.ts` | No |
| `NEXT_PUBLIC_VERCEL_ENV`, `NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA` | Sentry (entorno y release) | No |

Ninguna es un secreto ni una URL con credenciales **por cómo se usan en el código**. El valor real de cada una en Vercel no lo miré (el DSN de Sentry y las URL no deberían llevar usuario:clave; lo puede confirmar Mauro en un vistazo).
Ningún archivo `'use client'` lee `process.env.X` que no sea `NEXT_PUBLIC_*` (comprobado).

Guardia: el test falla si aparece una `NEXT_PUBLIC_*` fuera de esa lista o con nombre de secreto.

## 2. Módulos de servidor en componentes de cliente

- 252 archivos `'use client'`. Seguí sus imports de valor **transitivamente** (los `import type` se borran al compilar y no cuentan; los `import()` dinámicos sí). Ninguno alcanza `lib/db`, `@neondatabase/serverless`, `next/headers`, `@vercel/blob`, `@/auth` ni `next-auth` de servidor (`next-auth/react` sí es de cliente y está bien).
- Los 99 `lib/*-server.ts` solo aparecen en componentes de cliente como `import type`. Correcto.
- Guardia nueva: `tests/exposicion-al-compilar.test.ts` (comprobé que falla con un componente de cliente que importa `@/lib/db`).

### `server-only`

Hoy **ningún** archivo lo importa y el paquete no está en `package.json`. Next lo resuelve igual por un alias interno (`next/dist/compiled/server-only`), así que `import 'server-only'` compilaría sin instalar nada.

Propuesta, no hecha porque toca 99+ archivos y la config de pruebas:
1. Sumar `import 'server-only'` a los `lib/*-server.ts` y a `lib/db.ts`, `lib/auth-session.ts`, `lib/secreto-servidor.ts`, `lib/firma.ts`.
2. Costo: Vitest no tiene ese alias y **todas** las pruebas que importen esos módulos fallarían. Hace falta un `alias` en `vitest.config.ts` (`'server-only'` hacia un módulo vacío).
3. Beneficio: hoy la protección es la guardia del punto 2 (que ya cubre la cadena completa); `server-only` agrega un error de compilación nativo de Next si alguien lo rompe. Es defensa en profundidad, no cierra un hueco actual.
4. Si se hace, la guardia que lo exige sería: «todo `lib/*-server.ts` empieza con `import 'server-only'`».

Prioridad baja. Lo dejo a decisión del lead (toca `vitest.config.ts`).

## 3. Source maps

- `next.config.mjs` no define `productionBrowserSourceMaps`. Con Turbopack, `withSentryConfig` lo **enciende solo** (lo leí en `@sentry/nextjs/.../getFinalConfigObjectBundlerUtils.js`) y la config pide `deleteSourcemapsAfterUpload: true`: se suben a Sentry y se borran del bundle.
- **No pude verificar** (necesitaría compilar y mirar el resultado, o pedir un `.js.map` a producción) que los `.map` no queden publicados. El riesgo concreto: si en un build no hay `SENTRY_AUTH_TOKEN`, no se sube nada; si en ese caso tampoco se borran, los `.map` quedarían servidos desde `_next/static`. `docs/deuda-tecnica.md` ya anota que sin el token «el build no sube nada y no avisa».
- Para Mauro, un minuto: en el sitio de producción, abrir en el navegador la URL de un chunk `.../_next/static/chunks/<alguno>.js` y agregarle `.map`; si responde 404, está bien. Y confirmar que `SENTRY_AUTH_TOKEN` está en Vercel (producción y preview). Un build local que corra el lote puede mirar `.next/static/**/*.map` después de `npm run build` sin token.
- Un `.map` publicado mostraría el código fuente de la app, no secretos (los secretos no están en el código). El impacto es de propiedad intelectual y de facilitar el análisis, no de acceso.

## 4. `public/`

25 archivos: capturas de ayuda (`public/ayuda/*.png`, `public/portada/*.png`), `public/profes/*` (webp y un mp4 de 650 KB), íconos y `sw.js`. Ningún PDF, JSON, CSV, SQL, `.env`, `.map` ni zip. Miré dos capturas de ayuda: muestran «Grupo de ejemplo», alumnos de ejemplo y `localhost:3000`, sin datos reales. No revisé una por una las otras 20 imágenes ni el video.

## 5. Errores en producción

- Páginas: `app/global-error.tsx` recibe `error` pero no muestra mensaje, stack ni `digest` (solo lo recibe por prop). Next en producción ya oculta el mensaje de los errores de servidor y manda un `digest`.
- Rutas API: no encontré una que devuelva `err.message`, `err.stack` ni `String(err)` al cliente. Los detalles van solo a `console.error` (`generate-quiz`, `quiz/history`, `quiz/attempt`).
- `app/api/teacher/programs/guide/route.ts` devuelve `details: error.flatten()` ante un `ZodError`: son los campos inválidos del propio pedido, no del servidor. Correcto.
- Hallazgo menor, **sin cambiar**: `app/api/generate-quiz/route.ts:231-235` loguea `err.cause` y 500 caracteres del stack. Va solo a los logs de Vercel, no al cliente. Si la causa trae el cuerpo de una respuesta del proveedor de IA con datos de un alumno, ahí quedaría. Bajo; para el loop si se quiere recortar.

## Resumen

| # | Punto | Estado | Guardia |
|---|---|---|---|
| 1 | `NEXT_PUBLIC_*` | Limpio | Sí, nueva |
| 2 | Servidor en cliente | Limpio (cadena completa) | Sí, nueva |
| 2b | `server-only` | No usado; propuesta con costo en Vitest | Pendiente de decidir |
| 3 | Source maps | No verificable sin compilar o sin mirar producción | Chequeo manual para Mauro |
| 4 | `public/` | Limpio | No |
| 5 | Errores | Sin stack al cliente; `cause` en un log | No |
