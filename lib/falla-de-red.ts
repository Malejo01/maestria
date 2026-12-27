/** Lo que dicen los navegadores (y Node) cuando el `fetch` no llega: «Failed to fetch», «NetworkError…», «Load failed». */
const MENSAJE_DE_RED = /fetch|network|load failed/i

/**
 * L18-b · ¿Falló la red o falló el servidor? Es falla de red si el navegador dice que no hay conexión, o si el `fetch` rechazó con un
 * `TypeError` con mensaje de red (un `TypeError` de programación no lo es). Una respuesta 4xx o 5xx llegó: no es falla de red.
 * Sin `causa` solo se mira el navegador.
 */
export function esFallaDeRed(causa?: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true
  return causa instanceof TypeError && MENSAJE_DE_RED.test(causa.message)
}

/** El texto para mostrar: `sinRed` si falló la red; si no, `porDefecto`. */
export function mensajeDeFalla(causa: unknown, porDefecto: string, sinRed: string): string {
  return esFallaDeRed(causa) ? sinRed : porDefecto
}
