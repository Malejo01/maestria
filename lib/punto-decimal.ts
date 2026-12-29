import { inferirArea, separarMateriaDeContexto } from '@/lib/inferir-area'
import { sinTildesEnMinuscula } from '@/lib/texto-comparable'

/**
 * EQE5.5 · En las materias de programación el punto es punto («Python 3.12»,
 * `x = 2.5`): no se pasa a coma decimal. Ante la duda, coma.
 */
const DE_PROGRAMACION =
  /\b(programacion|informatica|computacion|algoritm|estructuras? de datos|bases? de datos|desarrollo (web|de software)|ingenieria de software|sistemas operativos|python|javascript|typescript|java|php)|\bc(\+\+|#)/
/** «Programación» que es matemática. */
const DE_MATEMATICA = /programacion (no )?(lineal|entera|matematica|dinamica)/

/**
 * `area` es la del perfil pedagógico del programa, cuando se tiene: manda sobre
 * el nombre («otra» no dice nada). Sin ella, decide el nombre de la materia.
 */
export function esMateriaDeProgramacion(materia: string | null | undefined, area?: string | null): boolean {
  const nombre = sinTildesEnMinuscula(materia ?? '')
  if (DE_MATEMATICA.test(nombre)) return false
  if (area && area !== 'otra') return area === 'informatica' && (!nombre.includes('tecnolog') || DE_PROGRAMACION.test(nombre))
  // «Matemática para programación» es matemática: cuenta la materia, no para qué es.
  if (!DE_PROGRAMACION.test(separarMateriaDeContexto(materia ?? '').nucleo)) return false
  const inferida = inferirArea(materia ?? '').area
  return inferida === 'informatica' || inferida === 'otra'
}
