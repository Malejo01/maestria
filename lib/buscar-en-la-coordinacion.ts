import type { CursoVisible } from '@/lib/instituciones'
import { sinTildesEnMinuscula } from '@/lib/texto-comparable'

/** CP2 · Desde cuántos cursos aparece el campo «Buscar un curso» (el mismo umbral de C9 y de CN2). */
export const MIN_CURSOS_PARA_BUSCAR = 8

/**
 * CP2 · Los cursos que coinciden con lo escrito: busca en curso, materia y docente, sin tildes
 * ni mayúsculas, con todas las palabras presentes, y conserva el orden de la entrada.
 */
export function filtrarCursos<T extends Pick<CursoVisible, 'curso' | 'materia' | 'docente'>>(cursos: readonly T[], texto: string): T[] {
  const palabras = sinTildesEnMinuscula(texto).split(/\s+/).filter(Boolean)
  if (palabras.length === 0) return [...cursos]
  return cursos.filter((c) => {
    const pajar = sinTildesEnMinuscula(`${c.curso} ${c.materia} ${c.docente}`)
    return palabras.every((p) => pajar.includes(p))
  })
}
