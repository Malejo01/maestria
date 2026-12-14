# LS297 · Encabezados, cookies, CORS y CSRF

Revisión por lectura de código y tests, sin tocar producción. Base: `origin/loop4/integracion`.

## Cookies

| Cookie | Quién la pone | HttpOnly | Secure | SameSite | Vida | ¿Sensible sin firmar? |
|---|---|---|---|---|---|---|
| `maestria_guest` (invitado) | servidor, `app/api/classrooms/join` | sí | en producción (`NODE_ENV`) | Lax | 180 días | No: lleva `guest_<128 bits>.<HMAC>`; borrarla la quita (`guest/claim`) |
| `maestria_origen` (canal de la primera visita) | servidor, `proxy.ts` | sí | si el pedido es https | Lax | 30 días | No: valor validado por `cookieAGuardar`; sólo marketing |
| `maestria_inicio` (perfil de inicio) | navegador (JS), `lib/perfil-de-inicio.ts` | no (la lee JS) | si https | Lax | 1 año | No: sólo decide qué barra de navegación se dibuja (`normalizarPerfil`); el rol y los permisos salen de la sesión, nunca de esta cookie |
| `maestria_cookies` (consentimiento del píxel) | navegador (JS) | no (la lee JS) | **antes: nunca; ahora: si https** | Lax | 180 días | No: `si` o `no` |
| Auth.js (`authjs.session-token`, `csrf-token`, `callback-url`) | Auth.js | sí (sesión y csrf) | por defecto, si la URL es https | Lax | por defecto de Auth.js | La sesión es un JWT firmado con `AUTH_SECRET` |

No hay otra cookie propia (se buscó `cookies.set`, `cookieStore.set` y `document.cookie` en todo el código). Ninguna guarda nada sensible sin firmar: la única identidad es la del invitado (firmada) y la sesión de Auth.js.

## Encabezados (next.config.mjs → `lib/encabezados-de-seguridad.mjs`, en todas las rutas)

| Encabezado | Estado |
|---|---|
| `Content-Security-Policy-Report-Only` | en modo reporte (BL6). **No se pasó a bloqueo: decisión de Mauro** |
| `X-Frame-Options: DENY` | sí. Cubre el clickjacking aunque la CSP esté sólo en reporte (`frame-ancestors 'none'` de una CSP en reporte no se aplica) |
| `X-Content-Type-Options: nosniff` | sí |
| `Referrer-Policy: strict-origin-when-cross-origin` | sí |
| `Permissions-Policy` | sí (cámara, micrófono, geolocalización, pagos, usb, cohortes apagados) |
| `Strict-Transport-Security` | **faltaba en el código** (Vercel lo agrega por su cuenta en los dominios que sirve). Se agregó `max-age=63072000` (dos años, el mismo plazo), sin `includeSubDomains` ni `preload` |

## CORS

Ninguna ruta de `app/api` ni el proxy emiten `Access-Control-Allow-*` ni leen el encabezado `Origin` (búsqueda de `Access-Control`, `cors` y `headers.get('origin')`). Sin CORS, el navegador no deja que otro sitio lea las respuestas. No hay reflejo de origen ni `*` con credenciales.

## CSRF

- Las cookies de sesión y de invitado son `SameSite=Lax` explícito: el navegador NO las manda en un POST, PATCH, PUT o DELETE que arranca en otro sitio (ni en un formulario ni en un fetch). Tampoco rige la excepción de Chrome «Lax+POST» (sólo aplica a cookies sin atributo SameSite).
- Los GET no escriben: se revisaron los 100+ `route.ts` buscando `INSERT`, `UPDATE … SET`, `DELETE FROM` y llamadas de guardado dentro de un `GET`; ninguno. (Los de `cron/*` sí hacen trabajo, pero exigen `CRON_SECRET` o `Authorization: Bearer`.) Un enlace o una imagen de otro sitio, que sí llevan la cookie Lax en una navegación, no cambian nada.
- Los handlers que leen `req.formData()` (`programs/extract`, `curriculum/parse-program`, `banco/examen-viejo/leer`, `admin/programas`) aceptan multipart, que es un tipo «simple»: no tiene preflight. Quedan protegidos por la cookie Lax y por exigir sesión y rol.
- Los demás leen `req.json()`, que **no verifica `Content-Type`**: un `text/plain` con un JSON adentro también parsea y tampoco tiene preflight. Es decir, el preflight NO es la defensa; la defensa es `SameSite=Lax`.

## Decisiones para Mauro

1. **Chequeo de `Origin` en el proxy (defensa en profundidad).** Rechazar con 403 las escrituras a `/api` cuyo `Origin` sea de otro host (sin `Origin` pasa: servidor a servidor). Cubriría un navegador viejo sin SameSite o un ataque desde un subdominio del mismo sitio. No se hizo: cambia el comportamiento de todas las escrituras y hay que decidir las excepciones (webhook de Mercado Pago, cron). Es un cambio chico en `decidirProxy` si se aprueba.
2. **HSTS con `includeSubDomains` y `preload`.** Sólo conviene si TODOS los subdominios del dominio se sirven por https; no se activó.
3. **CSP en bloqueo** (ya era suya): mirar los reportes de Sentry primero.
4. **`maestria_inicio` y `maestria_cookies` no pueden ser HttpOnly** porque las lee el navegador; no es un hallazgo, sólo para que conste.
