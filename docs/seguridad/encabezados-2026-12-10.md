# Encabezados de seguridad (BL6) · 10/12/2026

Todo vive en `lib/encabezados-de-seguridad.mjs` y `next.config.mjs` los aplica a todas las rutas (`/:path*`) desde `headers()`. Los fija `lib/encabezados-de-seguridad.test.ts`.

La política de contenido va en **modo solo reporte**: el navegador avisa lo que bloquearía y no bloquea nada. Pasar a bloqueo es decisión de Mauro (lista al final).

## Cada encabezado y por qué

| Encabezado | Valor | Por qué |
|---|---|---|
| `Content-Security-Policy-Report-Only` | ver abajo | Mide qué rompería una CSP real sin romper nada. |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Las rutas llevan ids (tareas, alumnos, fichas): a otros sitios sólo sale el origen. |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()` | Nada de la app usa esos permisos (no hay `getUserMedia`, `geolocation`, `capture=` ni Payment Request). Los `<input type="file">` de importar programa y alumnos no piden el permiso de cámara del documento. |
| `X-Frame-Options` | `DENY` | Nada se embebe a sí mismo. Es el que bloquea de verdad hoy (la CSP sólo reporta). |
| `X-Content-Type-Options` | `nosniff` | El navegador no adivina tipos de archivo. |

## La CSP, directiva por directiva (lo que la app realmente carga)

| Directiva | Valor | Qué hay detrás |
|---|---|---|
| `default-src` | `'self'` | Base. |
| `script-src` | `'self' 'unsafe-inline'` (+ `'unsafe-eval'` sólo en `next dev`; + `https://connect.facebook.net` sólo con `META_PIXEL_ID`) | Next mete scripts en línea (arranque de la app) y `app/layout.tsx` uno propio para el tema. Vercel Analytics carga `/_vercel/insights/script.js` (mismo origen). |
| `style-src` | `'self' 'unsafe-inline'` | KaTeX y Framer Motion escriben `style="…"`. |
| `img-src` | `'self' data: blob: https://lh3.googleusercontent.com` (+ `https://www.facebook.com` con píxel) | Avatares de Google, íconos generados, vistas previas. |
| `font-src` | `'self' data:` | Inter y Plus Jakarta salen de `app/fonts/` (`next/font/local`); las fuentes de KaTeX las empaqueta Next desde `katex/dist/katex.min.css`: no hay CDN. |
| `connect-src` | `'self'` + host de ingesta de Sentry (si hay `NEXT_PUBLIC_SENTRY_DSN`) + `www.facebook.com`/`connect.facebook.net` con píxel (+ `ws://localhost:*` sólo en desarrollo) | Sentry viaja por `/monitoring` (`tunnelRoute`, mismo origen); el host de ingesta queda por si el túnel falla. |
| `media-src` | `'self' blob:` | El reel de `/profes` es `public/profes/reel.mp4`. |
| `frame-src` | `'none'`; con `NEXT_PUBLIC_VIDEO_DEMO_URL`, `youtube-nocookie.com` y `player.vimeo.com` | El video demo de la portada (`lib/portada.ts` sólo deja pasar YouTube y Vimeo). |
| `worker-src` | `'self' blob:` | `sw.js` (PWA). |
| `manifest-src` | `'self'` | Manifest de la PWA. |
| `object-src` | `'none'` | No se usa Flash ni `<object>`. |
| `base-uri` | `'self'` | Evita que un `<base>` inyectado cambie las rutas. |
| `form-action` | `'self' https://accounts.google.com` | Ingresar con Google: el formulario va a `/api/auth` y el navegador sigue la redirección a Google. |
| `frame-ancestors` | `'none'` | Igual que `X-Frame-Options: DENY`. |
| `report-uri` | `https://<ingesta>/api/<proyecto>/security/?sentry_key=<clave pública>` | Sólo si hay DSN público: las violaciones llegan a Sentry. Se arma del `NEXT_PUBLIC_SENTRY_DSN`; la clave es la pública del DSN, no un secreto. Sin DSN, no hay `report-uri` y las violaciones sólo se ven en la consola del navegador. |

