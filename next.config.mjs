import { withSentryConfig } from '@sentry/nextjs/config'
import { encabezadosDeSeguridad } from './lib/encabezados-de-seguridad.mjs'

// L13.5-b: en un worktree `node_modules` es una junction a la carpeta principal y turbopack necesita
// esa raíz. La define scripts/dev-staging.mjs; sin la variable (Vercel, CI) no se agrega la clave.
const raizTurbopack = process.env.MAESTRIA_TURBOPACK_ROOT

/** @type {import('next').NextConfig} */
const nextConfig = {
  ...(raizTurbopack ? { turbopack: { root: raizTurbopack } } : {}),
  images: {
    // Ojo: esto apaga el pipeline de optimización de imágenes, que es lo único
    // que invoca a `sharp`. Reactivarlo enciende las CVEs de libvips que hoy
    // están en un camino de código muerto — ver docs/deuda-tecnica.md.
    unoptimized: true,
  },
  // AU4 (Next 16.5): que `next dev` no escriba un bloque propio en AGENTS.md.
  agentRules: false,
  // …ni instrucciones de actualización en AGENTS.md.
  experimental: { agentUpgrade: false },
  // BE2: «Mi progreso» es una sola pantalla; la del invitado vivía en otra ruta y quien la tenga guardada llega a la de siempre.
  async redirects() {
    return [{ source: '/aulas/progreso', destination: '/history', permanent: true }]
  },
  // X4: el service worker no se cachea en el navegador: una versión nueva se toma al toque.
  async headers() {
    return [
      // BL6: la CSP (sólo reporte), Referrer-Policy, Permissions-Policy, X-Frame-Options y nosniff en todas las rutas.
      { source: '/:path*', headers: encabezadosDeSeguridad() },
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
        ],
      },
    ]
  },
}

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  // Sin token no hay subida de source maps, pero el build sigue funcionando:
  // así un clon del repo sin credenciales de Sentry compila igual.
  authToken: process.env.SENTRY_AUTH_TOKEN,

  silent: !process.env.CI,

  sourcemaps: {
    // Los source maps se suben a Sentry y se borran del bundle: los stack
    // traces quedan legibles en el panel sin quedar expuestos en producción.
    deleteSourcemapsAfterUpload: true,
  },

  // Ruta propia para los eventos del navegador, de modo que un bloqueador de
  // anuncios no se coma los reportes del cliente. Está en PUBLIC_PATHS de
  // proxy.ts: si el middleware la interceptara, se perderían justamente los
  // errores de quien todavía no inició sesión.
  tunnelRoute: '/monitoring',
})
