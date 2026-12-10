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

let instalado = false

/**
 * BK6 · Cubre TODOS los `fetch` del cliente que no pasan por `pedirJson` (≈ 90) y los que se escriban mañana: envuelve
 * `window.fetch` una sola vez y, ante un 401 `sesion_vencida` de una ruta propia (`/api/...`, menos `/api/auth`), dispara
 * el aviso global. No cambia lo que devuelve ni lo que hace quien llamó: mira una copia de la respuesta.
 */
export function instalarAvisoDeSesionVencida(): void {
  if (instalado || typeof window === 'undefined' || typeof window.fetch !== 'function') return
  instalado = true
  const original = window.fetch.bind(window)
  window.fetch = async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const res = await original(entrada, init)
    try {
      const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.pathname : entrada.url
      const ruta = url.startsWith('http') ? new URL(url).pathname : url
      if (res.status === 401 && ruta.startsWith('/api/') && !ruta.startsWith('/api/auth') && (await esRespuestaDeSesionVencida(res))) avisarSesionVencida()
    } catch {
      // El aviso es un extra: nunca rompe el pedido.
    }
    return res
  }
}

/** Sólo para los tests: permite volver a instalar. */
export function olvidarLaInstalacion(): void {
  instalado = false
}