El píxel de Meta (apagado hoy: no hay `META_PIXEL_ID` en producción) se carga desde `components/publico/pixel-de-meta.tsx` sólo con consentimiento; sus dominios entran en la política únicamente si la variable existe. Resend y Mercado Pago son llamadas de servidor: no aparecen.

## Lo que se probó

- Tests: 9 en `lib/encabezados-de-seguridad.test.ts` (modo reporte y no bloqueo, los cuatro encabezados, valores sin variables, KaTeX, `unsafe-eval` sólo en desarrollo, píxel, video, DSN de Sentry bien y mal formado, y que `next.config.mjs` los aplica a todas las rutas sin pisar la regla de `sw.js`). `tsc` limpio.
- `next dev -p 3101` desde este worktree, con `curl -sI`: `/icon.svg` y `/sw.js` devuelven los cinco encabezados.
- **No se pudo probar** en `/`, `/profes` y `/sign-in` ni mirar la consola con KaTeX: el worktree no tiene `.env.staging.local` (no copié archivos de entorno) y esas páginas dan 500 sin base de datos. Falta, con el entorno de staging: abrir `/profes`, `/sign-in`, una pregunta con fórmula y la portada con video, y mirar la consola.

## Qué mirar en el reporte antes de pasar a bloqueo

1. **Que casi no haya reportes con la cuenta real** durante una o dos semanas: en Sentry (si hay DSN) o en la consola. Cada violación indica una directiva a ajustar.
2. **Scripts en línea.** Hoy la política exige `'unsafe-inline'` en `script-src`, lo que le quita casi todo el valor contra XSS. Para bloquear de verdad hay que pasar a nonces: un `proxy.ts` (middleware) que genere un nonce por pedido, lo ponga en el encabezado y lo lea `app/layout.tsx` (con `await headers()`, lo que vuelve dinámicas todas las páginas: se pierde el prerenderizado). Ese es el cambio grande que falta; sin él, el modo bloqueo no protege de scripts inyectados.
3. **Estilos en línea.** `'unsafe-inline'` en `style-src` va a seguir (KaTeX, Framer Motion); es de riesgo bajo.
4. **Google al ingresar.** Confirmar que no hay reporte de `form-action` al entrar con Google, y de `img-src` con avatares de otro dominio de Google (no sólo `lh3`).
5. **Mercado Pago.** Si el pago redirige con un formulario (no con un enlace), habrá un reporte de `form-action` y hay que sumar el dominio de checkout.
6. **Píxel de Meta** al encenderlo (`META_PIXEL_ID`): mirar reportes de `connect-src`/`img-src` hacia otros dominios de Facebook que el píxel use.
7. **Video demo:** si algún día `NEXT_PUBLIC_VIDEO_DEMO_URL` apunta a otro proveedor, `lib/portada.ts` ya lo rechaza; no es un riesgo nuevo.
8. **Producción distinta de staging.** Los reportes de `report-uri` deben leerse por entorno: el DSN de Sentry puede ser otro.
9. **Vercel Analytics** (sólo en producción): confirmar que `/_vercel/insights/*` no genera reportes.

Cuando 1 a 9 estén limpios y los nonces resueltos, el paso a bloqueo es la variable `MAESTRIA_CSP_BLOQUEO=1` (CR5): con ese valor exacto `encabezadosDeSeguridad` emite `Content-Security-Policy` en lugar de `Content-Security-Policy-Report-Only`, con la misma política y el mismo `report-uri`. La prende Mauro; los pasos, el repaso de los puntos 1 a 9 contra el código y lo que el bloqueo no hace están en [csp-bs5-2026-12-21.md](csp-bs5-2026-12-21.md).
