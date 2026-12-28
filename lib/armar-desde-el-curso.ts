import { linkDeTarea } from '@/lib/calendario-examenes'

/**
 * L13.2 (C344) · Del seguimiento de un curso a Armar, con temas del programa ya tildados. Solo viajan la materia de la docente y
 * nombres de temas: nunca `alumno=` ni ids o nombres de alumnas.
 */

/** Hasta cuántos temas viajan en la dirección (los que muestra «Temas para reforzar»). */
export const TEMAS_EN_LA_URL = 5

export function hrefDeArmarConTemas(materiaId: number, temas: readonly string[]): string {
  const unicos = [...new Set(temas.map((t) => t.trim()).filter(Boolean))]
  return linkDeTarea(materiaId, unicos.slice(0, TEMAS_EN_LA_URL))
}
