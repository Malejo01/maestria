/**
 * L9-4a · Los tipos de pregunta de «Practicá lo que quieras», sin `lib/areas.ts` (que trae los textos de los prompts y
 * no tiene que viajar al navegador). La paridad con los perfiles de área la controla `autodidacta-tipos.test.ts`.
 */
import type { QuestionType } from '@/lib/types'

/** Las áreas cuyo perfil es cuantitativo. */
const AREAS_CUANTITATIVAS: ReadonlySet<string> = new Set(['matematica', 'estadistica', 'fisica', 'contabilidad'])

/**
 * BW2 · Los tipos que vienen tildados al abrir: la mezcla de la materia (modo práctico), con `numeric` solo si el área
 * es cuantitativa, igual que al generar.
 */
export function tiposPorDefectoDeLaMateria(area: string | null | undefined): QuestionType[] {
  return AREAS_CUANTITATIVAS.has(area ?? '') ? ['numeric', 'short_answer', 'multiple_choice', 'true_false'] : ['multiple_choice', 'short_answer', 'true_false']
}

/**
 * BW2 · ¿Se ofrece la numérica? Solo si alguna de las unidades con temas elegidos es cuantitativa: lo manual manda,
 * después el carácter de la unidad (`leerMateriaPersonal` lo infiere si no estaba guardado) y, sin él, el del área.
 */
export function numericaDisponible(area: string | null | undefined, unidadesElegidas: readonly { name?: unknown; topics?: unknown; caracter?: unknown; caracterManual?: unknown }[]): boolean {
  return unidadesElegidas.some((u) => {
    const caracter = u.caracterManual || u.caracter
    return caracter ? caracter === 'cuantitativo' : AREAS_CUANTITATIVAS.has(area ?? '')
  })
}
