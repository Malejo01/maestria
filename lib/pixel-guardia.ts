import { esUtmDeMeta, leerCookieDeOrigen, origenDeLaUrl } from '@/lib/origen'

/**
 * BU1 (decisión C16) · Quién puede ver el píxel de Meta en el navegador.
 *
 * Solo quien viene del embudo de docentes, nunca un alumno (que puede ser menor):
 *  - `/profes`: sin sesión o con sesión DOCENTE.
 *  - `/sign-in`: sin sesión y con `?origen=profes` o con el origen de un anuncio.
 *  - `/precios`: sin sesión o con sesión DOCENTE, y con `?para=profes` o con el origen de un anuncio.
 * Nunca con sesión de ALUMNO ni de invitado.
 *
 * Todo esto es puro. Lo usan `lib/pixel-visitante.ts` (servidor), `proxy.ts` (la marca) y `PixelDeMeta` (navegador).
 */

export type PaginaConPixel = 'profes' | 'sign-in' | 'precios'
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

/** El origen es el de un anuncio de Meta: `origen=meta`, una campaña `AD-…` o un `utm_source` de Meta, en la URL o en la cookie. */
export function esOrigenDeAnuncio(cookieDeOrigen: string | null | undefined, params?: Params): boolean {
  for (const o of [leerCookieDeOrigen(cookieDeOrigen), origenDeLaUrl(comoUrl(params))]) {
    if (!o) continue
    if (o.origen === 'meta' || o.campana || esUtmDeMeta(o.utmSource)) return true
  }
  return false
}

export interface EntradaDelPixel {
  pagina: PaginaConPixel
  sesion: SesionParaPixel
  params?: Params
  /** El valor crudo de la cookie `maestria_origen`. */
  cookieDeOrigen?: string | null
}

export function pixelPermitido({ pagina, sesion, params, cookieDeOrigen }: EntradaDelPixel): boolean {
  if (sesion === 'alumno' || sesion === 'invitado') return false
  const deAnuncio = esOrigenDeAnuncio(cookieDeOrigen, params)
  switch (pagina) {
    case 'profes':
      return true
    case 'sign-in':
      // Con sesión no hay ingreso que mostrar: nunca.
      return sesion === 'ninguna' && (primero(params, 'origen')?.trim().toLowerCase() === 'profes' || deAnuncio)
    case 'precios':
      return primero(params, 'para')?.trim().toLowerCase() === 'profes' || deAnuncio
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
