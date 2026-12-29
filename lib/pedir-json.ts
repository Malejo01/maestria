import { avisarSesionVencida, CODIGO_SESION_VENCIDA, esElMismoFetch, registrarAlEscribir } from '@/lib/sesion-vencida'
import { textoDelError } from '@/lib/mensaje-de-error'
import { ERRORES, SESION_VENCIDA } from '@/lib/textos'

/**
 * Un fetch de JSON que NO confunde "falló" con "vino vacío".
 *
 * Nació como helper local de `curriculum-selector.tsx` después del incidente
 * del 15-24/08: los cuatro pasos de la cascada consumían el body sin mirar
 * `res.ok`, así que el 500 de la migración 023 ausente se pintó nueve días como
 * "no hay temas cargados". El inventario de deuda-tecnica.md §6a cuenta el
 * mismo patrón en otros 15 call sites — este módulo existe para que el arreglo
 * sea importar, no volver a escribir el chequeo (y para que un `fetch` nuevo
 * que lo esquive se note en code review).
 *
 * LS276a: el error es el `error` del body, el texto para la persona. El `details` (el mensaje crudo de la excepción) ya no viaja:
 * se ve en el log del servidor y en Sentry, no en pantalla.
 */
/**
 * BL4b · Lecturas en curso: si dos partes de la pantalla piden la misma URL (GET) mientras la primera
 * sigue viajando, hacen UN solo pedido y cada una lee su copia de la respuesta. Al resolverse se olvida:
 * la próxima lectura vuelve al servidor, así que nunca se sirve un dato viejo. Una escritura (método distinto
 * de GET en `pedirJson`) vacía las lecturas en curso, para que un GET posterior no reciba lo de antes.
 * No sirve para pedidos con AbortController: la señal es de quien pide y no se puede repartir (llevan `init`,
 * así que `pedirJson` los manda directo). Sólo en el navegador: en el servidor cada pedido es el suyo.
 */
const enCurso = new Map<string, { pedido: Promise<Response>; con: typeof fetch; desde: number; resuelta: boolean; invalidada: boolean; /** EQB12.2: cuánto vale una lectura sembrada por el servidor (si no, la de su URL). */ vigencia?: number }>()
/** Un pedido que no vuelve no puede dejar mudas a las lecturas siguientes: pasado este tiempo, se pide de nuevo. */
const VIGENCIA_MS = 10_000

/**
 * LS7 · Lecturas que varias partes de una misma pantalla piden una atrás de otra (no al mismo tiempo): el plan
 * del docente y el ejemplo se guardan unos segundos DESPUÉS de resolverse. Se vacían con cualquier escritura
 * de `pedirJson`, con `olvidarLectura(url)` y cuando pasa el tiempo; un error no se guarda.
 */
const VIGENCIA_DESPUES_DE_RESOLVER_MS: Record<string, number> = {
  '/api/teacher/plan': 15_000,
  '/api/teacher/ejemplo': 15_000,
}

/**
 * EQB12.2 · Lo que la página trajo del servidor vale más que una lectura del navegador: una carga lenta (3G) tarda más de 15 s en
 * llegar a la parte que lo pide, y con 15 s el plan se volvía a pedir aunque el servidor ya lo había mandado. Una escritura o
 * `olvidarLectura` lo vacían igual.
 */
export const VIGENCIA_SEMBRADA_MS = 90_000

const claveDe = (url: string) => url.replace(/\?$/, '')

/** EQB16.3 · Quienes esperan a que otra parte de la pantalla traiga una URL (sembrándola o pidiéndola). */
const esperando = new Map<string, Set<() => void>>()

function avisarALosQueEsperan(clave: string): void {
  for (const listo of [...(esperando.get(clave) ?? [])]) listo()
}

/**
 * EQB16.3 · Para quien monta ANTES que la parte que trae el dato (el avatar del menú hidrata antes que la página, que es la que siembra):
 * resuelve apenas esta URL está sembrada o pedida, o al pasar `topeMs` si nadie la trae. Después se lee con `fetchCompartido`, como siempre.
 */
export function esperarLectura(url: string, topeMs: number): Promise<void> {
  const clave = claveDe(url)
  if (enCurso.has(clave)) return Promise.resolve()
  return new Promise((resolver) => {
    const cola = esperando.get(clave) ?? new Set<() => void>()
    esperando.set(clave, cola)
    const listo = () => {
      clearTimeout(reloj)
      cola.delete(listo)
      resolver()
    }
    const reloj = setTimeout(listo, topeMs)
    cola.add(listo)
  })
}

/** Que la próxima lectura de esta URL vuelva al servidor (p. ej. cambió el plan). */
export function olvidarLectura(url: string): void {
  const clave = claveDe(url)
  const entrada = enCurso.get(clave)
  // LS64: los que ya se habían unido a esta lectura no se quedan con su respuesta: la piden de nuevo.
  if (entrada) entrada.invalidada = true
  enCurso.delete(clave)
}

/** Vacía TODAS las lecturas guardadas o en vuelo (una escritura pudo cambiar cualquiera). Nunca aborta ni rechaza un pedido. */
function vaciarLecturas(): void {
  for (const entrada of enCurso.values()) entrada.invalidada = true
  enCurso.clear()
}
// LS64: el `fetch` global avisa de cada escritura propia (también las que no pasan por `pedirJson`).
registrarAlEscribir(vaciarLecturas)

