import { auth } from '@/auth'
import { NextResponse } from 'next/server'
import { decidirProxy } from '@/lib/decidir-proxy'
import { GUEST_COOKIE_NAME } from '@/lib/guest-session'
import { accionDeLaMarca, COOKIE_SIN_PIXEL, DIAS_DE_LA_MARCA, sesionParaPixel } from '@/lib/pixel-guardia'
import { COOKIE_DE_ORIGEN, cookieAGuardar, DIAS_DE_LA_COOKIE } from '@/lib/origen'

// Routes that do NOT require a NextAuth session live in lib/rutas-publicas.ts.
//
// The aula routes are listed here because a guest student has no NextAuth
// session at all — they carry a signed guest cookie instead. Each of those
// handlers resolves the viewer itself (getViewer) and answers 401 when there
// is neither identity, so "public" here means "the middleware must not bounce
// them to /sign-in", not "unauthenticated access allowed".
//
// Los cuatro endpoints de IA de esta lista pasan además por guardAiCall
// (lib/ai-guard.ts), que exige identidad antes de tocar Gemini. Hasta la
// migración 016 tres de ellos no verificaban absolutamente nada: cualquiera
// con curl podía quemar la cuota. Si agregás un endpoint de IA acá, cableá el
// guard en el handler o volvés a abrir ese agujero.

/**
 * V1: la primera visita con `?origen=` o `?ref=` deja la cookie (30 días) en
 * la respuesta que sea. Nunca pisa una anterior.
 */
function conOrigen(req: Parameters<Parameters<typeof auth>[0]>[0], res: NextResponse): NextResponse {
  const valor = cookieAGuardar(req.cookies.get(COOKIE_DE_ORIGEN)?.value, req.nextUrl.searchParams, new Date())
  if (valor) {
    res.cookies.set(COOKIE_DE_ORIGEN, valor, { maxAge: DIAS_DE_LA_COOKIE * 86_400, httpOnly: true, sameSite: 'lax', secure: req.nextUrl.protocol === 'https:', path: '/' })
  }
  conMarcaSinPixel(req, res)
  return res
}

/**
 * BU1 (C16): /profes es estática y no ve la sesión. Cuando el proxy ve a un alumno o a un invitado deja una marca
 * legible por el navegador y `PixelDeMeta` no carga nada; con un docente la borra. Ver lib/pixel-guardia.ts.
 */
function conMarcaSinPixel(req: Parameters<Parameters<typeof auth>[0]>[0], res: NextResponse): void {
  const user = req.auth?.user
  const sesion = user
    ? sesionParaPixel({ isGuest: false, role: user.role ?? null })
    : req.cookies.has(GUEST_COOKIE_NAME)
      ? 'invitado'
      : 'ninguna'
  const accion = accionDeLaMarca(sesion, req.cookies.has(COOKIE_SIN_PIXEL))
  if (accion === 'poner') {
    res.cookies.set(COOKIE_SIN_PIXEL, '1', { maxAge: DIAS_DE_LA_MARCA * 86_400, httpOnly: false, sameSite: 'lax', secure: req.nextUrl.protocol === 'https:', path: '/' })
  } else if (accion === 'borrar') {
    res.cookies.set(COOKIE_SIN_PIXEL, '', { maxAge: 0, path: '/' })
  }
}

export default auth((req) => conOrigen(req, decidirProxy(req)))

export const config = {
  matcher: [
    // Se saltea los internos de Next y los assets estáticos.
    //
    // `api/auth` queda afuera A PROPÓSITO, y es el arreglo de las 305 fallas de
    // login del 2026-08-10. El wrapper `auth()` de arriba corre una instancia
    // completa de Auth.js por request y emite su propia cookie
    // `__Host-authjs.csrf-token`; sobre las rutas del propio NextAuth eso
    // duplica la cookie y puede pisar el token que el cliente acaba de recibir
    // por `GET /api/auth/csrf`, con lo que el POST de signin muere con
    // MissingCSRF. Diagnóstico completo en docs/investigacion-login-10-08.md.
    //
    // No se pierde protección: `/api/auth` ya está en PUBLIC_PATHS, así que el
    // middleware nunca hizo nada por esas rutas más que duplicar la cookie.
    //
    // El patrón `/(api|trpc)(.*)` que había acá abajo se borró: hacía que
    // `/api/auth/*` volviera a entrar por la ventana aunque el primero lo
    // excluyera, y además era redundante — `/api/*` ya cae dentro del primer
    // patrón, que sólo excluye `_next` y extensiones estáticas. Eso está
    // verificado con casos, no de memoria: tests/middleware-matcher.test.ts.
    '/((?!api/auth|_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
  ],
}
