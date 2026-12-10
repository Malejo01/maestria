/**
 * BJ5: el aviso global de «Tu sesión venció». Quien detecta el 401
 * `sesion_vencida` (pedirJson) dispara este evento en `window`; el componente
 * `AvisoSesionVencida`, montado una vez en el marco de la app, lo escucha.
 */
export const EVENTO_SESION_VENCIDA = 'maestria:sesion-vencida'
export const CODIGO_SESION_VENCIDA = 'sesion_vencida'

export function avisarSesionVencida(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(EVENTO_SESION_VENCIDA))
}

/** Adónde vuelve a entrar quien perdió la sesión: la cuenta, al ingreso; el invitado, a donde entra con su nombre. */
export function destinoParaVolverAEntrar(esInvitado: boolean, rutaActual: string): string {
  if (esInvitado) return '/aula'
  return `/sign-in?callbackUrl=${encodeURIComponent(rutaActual)}`
}

/**
 * BK6 · El texto de error que un formulario pinta, o null si es el de «sesión vencida»: ése ya lo muestra la franja
 * global (`AvisoSesionVencida`) y un segundo alerta sería ruido. `porDefecto` reemplaza un error vacío.
 */
export function errorParaMostrar(resultado: { error: string; codigo?: string }, porDefecto?: string): string | null {
  if (resultado.codigo === CODIGO_SESION_VENCIDA) return null
  return resultado.error || porDefecto || null
}

/** BK6 · ¿Es ésta la respuesta de «sesión vencida»? (401 con `error: 'sesion_vencida'`). Mira una copia: el body queda intacto. */
export async function esRespuestaDeSesionVencida(res: Response): Promise<boolean> {
  if (res.status !== 401) return false
  try {
    const cuerpo = (await res.clone().json()) as { error?: unknown }
    return cuerpo?.error === CODIGO_SESION_VENCIDA
  } catch {
    return false
  }
}

/** Marca del `fetch` envuelto: con HMR o una segunda instalación no se apilan envoltorios. */
const MARCA = '__sesionVencida'
/** El `fetch` que había antes de envolverlo: así se reconoce que el envuelto y el original son el mismo pedido. */
const ORIGINAL = '__fetchOriginal'

/**
 * LS44 · ¿Es el mismo `fetch`, contando el envoltorio de la sesión vencida como el original? Ese envoltorio se instala
 * en un efecto (el primer commit): lo que se pidió un instante antes con el `fetch` de siempre y lo que se pide un
 * instante después con el envuelto es el mismo pedido, y no hay que viajar dos veces.
 */
export function esElMismoFetch(a: typeof fetch, b: typeof fetch): boolean {
  if (a === b) return true
  const original = (f: typeof fetch) => (f as unknown as Record<string, unknown>)[ORIGINAL]
  return original(a) === b || original(b) === a
}

/** La ruta propia (`/api/...`) de una URL del mismo origen, sin el origen; null si es de otro origen. */
function rutaPropia(entrada: RequestInfo | URL): string | null {
  const bruta = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url
  try {
    const u = new URL(bruta, window.location.href)
    return u.origin === window.location.origin ? u.pathname : null
  } catch {
    return null
  }
}

/** `/api/auth` y lo que cuelga de él es de NextAuth: ahí un 401 no es «sesión vencida». */
function esDeAuth(ruta: string): boolean {
  return ruta === '/api/auth' || ruta.startsWith('/api/auth/')
}

/**
 * BK6 · Cubre TODOS los `fetch` del cliente que no pasan por `pedirJson` (≈ 90) y los que se escriban mañana: envuelve
 * `window.fetch` una sola vez y, ante un 401 `sesion_vencida` de una ruta propia (`/api/...`, menos `/api/auth`), dispara
 * el aviso global. No cambia lo que devuelve ni lo que hace quien llamó: mira una copia de la respuesta.
 */
export function instalarAvisoDeSesionVencida(): void {
  if (typeof window === 'undefined' || typeof window.fetch !== 'function') return
  if ((window.fetch as unknown as Record<string, unknown>)[MARCA]) return
  const previo = window.fetch
  const original = previo.bind(window)
  const envuelto = async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const res = await original(entrada, init)
    try {
      const ruta = res.status === 401 ? rutaPropia(entrada) : null
      if (ruta && ruta.startsWith('/api/') && !esDeAuth(ruta) && (await esRespuestaDeSesionVencida(res))) avisarSesionVencida()
    } catch {
      // El aviso es un extra: nunca rompe el pedido.
    }
    return res
  }
  ;(envuelto as unknown as Record<string, unknown>)[MARCA] = true
  ;(envuelto as unknown as Record<string, unknown>)[ORIGINAL] = previo
  window.fetch = envuelto
}

/** Sólo para los tests: ya no hace falta (la marca vive en el propio fetch), queda por compatibilidad. */
export function olvidarLaInstalacion(): void {}
