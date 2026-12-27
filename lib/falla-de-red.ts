/**
 * L18-b · ¿Falló la red o falló el servidor? Es falla de red si el `fetch` rechazó con `TypeError` o si el navegador dice que no hay
 * conexión. Una respuesta 4xx o 5xx llegó: no es falla de red. Sin `causa` solo se mira el navegador.
 */
export function esFallaDeRed(causa?: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true
  return causa instanceof TypeError
}

/** El texto para mostrar: `sinRed` si falló la red; si no, `porDefecto`. */
export function mensajeDeFalla(causa: unknown, porDefecto: string, sinRed: string): string {
  return esFallaDeRed(causa) ? sinRed : porDefecto
}
