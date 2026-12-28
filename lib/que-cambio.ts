import type { CambioDeTema } from './autodidacta-progreso'

/**
 * L18-c (C397) · Cuando todo lo que cambió salía de «Sin datos», «Qué cambió» es una sola línea con los temas que
 * quedaron a reforzar. `null` si hay que mostrar la lista de siempre (algún tema ya tenía datos, o ninguno quedó flojo).
 */
export function paraReforzarDeLaPractica(cambios: readonly CambioDeTema[]): string[] | null {
  if (!cambios.every((c) => c.de === 'sin_datos')) return null
  const temas = cambios.filter((c) => c.a === 'flojo').map((c) => c.tema)
  return temas.length > 0 ? temas : null
}

/**
 * L20-b (C407) · Los temas para los que «Qué cambió» ofrece practicar: los de su línea resumida que la materia
 * todavía tiene. «Lo que tenés que reforzar» los nombra sin un segundo botón.
 */
export function ofrecidosPorElCambio(cambios: readonly CambioDeTema[] | null, temasActuales?: readonly string[]): string[] {
  const aReforzar = (cambios && paraReforzarDeLaPractica(cambios)) ?? []
  return aReforzar.filter((t) => !temasActuales || temasActuales.includes(t))
}
