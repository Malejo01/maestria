import { conTope, topeDeTiempoParaRuta } from '@/lib/tope-de-red'
import { SESION_VENCIDA } from '@/lib/textos'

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

/** EQD5.3 · En esta pestaña hubo alguien adentro: un «sin nadie» de una ruta pública es una sesión que venció, no una visita. */
let huboAlguien = false
export const recordarQueHayAlguien = (hay: boolean = true): void => {
  huboAlguien = hay
}
export const habiaAlguien = (): boolean => huboAlguien

/** Adónde vuelve a entrar la cuenta que perdió la sesión. El invitado no tiene adónde: ver `AvisoSesionVencida`. */
export function destinoParaVolverAEntrar(rutaActual: string): string {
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

/**
 * EQD4.4 · Las rutas públicas de la pantalla del alumno (el proxy no las mira) dicen «sesión vencida» cuando no hay nadie,
 * como el proxy en las privadas. Para eso solo: quién puede usar cada una no cambia.
 */
export function respuestaSinSesion(): Response {
  return Response.json({ error: CODIGO_SESION_VENCIDA, codigo: CODIGO_SESION_VENCIDA }, { status: 401 })
}

/** BK6 · ¿Es ésta la respuesta de «sesión vencida»? (401 con `error: 'sesion_vencida'`). Mira una copia: el body queda intacto. */
export async function esRespuestaDeSesionVencida(res: Response): Promise<boolean> {
  if (res.status !== 401) return false
  try {
    const cuerpo = (await res.clone().json()) as { error?: unknown; codigo?: unknown }
    // LS479 · El `fetch` envuelto reescribe el `error` a texto para personas y deja el `codigo`: se reconoce por cualquiera.
    return cuerpo?.error === CODIGO_SESION_VENCIDA || cuerpo?.codigo === CODIGO_SESION_VENCIDA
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
 * LS64 · Quien guarda las lecturas en vuelo (`pedir-json`) se registra acá para que el `fetch` global le avise de cada
 * escritura propia. Es un callback y no un import para no hacer un círculo (`pedir-json` ya importa este archivo).
 * Sin registrar, el envoltorio se comporta como siempre. Hay UN solo callback: gana el último que se registra (y
 * devuelve el anterior).
 */
let alEscribir: (() => void) | null = null
export function registrarAlEscribir(callback: (() => void) | null): (() => void) | null {
  const previo = alEscribir
  alEscribir = callback
  return previo // quien reemplaza el callback puede devolverlo después (los tests lo hacen)
}

/** ¿Es una escritura (POST, PATCH, PUT o DELETE) a una ruta propia `/api/…` (sin `/api/auth`)? */
function esEscrituraPropia(entrada: RequestInfo | URL, init?: RequestInit): boolean {
  const metodo = (init?.method ?? (typeof Request !== 'undefined' && entrada instanceof Request ? entrada.method : 'GET')).toUpperCase()
  if (metodo === 'GET' || metodo === 'HEAD' || metodo === 'OPTIONS') return false
  const ruta = rutaPropia(entrada)
  return !!ruta && ruta.startsWith('/api/') && !esDeAuth(ruta)
}

/** Avisa de la escritura sin dejar que un error del aviso rompa el pedido. */
function avisarEscritura(): void {
  try {
    alEscribir?.()
  } catch {
    // Vaciar las lecturas es un extra: nunca rompe el pedido.
  }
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
    // LS64: una escritura propia vacía las lecturas en vuelo, dos veces. ANTES de salir, para que una lectura que se pida
    // mientras la escritura viaja no se una a una de antes. Y al TERMINAR (aunque falle): una lectura que salió durante la
    // escritura pudo ser atendida por el servidor antes de que ésta se aplicara, así que tampoco vale para después.
    const escribe = esEscrituraPropia(entrada, init)
    if (escribe) avisarEscritura()
    // LS442: todo pedido a la propia API tiene tope de tiempo (lib/tope-de-red.ts): sin respuesta, falla con «No pudimos conectarnos…».
    const rutaDelPedido = typeof entrada === 'string' || entrada instanceof URL ? rutaPropia(entrada) : null
    const conReloj = rutaDelPedido && rutaDelPedido.startsWith('/api/') && !esDeAuth(rutaDelPedido) ? conTope(init, topeDeTiempoParaRuta(rutaDelPedido)) : null
    let res: Response
    try {
      res = await original(entrada, conReloj ? conReloj.init : init)
    } finally {
      conReloj?.terminoElPedido()
      if (escribe) avisarEscritura()
    }
    try {
      const ruta = res.status === 401 ? rutaPropia(entrada) : null
      if (ruta && ruta.startsWith('/api/') && !esDeAuth(ruta) && (await esRespuestaDeSesionVencida(res))) {
        avisarSesionVencida()
        // LS479 · Quien lee `data.error` (más de 30 formularios lo pintan tal cual) recibía «sesion_vencida». Mismo status, y el
        // `codigo` queda para reconocerlo; el `error` pasa a ser un texto que dice qué pasó y qué hacer (en una escritura, «lo que escribiste sigue en pantalla»; en una lectura no hay nada escrito y queda el título neutro).
        const cabeceras = new Headers(res.headers)
        cabeceras.delete('content-length')
        cabeceras.delete('content-encoding')
        cabeceras.set('content-type', 'application/json')
        return new Response(JSON.stringify({ error: escribe ? SESION_VENCIDA.sinGuardar : SESION_VENCIDA.titulo, codigo: CODIGO_SESION_VENCIDA }), { status: res.status, statusText: res.statusText, headers: cabeceras })
      }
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
