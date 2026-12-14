/**
 * AG5: qué le mostramos a la persona cuando algo falla.
 *
 * Un `catch` suele recibir un `Error` cuyo mensaje puede ser nuestro (el
 * `error` en castellano que mandó el servidor: «Ese código no existe») o
 * puramente técnico («HTTP 500», «Failed to fetch», «Unexpected token <»).
 * El primero se muestra tal cual; el segundo no: se reemplaza por una frase
 * que dice qué pasó y qué hacer.
 *
 * Criterio: un mensaje con palabras o letras del castellano es nuestro, salvo
 * que lleve una marca inequívoca de sistema (un código HTTP, un stack, un
 * «TypeError»). Sin castellano, se descarta si trae palabras técnicas del
 * inglés. Las palabras se buscan enteras (con lookarounds de letras), no como
 * parte de otra: «abortar» no es «abort».
 */
import { CODIGO_SESION_VENCIDA } from '@/lib/sesion-vencida'
import { ERRORES, SESION_VENCIDA } from '@/lib/textos'

/** Una palabra entera, con letras de cualquier idioma a los lados como límite. */
const palabra = (fuente: string) => `(?<![\\p{L}\\p{N}_])(?:${fuente})(?![\\p{L}\\p{N}_])`

const DE_RED = new RegExp(
  'failed to fetch|networkerror|network request failed|load failed|fetch failed|net::err_|econnrefused|enotfound|etimedout|the internet connection|you are offline',
  'iu',
)

/** Marcas de sistema: aun dentro de un texto en castellano, no son para personas. */
const DE_SISTEMA = new RegExp(
  [
    'http\\s?[1-5]\\d{2}',
    'status code \\d{3}',
    palabra('typeerror|syntaxerror|referenceerror|rangeerror'),
    'unexpected (?:token|end)',
    'cannot read propert',
    'is not (?:a function|defined)',
    '<!doctype|<html',
    '(?<![\\p{L}])at \\S+ \\(',
  ].join('|'),
  'iu',
)

/** Palabras técnicas sueltas, que sólo cuentan en un texto sin castellano. */
const TECNICAS_EN_INGLES = new RegExp(
  palabra(
    'json|undefined|null|abort(?:ed)?|forbidden|unauthorized|not found|bad request|bad gateway|service unavailable|internal server error|error|failed|invalid|request|the|please|try again|missing',
  ),
  'iu',
)

const CASTELLANO = new RegExp(`[áéíóúñ¿¡]|${palabra('el|la|los|las|de|del|que|no|se|un|una|en|por|con|para|tu|tus|te|ya|al|es|y|o|sin')}`, 'iu')

/** ¿Tiene pinta de mensaje armado para una persona? */
function esParaPersonas(mensaje: string): boolean {
  if (!mensaje || mensaje.length > 240) return false
  if (DE_SISTEMA.test(mensaje)) return false
  if (CASTELLANO.test(mensaje)) return true
  return !TECNICAS_EN_INGLES.test(mensaje) && !/^\d{3}$/.test(mensaje)
}

/** LS491 · ¿Es una falla de conexión (sin red, sin servidor al que llegar)? Es lo que `textoDelError` traduce a «sin conexión». */
export function esErrorDeRed(causa: unknown): boolean {
  const mensaje = causa instanceof Error ? causa.message : typeof causa === 'string' ? causa : ''
  const limpio = mensaje.trim()
  // Un tope de red (pedirApi/AbortController) ya trae el texto de sin conexión: también es de red.
  return DE_RED.test(limpio) || limpio === ERRORES.sinConexion
}

/**
 * El texto para mostrar. `alternativa` es lo que decimos cuando el motivo no
 * sirve para una persona (por defecto, el genérico de ERRORES).
 */
export function textoDelError(causa: unknown, alternativa: string = ERRORES.generico): string {
  if (esErrorDeRed(causa)) return ERRORES.sinConexion
  const mensaje = causa instanceof Error ? causa.message : typeof causa === 'string' ? causa : ''
  const limpio = mensaje.trim()
  // LS479 · El código del 401 no es un texto: nunca se muestra tal cual (llegaba hasta un toast como «sesion_vencida»).
  if (limpio === CODIGO_SESION_VENCIDA) return SESION_VENCIDA.sinGuardar
  return esParaPersonas(limpio) ? limpio : alternativa
}
