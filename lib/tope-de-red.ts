import { ERRORES } from '@/lib/textos'

/**
 * LS442 · Tope de tiempo de los pedidos del navegador a la propia API.
 *
 * Con mala señal un `fetch` puede quedar sin respuesta para siempre: el botón se queda en «Guardando…» y la pantalla en
 * «Cargando…». El envoltorio de `window.fetch` (`lib/sesion-vencida.ts`) cubre todos los pedidos a `/api/…` con este tope:
 * pasado el tiempo, el pedido se aborta y falla con «No pudimos conectarnos…», que cada pantalla ya sabe atrapar (el botón se
 * destraba y se ve el error).
 *
 *  - Lo común: 20 s. Alcanza de sobra para leer o guardar, aun con 3G.
 *  - Lo que usa IA o sube un archivo (generar, explicar, leer un programa, corregir): 130 s, un poco más que el `maxDuration` de
 *    120 s del servidor, para que, si el servidor corta, el mensaje sea el suyo y no el del navegador.
 *  - COM2g · Armar un lote del banco de un programa (solo el admin): 310 s, un poco más que su `maxDuration` de 300 s. Con 130 s el
 *    navegador cortaba un lote que el servidor seguía armando.
 *
 * El tope corre hasta que llegan los encabezados de la respuesta. Una respuesta que llega en pedazos (la generación en vivo)
 * sigue su camino: su cuerpo no se corta por tiempo.
 */
export const TOPE_CORTO_MS = 20_000
export const TOPE_LARGO_MS = 130_000
export const TOPE_DEL_LOTE_MS = 310_000

/** COM2g · `POST /api/admin/programas/[clave]/banco` corre hasta 300 s (`maxDuration`): su tope es más largo que el largo. */
const RUTAS_DE_LOTE: RegExp[] = [/^\/api\/admin\/programas\/[^/]+\/banco(\/|$)/]

/** Rutas propias que usan IA, o leen y suben archivos, y por eso tardan. Se compara con el `pathname`. */
const RUTAS_LARGAS: RegExp[] = [
  /^\/api\/generate-quiz(\/|$)/,
  /^\/api\/explain-error(\/|$)/,
  /^\/api\/quiz\/(grade-short-answer|pista|revancha)(\/|$)/,
  /^\/api\/curriculum\/parse-program(\/|$)/,
  /^\/api\/ayuda\/como-hago(\/|$)/,
  /^\/api\/i\/[^/]+\/pedir-materia(\/|$)/, // BW1b: lee el programa con IA
  /^\/api\/feedback\/avisos(\/|$)/,
  /^\/api\/autodidacta\/[^/]+\/trabajo-practico(\/|$)/,
  /^\/api\/teacher\/(avisos|ensayos)(\/|$)/,
  /^\/api\/teacher\/correcciones\/[^/]+\/sugerir(\/|$)/,
  /^\/api\/teacher\/banco\/examen-viejo(\/|$)/,
  // LS442b (revisor): importar de Moodle al banco (hasta 100 preguntas guardadas de a una) e importar alumnos a un grupo
  // (hasta 200 invitaciones) son lentos por la base, no por la IA: con 20 s una lista grande en el celular se cortaba a mitad.
  /^\/api\/teacher\/banco\/importar(\/|$)/,
  /^\/api\/teacher\/grupos\/[^/]+\/importar(\/|$)/,
  /^\/api\/teacher\/diagnosticos(\/|$)/,
  /^\/api\/teacher\/grupos\/[^/]+\/reparto(\/|$)/,
  /^\/api\/teacher\/programs\/(extract|guide)(\/|$)/,
  /^\/api\/teacher\/programs\/[^/]+\/separar-tema(\/|$)/,
  /^\/api\/teacher\/quizzes\/[^/]+\/(corregir-tipos|regenerate-question)(\/|$)/,
  /^\/api\/admin\/(programas|ai-usage)(\/|$)/,
]

export function topeDeTiempoParaRuta(ruta: string): number {
  if (RUTAS_DE_LOTE.some((r) => r.test(ruta))) return TOPE_DEL_LOTE_MS
  return RUTAS_LARGAS.some((r) => r.test(ruta)) ? TOPE_LARGO_MS : TOPE_CORTO_MS
}

/**
 * Le pone el tope a un pedido: devuelve el `init` con una señal que se aborta pasado el tiempo (con el mensaje para la
 * persona como motivo) o cuando se aborta la señal que ya traía quien pidió. `terminoElPedido()` frena el reloj al llegar la
 * respuesta; el vínculo con la señal de quien pidió sigue, para que su cancelación corte también el cuerpo.
 */
export function conTope(init: RequestInit | undefined, ms: number): { init: RequestInit; terminoElPedido: () => void } {
  const control = new AbortController()
  const propia = init?.signal
  if (propia) {
    if (propia.aborted) control.abort(propia.reason)
    else propia.addEventListener('abort', () => control.abort(propia.reason), { once: true })
  }
  const reloj = setTimeout(() => control.abort(new Error(ERRORES.sinConexion)), ms)
  return { init: { ...init, signal: control.signal }, terminoElPedido: () => clearTimeout(reloj) }
}
