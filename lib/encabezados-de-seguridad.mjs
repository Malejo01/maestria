/**
 * BL6 · Los encabezados de seguridad de todas las páginas. Es `.mjs` (y no `.ts`) porque lo importa
 * `next.config.mjs`, que no pasa por TypeScript; los tests lo importan igual.
 *
 * La política de contenido (CSP) va en modo SOLO REPORTE (`Content-Security-Policy-Report-Only`): el navegador avisa
 * lo que bloquearía pero no bloquea nada. Pasarla a bloqueo es decisión de Mauro, después de mirar los reportes
 * (docs/seguridad/encabezados-2026-12-10.md).
 *
 * CR5 · El bloqueo queda listo detrás de `MAESTRIA_CSP_BLOQUEO`: sólo con el valor exacto '1' la misma política sale como
 * `Content-Security-Policy` (bloquea y sigue reportando por `report-uri`). Con cualquier otro valor (sin definir, '0',
 * 'true', vacío, con espacios) sigue como solo reporte. Nunca salen los dos. La prende Mauro (docs/seguridad/csp-bs5-2026-12-21.md).
 *
 * Nada de esto lee secretos: el DSN público de Sentry (`NEXT_PUBLIC_SENTRY_DSN`) sólo aporta el host de ingesta
 * y la ruta del reporte; el id del píxel de Meta, sólo si existe, habilita sus dominios.
 */

/** Del DSN público saca el origen de ingesta y la URL a la que el navegador manda las violaciones de la CSP. */
export function destinoDeSentry(dsn) {
  if (typeof dsn !== 'string' || !dsn.trim()) return null
  try {
    const u = new URL(dsn.trim())
    const proyecto = u.pathname.replace(/^\/+/, '').split('/').pop()
    if (!u.username || !proyecto || !/^\d+$/.test(proyecto)) return null
    return { origen: u.origin, reportUri: `${u.protocol}//${u.host}/api/${proyecto}/security/?sentry_key=${u.username}` }
  } catch {
    return null
  }
}

/** ¿Qué embebe `NEXT_PUBLIC_VIDEO_DEMO_URL`? (lib/portada.ts sólo deja pasar YouTube y Vimeo.) */
const ORIGENES_DE_VIDEO = ['https://www.youtube-nocookie.com', 'https://player.vimeo.com']

/**
 * @param {Record<string, string | undefined>} [env]
 * @returns {string} el valor de la política, directivas separadas por «; »
 */
export function politicaDeContenido(env = /** @type {Record<string, string | undefined>} */ (process.env)) {
  const sentry = destinoDeSentry(env.NEXT_PUBLIC_SENTRY_DSN)
  const pixel = Boolean(env.META_PIXEL_ID?.trim())
  const video = Boolean(env.NEXT_PUBLIC_VIDEO_DEMO_URL?.trim())
  const desarrollo = env.NODE_ENV !== 'production'

  const directivas = {
    'default-src': ["'self'"],
    // Next mete scripts en línea (arranque de la app, el del tema claro/oscuro): sin nonce hace falta 'unsafe-inline'.
    // 'unsafe-eval' sólo en `next dev` (React lo usa para las pilas de errores).
    'script-src': ["'self'", "'unsafe-inline'", ...(desarrollo ? ["'unsafe-eval'"] : []), ...(pixel ? ['https://connect.facebook.net'] : [])],
    // KaTeX y Framer Motion escriben `style="…"`: 'unsafe-inline' en estilos. El CSS de KaTeX sale del propio sitio.
    'style-src': ["'self'", "'unsafe-inline'"],
    // Avatares de Google (lh3.googleusercontent.com); data: y blob: por los íconos generados y las vistas previas.
    'img-src': ["'self'", 'data:', 'blob:', 'https://lh3.googleusercontent.com', ...(pixel ? ['https://www.facebook.com'] : [])],
    // Las fuentes (Inter, Plus Jakarta, las de KaTeX) salen del propio sitio.
    'font-src': ["'self'", 'data:'],
    // Sentry viaja por /monitoring (tunnelRoute, mismo origen); el host de ingesta queda por si el túnel falla.
    'connect-src': [
      "'self'",
      ...(sentry ? [sentry.origen] : []),
      ...(pixel ? ['https://www.facebook.com', 'https://connect.facebook.net'] : []),
      ...(desarrollo ? ['ws://localhost:*', 'ws://127.0.0.1:*'] : []),
    ],
    'media-src': ["'self'", 'blob:'],
    'frame-src': video ? ORIGENES_DE_VIDEO : ["'none'"],
    'worker-src': ["'self'", 'blob:'],
    'manifest-src': ["'self'"],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    // Ingresar con Google: el formulario va a /api/auth y el navegador sigue la redirección a accounts.google.com.
    'form-action': ["'self'", 'https://accounts.google.com'],
    'frame-ancestors': ["'none'"],
    ...(sentry ? { 'report-uri': [sentry.reportUri] } : {}),
  }
  return Object.entries(directivas)
    .map(([nombre, valores]) => `${nombre} ${valores.join(' ')}`)
    .join('; ')
}

/** Cámara, micrófono, ubicación y pagos apagados: nada de la app los usa (los `<input type="file">` no piden permiso de cámara). */
export const POLITICA_DE_PERMISOS = 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()'

/** Los encabezados para `headers()` de next.config.mjs, en la forma `{ key, value }`. */
/** @param {Record<string, string | undefined>} [env] */
export function encabezadosDeSeguridad(env = /** @type {Record<string, string | undefined>} */ (process.env)) {
  const bloqueo = env.MAESTRIA_CSP_BLOQUEO === '1'
  return [
    { key: bloqueo ? 'Content-Security-Policy' : 'Content-Security-Policy-Report-Only', value: politicaDeContenido(env) },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: POLITICA_DE_PERMISOS },
    // Nada de la app se embebe a sí misma: DENY.
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    // LS297: HSTS explícito (dos años, el mismo plazo que pone Vercel). Sin includeSubDomains ni preload: eso es decisión de Mauro.
    { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
  ]
}
