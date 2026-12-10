import { avisarSesionVencida, CODIGO_SESION_VENCIDA } from '@/lib/sesion-vencida'
import { SESION_VENCIDA } from '@/lib/textos'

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
 * El `details` del body viaja en el error a propósito: es el mensaje real del
 * servidor, y perderlo es volver a no saber qué pasó.
 */
/**
 * BL4b · Lecturas en curso: si dos partes de la pantalla piden la misma URL (GET) mientras la primera
 * sigue viajando, hacen UN solo pedido y cada una lee su copia de la respuesta. Al resolverse se olvida:
 * la próxima lectura vuelve al servidor, así que nunca se sirve un dato viejo. Una escritura (método distinto
 * de GET en `pedirJson`) vacía las lecturas en curso, para que un GET posterior no reciba lo de antes.
 * No sirve para pedidos con AbortController: la señal es de quien pide y no se puede repartir (llevan `init`,
 * así que `pedirJson` los manda directo). Sólo en el navegador: en el servidor cada pedido es el suyo.
 */
const enCurso = new Map<string, { pedido: Promise<Response>; con: typeof fetch; desde: number }>()
/** Un pedido que no vuelve no puede dejar mudas a las lecturas siguientes: pasado este tiempo, se pide de nuevo. */
const VIGENCIA_MS = 10_000

export function fetchCompartido(url: string): Promise<Response> {
  if (typeof window === 'undefined') return fetch(url)
  const clave = url.replace(/\?$/, '')
  const actual = enCurso.get(clave)
  // Sólo se comparte lo que sigue viajando, con el mismo `fetch` y sin haberse colgado.
  let entrada = actual && actual.con === fetch && Date.now() - actual.desde < VIGENCIA_MS ? actual : undefined
  if (!entrada) {
    const pedido = fetch(url)
    const nueva = { pedido, con: fetch, desde: Date.now() }
    entrada = nueva
    enCurso.set(clave, nueva)
    const olvidar = () => {
      if (enCurso.get(clave) === nueva) enCurso.delete(clave)
    }
    pedido.then(olvidar, olvidar)
  }
  // Las respuestas reales siempre se clonan; el «si» es para dobles de prueba que devuelven un objeto plano.
  return entrada.pedido.then((res) => (typeof res.clone === 'function' ? res.clone() : res))
}

export async function pedirJson<T>(
  url: string,
  init?: RequestInit,
): Promise<{ data: T } | { error: string; codigo?: string }> {
  try {
    if (init !== undefined && init.method && init.method.toUpperCase() !== 'GET') enCurso.clear()
    const res = init === undefined ? await fetchCompartido(url) : await fetch(url, init)
    const body = await res.json().catch(() => ({}) as Record<string, unknown>)

    if (!res.ok) {
      // BJ5: la sesión venció (el servidor ya no nos conoce): aviso global, además del error de siempre.
      // El `error` es el texto humano (los formularios lo pintan tal cual) y `codigo` deja reconocerlo sin leer la redacción.
      if (res.status === 401 && body?.error === CODIGO_SESION_VENCIDA) {
        avisarSesionVencida()
        return { error: SESION_VENCIDA.titulo, codigo: CODIGO_SESION_VENCIDA }
      }
      const detalle =
        typeof body?.details === 'string' && body.details
          ? body.details
          : typeof body?.error === 'string' && body.error
            ? body.error
            : `HTTP ${res.status}`
      // AQ4: un `codigo` estable del servidor (si lo manda) para no reconocer el error por su redacción.
      return typeof body?.codigo === 'string' ? { error: detalle, codigo: body.codigo } : { error: detalle }
    }

    return { data: body as T }
  } catch (err) {
    // Red caída o respuesta ilegible.
    return { error: err instanceof Error ? err.message : 'No se pudo conectar' }
  }
}
