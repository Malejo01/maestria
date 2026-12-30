import { NextResponse } from 'next/server'
import { isAdminEmail } from '@/lib/ai-rate-limit'
import { reescrituraDeProfes } from '@/lib/profes'
import { rutaNormalizada } from '@/lib/ruta-normalizada'
import { esLinkDeInvitacionDeInstituto } from '@/lib/ruta-de-invitacion'
import { esRutaDeApi, esRutaProtegida, esRutaPublica } from '@/lib/rutas-publicas'
import { ERRORES_API } from '@/lib/textos'
import { esInformeDeFamilia, esLinkDeCurso, esVistaPreviaDeGrupo, responderSiSePaso } from '@/lib/tope-de-escrituras'

/**
 * Lo único que la decisión necesita del pedido (lo que `auth()` le da al
 * middleware): vive acá y no en proxy.ts para poder probarla sin Auth.js.
 */
export interface PedidoDelProxy {
  /** BU2: `search` y `searchParams` solo hacen falta para la reescritura de /profes por ángulo. */
  nextUrl: { pathname: string; origin: string; search?: string; searchParams?: URLSearchParams }
  auth: { user?: { id?: string | null; role?: string | null; email?: string | null } | null } | null
  /** BL3: para el tope de escrituras. Sin método, no hay tope (las lecturas no cuentan). */
  method?: string
  headers?: { get(nombre: string): string | null }
}

export { rutaNormalizada }

export function decidirProxy(req: PedidoDelProxy): NextResponse {
  const { nextUrl, auth: session } = req
  const isAuthenticated = !!session

  if (!isAuthenticated && !esRutaPublica(nextUrl.pathname)) {
    // BJ5: una API sin sesión no puede redirigir (el fetch seguiría el 307 y leería el HTML del ingreso
    // como si fuera JSON): responde 401 con un código estable que el cliente reconoce.
    if (esRutaDeApi(nextUrl.pathname)) {
      return NextResponse.json({ error: 'sesion_vencida' }, { status: 401 })
    }
    // L62-7: lo que no es público ni protegido no existe. Se reescribe a la 404 (nunca `next()`: no se sirve nada).
    if (!esRutaProtegida(rutaNormalizada(nextUrl.pathname))) {
      return NextResponse.rewrite(new URL('/_no-existe', nextUrl.origin))
    }
    const signInUrl = new URL('/sign-in', nextUrl.origin)
    signInUrl.searchParams.set('callbackUrl', nextUrl.pathname)
    return NextResponse.redirect(signInUrl)
  }

  // /admin no se protege por rol sino por la allowlist ADMIN_EMAILS: no existe
  // un rol ADMIN en el producto. Esto es defensa en profundidad — la página y
  // la ruta ya chequean con getAdminViewer() — y evita además que un no-admin
  // llegue siquiera a ejecutar el handler.
  if (isAuthenticated) {
    const pathname = rutaNormalizada(nextUrl.pathname)
    const isAdminPath =
      pathname === '/admin' ||
      pathname.startsWith('/admin/') ||
      pathname === '/api/admin' ||
      pathname.startsWith('/api/admin/')

    // P1: 404 y no redirect ni 403. Si no es para vos, /admin no existe: ni
    // siquiera se confirma que hay algo ahí. Las páginas se reescriben a una
    // ruta que no existe (el not-found de la app, con estado 404).
    if (isAdminPath && !isAdminEmail(session?.user?.email)) {
      if (pathname.startsWith('/api/')) {
        return NextResponse.json({ error: 'No encontrado' }, { status: 404 })
      }
      return NextResponse.rewrite(new URL('/_no-existe', nextUrl.origin))
    }
  }

  // Authorize roles: block ALUMNO from teacher API and page endpoints
  if (isAuthenticated && session?.user?.role === 'ALUMNO') {
    const pathname = rutaNormalizada(nextUrl.pathname)
    if (pathname === '/api/teacher' || pathname.startsWith('/api/teacher/')) {
      return NextResponse.json(
        { error: ERRORES_API.soloDocentesConSesionDeAlumno },
        { status: 403 }
      )
    }
    if (pathname === '/teacher' || pathname.startsWith('/teacher/')) {
      // CX2 · Única excepción: el GET de la página de una invitación de instituto. No muestra nada de docente ni gasta el token
      // (aceptar es POST a /api/teacher/*, que sigue en 403): sirve para decirle a la alumna por qué no puede sumarse y cómo seguir.
      if (req.method === 'GET' && esLinkDeInvitacionDeInstituto(pathname)) return NextResponse.next()
      return NextResponse.redirect(new URL('/', nextUrl.origin))
    }
  }

  // BL3: el tope de escrituras de toda `/api`, por cuenta o, sin cuenta, por IP. Va al final: lo que ya se rebotó
  // (401, 403, 404) no gasta cupo.
  // LS285b: la ruta normalizada, como en los chequeos de arriba: `/api//classrooms/join` es «unirse», no «escrituras».
  const rutaDelTope = rutaNormalizada(nextUrl.pathname)
  if (req.method && (esRutaDeApi(rutaDelTope) || esVistaPreviaDeGrupo(req.method, rutaDelTope) || esInformeDeFamilia(req.method, rutaDelTope) || esLinkDeCurso(req.method, rutaDelTope))) {
    const tope = responderSiSePaso({
      metodo: req.method,
      pathname: rutaDelTope,
      quien: session?.user ?? null,
      forwardedFor: req.headers?.get('x-forwarded-for'),
      realIp: req.headers?.get('x-real-ip'),
    })
    if (tope) return tope
  }

  // BU2: /profes?utm_content=a1-… (o ?a=1) se sirve con la variante estática de ese ángulo; la URL y la query no cambian.
  const variante = reescrituraDeProfes(rutaNormalizada(nextUrl.pathname), nextUrl.searchParams)
  if (variante) return NextResponse.rewrite(new URL(`${variante}${nextUrl.search ?? ''}`, nextUrl.origin))

  return NextResponse.next()
}
