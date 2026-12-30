import { describe, expect, it, vi } from 'vitest'
import { destinoDeSentry, encabezadosDeSeguridad, politicaDeContenido } from './encabezados-de-seguridad.mjs'

// LS42: next.config.mjs importa `@sentry/nextjs/config` (casi 17 s en cargar con la máquina ocupada). Acá no se prueba Sentry:
// `withSentryConfig` devuelve la configuración tal cual, y lo que se mira son los encabezados que declara.
vi.mock('@sentry/nextjs/config', () => ({ withSentryConfig: (config: unknown) => config }))

const DSN = 'https://abc123@o42.ingest.us.sentry.io/777'
const valor = (env: Record<string, string | undefined>, key: string) => encabezadosDeSeguridad(env).find((h: { key: string }) => h.key === key)?.value as string
const directiva = (env: Record<string, string | undefined>, nombre: string) =>
  politicaDeContenido(env).split('; ').find((d: string) => d.startsWith(`${nombre} `))

describe('encabezados de seguridad (BL6)', () => {
  it('la CSP va en modo SOLO REPORTE, nunca en bloqueo', () => {
    const claves = encabezadosDeSeguridad({}).map((h: { key: string }) => h.key)
    expect(claves).toContain('Content-Security-Policy-Report-Only')
    expect(claves).not.toContain('Content-Security-Policy')
  })

  it('CR5: con MAESTRIA_CSP_BLOQUEO exactamente "1" la clave es Content-Security-Policy, con el mismo valor y el report-uri, y sin Report-Only', () => {
    const base = { NODE_ENV: 'production', NEXT_PUBLIC_SENTRY_DSN: DSN }
    const claves = encabezadosDeSeguridad({ ...base, MAESTRIA_CSP_BLOQUEO: '1' }).map((h: { key: string }) => h.key)
    expect(claves).toContain('Content-Security-Policy')
    expect(claves).not.toContain('Content-Security-Policy-Report-Only')
    const bloqueo = valor({ ...base, MAESTRIA_CSP_BLOQUEO: '1' }, 'Content-Security-Policy')
    expect(bloqueo).toBe(valor(base, 'Content-Security-Policy-Report-Only'))
    expect(bloqueo).toContain('report-uri https://o42.ingest.us.sentry.io/api/777/security/?sentry_key=abc123')
  })

  // Mutación anotada: con Boolean(env.MAESTRIA_CSP_BLOQUEO) el caso '0' (cadena no vacía) quedaría en bloqueo y este test se pone en rojo.
  it.each([undefined, '0', 'true', ' 1 ', '', '2'])('CR5: con MAESTRIA_CSP_BLOQUEO=%j sigue solo reporte, nunca los dos encabezados', (v) => {
    const claves = encabezadosDeSeguridad({ MAESTRIA_CSP_BLOQUEO: v }).map((h: { key: string }) => h.key)
    expect(claves).toContain('Content-Security-Policy-Report-Only')
    expect(claves).not.toContain('Content-Security-Policy')
  })

  it('los otros cuatro encabezados', () => {
    expect(valor({}, 'Referrer-Policy')).toBe('strict-origin-when-cross-origin')
    expect(valor({}, 'X-Frame-Options')).toBe('DENY')
    expect(valor({}, 'X-Content-Type-Options')).toBe('nosniff')
    // LS297: HSTS explícito, con el mismo plazo que pone Vercel (2 años); sin includeSubDomains ni preload (eso lo decide Mauro).
    expect(valor({}, 'Strict-Transport-Security')).toBe('max-age=63072000')
    const permisos = valor({}, 'Permissions-Policy')
    for (const p of ['camera=()', 'microphone=()', 'geolocation=()']) expect(permisos).toContain(p)
  })

  it('sin variables: sólo el propio sitio, Google para los avatares y para ingresar; nada de Meta ni de video', () => {
    const csp = politicaDeContenido({ NODE_ENV: 'production' })
    expect(csp).toContain("default-src 'self'")
    expect(directiva({ NODE_ENV: 'production' }, 'img-src')).toContain('https://lh3.googleusercontent.com')
    expect(directiva({ NODE_ENV: 'production' }, 'form-action')).toContain('https://accounts.google.com')
    expect(csp).not.toContain('facebook')
    expect(directiva({ NODE_ENV: 'production' }, 'frame-src')).toBe("frame-src 'none'")
    expect(csp).toContain("object-src 'none'")
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).not.toContain('report-uri')
  })

  it('KaTeX: estilos en línea y fuentes del propio sitio', () => {
    const env = { NODE_ENV: 'production' }
    expect(directiva(env, 'style-src')).toContain("'unsafe-inline'")
    expect(directiva(env, 'font-src')).toContain("'self'")
  })

  it('en producción no hay unsafe-eval; en desarrollo sí (Next lo usa)', () => {
    expect(directiva({ NODE_ENV: 'production' }, 'script-src')).not.toContain('unsafe-eval')
    expect(directiva({ NODE_ENV: 'development' }, 'script-src')).toContain("'unsafe-eval'")
  })

  it('el píxel de Meta sólo se permite si hay META_PIXEL_ID', () => {
    const con = politicaDeContenido({ NODE_ENV: 'production', META_PIXEL_ID: '123456789' })
    expect(con).toContain('https://connect.facebook.net')
    expect(con).toContain('https://www.facebook.com')
    expect(politicaDeContenido({ NODE_ENV: 'production', META_PIXEL_ID: '  ' })).not.toContain('facebook')
  })

  it('el video de la portada abre YouTube (sin cookies) y Vimeo sólo si hay URL', () => {
    const f = directiva({ NODE_ENV: 'production', NEXT_PUBLIC_VIDEO_DEMO_URL: 'https://youtu.be/abcdefghijk' }, 'frame-src')
    expect(f).toContain('https://www.youtube-nocookie.com')
    expect(f).toContain('https://player.vimeo.com')
  })

  it('Sentry: del DSN público salen el host de ingesta y el report-uri; un DSN roto no agrega nada', () => {
    expect(destinoDeSentry(DSN)).toEqual({ origen: 'https://o42.ingest.us.sentry.io', reportUri: 'https://o42.ingest.us.sentry.io/api/777/security/?sentry_key=abc123' })
    const env = { NODE_ENV: 'production', NEXT_PUBLIC_SENTRY_DSN: DSN }
    expect(directiva(env, 'connect-src')).toContain('https://o42.ingest.us.sentry.io')
    expect(directiva(env, 'report-uri')).toBe('report-uri https://o42.ingest.us.sentry.io/api/777/security/?sentry_key=abc123')
    for (const roto of [undefined, '', 'no es una url', 'https://sin-clave.sentry.io/12']) expect(destinoDeSentry(roto)).toBeNull()
  })

  it('next.config.mjs aplica los encabezados a todas las rutas', async () => {
    const config = (await import('../next.config.mjs')).default as { headers: () => Promise<{ source: string; headers: { key: string }[] }[]> }
    const reglas = await config.headers()
    const todas = reglas.find((r) => r.source === '/:path*')
    expect(todas?.headers.map((h) => h.key)).toContain('Content-Security-Policy-Report-Only')
    expect(reglas.some((r) => r.source === '/sw.js')).toBe(true)
  })
})