/**
 * LS7 · Una lectura que la página ya trajo del servidor (p. ej. el plan del panel): las demás partes la reciben
 * sin volver a pedirla. Sólo vale para las URLs que se guardan, y por la misma vigencia. Pisa lo que hubiera guardado.
 */
export function sembrarLectura(url: string, cuerpo: unknown): void {
  if (typeof window === 'undefined') return
  const clave = claveDe(url)
  if (!VIGENCIA_DESPUES_DE_RESOLVER_MS[clave]) return
  // Lo que trae la página es más nuevo que cualquier lectura guardada (p. ej. después de un `router.refresh()`): la pisa.
  enCurso.set(clave, {
    pedido: Promise.resolve(new Response(JSON.stringify(cuerpo), { status: 200, headers: { 'Content-Type': 'application/json' } })),
    con: fetch,
    desde: Date.now(),
    resuelta: true,
    invalidada: false,
    vigencia: VIGENCIA_SEMBRADA_MS,
  })
  avisarALosQueEsperan(clave)
}

/** Para los tests: nada guardado de antes. */
export function olvidarLecturas(): void {
  vaciarLecturas()
}

export function fetchCompartido(url: string): Promise<Response> {
  return leerCompartida(url, true)
}

/** `puedeReintentar`: cada llamador reintenta UNA sola vez; si la lectura nueva también se invalidó, entrega lo que llegue. */
function leerCompartida(url: string, puedeReintentar: boolean): Promise<Response> {
  if (typeof window === 'undefined') return fetch(url)
  const clave = claveDe(url)
  const guardar = VIGENCIA_DESPUES_DE_RESOLVER_MS[clave] ?? 0
  const actual = enCurso.get(clave)
  // Se comparte lo que sigue viajando (sin haberse colgado) o, si la URL lo permite, lo que acaba de volver; y sólo con el mismo `fetch`.
  const vigente =
    actual &&
    esElMismoFetch(actual.con, fetch) &&
    Date.now() - actual.desde < (actual.resuelta ? (actual.vigencia ?? guardar) : VIGENCIA_MS)
  let entrada = vigente ? actual : undefined
  if (!entrada) {
    const pedido = fetch(url)
    const nueva = { pedido, con: fetch, desde: Date.now(), resuelta: false, invalidada: false }
    entrada = nueva
    enCurso.set(clave, nueva)
    avisarALosQueEsperan(clave)
    const olvidar = () => {
      if (enCurso.get(clave) === nueva) enCurso.delete(clave)
    }
    pedido.then((res) => {
      if (guardar > 0 && res?.ok) nueva.resuelta = true
      else olvidar()
    }, olvidar)
  }
  // Las respuestas reales siempre se clonan; el «si» es para dobles de prueba que devuelven un objeto plano.
  const lectura = entrada
  return lectura.pedido.then((res) => {
    // LS64: si la lectura se vació mientras viajaba (hubo una escritura), su respuesta es de antes: se pide de nuevo.
    if (lectura.invalidada && puedeReintentar) return leerCompartida(url, false)
    return typeof res.clone === 'function' ? res.clone() : res
  })
}

export async function pedirJson<T>(
  url: string,
  init?: RequestInit,
): Promise<{ data: T } | { error: string; codigo?: string; noEncontrado?: true; /** L53-r2: un «Sumarme» que falló ya habiendo reclamado al invitado. */ borradores?: unknown }> {
  const escribe = init !== undefined && !!init.method && init.method.toUpperCase() !== 'GET'
  try {
    if (escribe) vaciarLecturas()
    const res = init === undefined ? await fetchCompartido(url) : await fetch(url, init)
    const body = await res.json().catch(() => ({}) as Record<string, unknown>)

    if (!res.ok) {
      // BJ5: la sesión venció (el servidor ya no nos conoce): aviso global, además del error de siempre.
      // El `error` es el texto humano (los formularios lo pintan tal cual) y `codigo` deja reconocerlo sin leer la redacción.
      if (res.status === 401 && (body?.error === CODIGO_SESION_VENCIDA || body?.codigo === CODIGO_SESION_VENCIDA)) {
        avisarSesionVencida()
        return { error: SESION_VENCIDA.titulo, codigo: CODIGO_SESION_VENCIDA }
      }
      const detalle = typeof body?.error === 'string' && body.error ? body.error : ERRORES.generico
      // AQ4: un `codigo` estable del servidor (si lo manda) para no reconocer el error por su redacción.
      // LS267b: un 404 se distingue del resto (la pantalla que carga por id dice «no encontramos» y no «falló la consulta»).
      const base = { error: detalle, ...(typeof body?.codigo === 'string' ? { codigo: body.codigo } : {}), ...(body?.borradores ? { borradores: body.borradores as unknown } : {}) }
      return res.status === 404 ? { ...base, noEncontrado: true as const } : base
    }

    return { data: body as T }
  } catch (err) {
    // Red caída o respuesta ilegible.
    // LS421: nunca el mensaje crudo del navegador («Failed to fetch», «Unexpected token <»): sin conexión, o el genérico.
    return { error: textoDelError(err, ERRORES.sinConexion) }
  } finally {
    // Un GET que salió durante la escritura pudo volver con datos de antes: al terminar (bien o mal) no queda guardado.
    if (escribe) vaciarLecturas()
  }
}
