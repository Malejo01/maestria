import { esUtmDeMeta, origenDeLaUrl } from '@/lib/origen'

/**
 * BU1 (decisión C16) · Quién puede ver el píxel de Meta en el navegador.
 *
 * Solo quien viene del embudo de docentes, nunca un alumno (que puede ser menor):
 *  - `/profes`: sin sesión o con sesión DOCENTE.
 *  - `/sign-in`: sin sesión y con `?origen=profes` o el origen de un anuncio en la URL (`origen=meta`, `AD-…`, `utm_source` de Meta).
 *    Nunca si el ingreso es de alumno (`rol=alumno` o un `callbackUrl` fuera de `/teacher`).
 *  - `/precios`: sin sesión o con sesión DOCENTE, y solo con `?para=profes`.
 *  - `/alumnos` (L61-2): nunca. Es la página del anuncio para quien se prepara solo, que puede ser menor.
 *  - `/institutos` (L61-3): nunca. Es para directivos y no mide anuncios.
 *  - `/cursos` (L61-4): nunca por ahora. Su publicidad arranca el 15/2 y si carga o no lo decide Mauro.
 * Nunca con sesión de ALUMNO ni de invitado.
 *
 * En `/sign-in` y `/precios` la decisión depende SOLO de la URL, nunca de la cookie de origen: un alumno en un dispositivo
 * compartido que alguna vez vio el anuncio no tiene que cargar el píxel. Por eso `/profes` pone `origen=profes` en el link
 * a `/sign-in` y `para=profes` en el de `/precios`.
 *
 * Todo esto es puro. Lo usan `lib/pixel-visitante.ts` (servidor), `proxy.ts` (la marca) y `PixelDeMeta` (navegador).
 */

export type PaginaConPixel = 'profes' | 'sign-in' | 'precios' | 'alumnos' | 'institutos' | 'cursos'
export type SesionParaPixel = 'ninguna' | 'alumno' | 'invitado' | 'docente'

/** La sesión tal como la ve `getViewer()`. Cualquier cosa que no sea claramente un docente o la ausencia de sesión es «alumno»: el lado seguro. */
export function sesionParaPixel(viewer: { isGuest?: boolean; role?: string | null } | null | undefined): SesionParaPixel {
  if (!viewer) return 'ninguna'
  if (viewer.isGuest) return 'invitado'
  return viewer.role === 'DOCENTE' ? 'docente' : 'alumno'
}

type Params = URLSearchParams | Record<string, string | string[] | undefined> | null | undefined

function primero(params: Params, nombre: string): string | null {
  if (!params) return null
  if (params instanceof URLSearchParams) return params.get(nombre)
  const v = params[nombre]
  return (Array.isArray(v) ? v[0] : v) ?? null
}

const comoUrl = (params: Params): URLSearchParams => {
  const u = new URLSearchParams()
  for (const n of ['origen', 'ref', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content']) {
    const v = primero(params, n)
    if (v) u.set(n, v)
  }
  return u
}

/** La URL trae el origen de un anuncio de Meta: `origen=meta`, una campaña `AD-…` o un `utm_source` de Meta. */
export function esOrigenDeAnuncio(params?: Params): boolean {
  const o = origenDeLaUrl(comoUrl(params))
  return o !== null && (o.origen === 'meta' || Boolean(o.campana) || esUtmDeMeta(o.utmSource))
}

/** L60-1 (C16): pide ser alumno, o vuelve a algo que no es del docente (aula, portal, autodidacta…). La URL del anuncio no alcanza. */
function esIngresoDeAlumno(params?: Params): boolean {
  const vuelta = primero(params, 'callbackUrl')
  return primero(params, 'rol')?.trim().toLowerCase() === 'alumno' || (vuelta !== null && !/^\/teacher([/?#]|$)/.test(vuelta))
}

export interface EntradaDelPixel {
  pagina: PaginaConPixel
  sesion: SesionParaPixel
  params?: Params
}

export function pixelPermitido({ pagina, sesion, params }: EntradaDelPixel): boolean {
  if (sesion === 'alumno' || sesion === 'invitado') return false
  const deAnuncio = esOrigenDeAnuncio(params)
  switch (pagina) {
    case 'alumnos':
    case 'institutos':
    case 'cursos':
      return false
    case 'profes':
      return true
    case 'sign-in':
      // Con sesión no hay ingreso que mostrar: nunca.
      return sesion === 'ninguna' && !esIngresoDeAlumno(params) && (primero(params, 'origen')?.trim().toLowerCase() === 'profes' || deAnuncio)
    case 'precios':
      return primero(params, 'para')?.trim().toLowerCase() === 'profes'
    default:
      return false
  }
}

// ─── La marca para /profes, que es estática y no puede leer la sesión ───────

/**
 * `/profes` se arma en el build: no sabe quién la mira. El proxy sí. Cuando ve a un alumno o a un invitado deja esta cookie
 * (legible por el navegador, sin dato personal) y `PixelDeMeta` no dibuja ni el aviso ni el píxel mientras exista.
 */
export const COOKIE_SIN_PIXEL = 'maestria_sin_pixel'
export const DIAS_DE_LA_MARCA = 30

/** Qué hace el proxy con la marca: ponerla (alumno o invitado), borrarla (docente) o dejarla como está. */
export function accionDeLaMarca(sesion: SesionParaPixel, hayMarca: boolean): 'poner' | 'borrar' | null {
  if (sesion === 'alumno' || sesion === 'invitado') return hayMarca ? null : 'poner'
  if (sesion === 'docente') return hayMarca ? 'borrar' : null
  return null
}

/** Lee la marca de un texto tipo `document.cookie`. */
export function hayMarcaSinPixel(cookies: string | null | undefined): boolean {
  if (!cookies) return false
  return cookies.split(';').some((p) => p.trim() === `${COOKIE_SIN_PIXEL}=1`)
}

/** Lo que el proxy sabe del pedido para decidir la marca. `user` es el de la sesión de NextAuth (no el invitado). */
export interface PedidoParaLaMarca {
  user?: { role?: string | null } | null
  hayCookieDeInvitado: boolean
  hayMarca: boolean
  https: boolean
}

type Galleta = { httpOnly: boolean; sameSite: 'lax'; secure: boolean; path: '/'; maxAge: number }

/**
 * Pone o borra la marca en la respuesta del proxy. Al borrarla usa los MISMOS atributos con que se puso (path, sameSite,
 * secure, httpOnly), si no el navegador podría no reconocerla como la misma cookie. Devuelve lo que hizo.
 */
export function aplicarMarcaSinPixel(res: { cookies: { set(nombre: string, valor: string, opciones: Galleta): unknown } }, p: PedidoParaLaMarca): 'poner' | 'borrar' | null {
  const sesion = sesionParaPixel(p.user ? { isGuest: false, role: p.user.role ?? null } : p.hayCookieDeInvitado ? { isGuest: true } : null)
  const accion = accionDeLaMarca(sesion, p.hayMarca)
  const base = { httpOnly: false, sameSite: 'lax', secure: p.https, path: '/' } as const
  if (accion === 'poner') res.cookies.set(COOKIE_SIN_PIXEL, '1', { ...base, maxAge: DIAS_DE_LA_MARCA * 86_400 })
  else if (accion === 'borrar') res.cookies.set(COOKIE_SIN_PIXEL, '', { ...base, maxAge: 0 })
  return accion
}
