/**
 * Corrección por tipo de pregunta, y cómo se cuenta una respuesta para la nota
 * cuando "corregida" dejó de ser algo que se puede dar por hecho.
 *
 * Existe porque el bug que originó todo esto era un solo carácter:
 * `answers.filter(a => !a.isCorrect)`. Con dos estados eso era correcto; con
 * tres es una mentira, porque mete en la bolsa de errores todo lo que nadie
 * pudo corregir. En la prueba del 2026-08-10 eso significó que ~224 fallas de
 * la API se le cobraran a los alumnos como respuestas mal.
 *
 * La regla es una sola y está acá para que no se pueda reescribir mal en cada
 * call site: **una respuesta sin calificar no suma ni resta**. Sale del
 * numerador y también del denominador — no es un error, y tampoco un acierto.
 */
import type { MultipleChoiceQuestion, NumericQuestion, TrueFalseQuestion } from './types'
import { corregirNumerica } from './fraccion'

export * from './cuenta-de-respuestas'

// ─── Corrección en el proceso, por tipo ──────────────────────────────────────
// Estos tres se resuelven sin salir del browser, así que nunca quedan sin
// calificar. El único tipo que depende de un servicio externo —y por lo tanto
// el único que puede terminar `ungraded`— es `short_answer`.

export function isCorrectMultipleChoice(question: MultipleChoiceQuestion, selected: number): boolean {
  return selected === question.correctAnswer
}

export function isCorrectTrueFalse(question: TrueFalseQuestion, selected: boolean): boolean {
  return selected === question.correctAnswer
}

/**
 * Delega en `isNumericallyEquivalent`, que aplica la `tolerance` explícita de la
 * pregunta si la hay y `defaultToleranceFor` si no.
 *
 * Antes el fallback era `?? 0`, o sea igualdad exacta en punto flotante. Para
 * un entero da lo mismo —`defaultToleranceFor` también devuelve 0— así que
 * ninguna pregunta de resultado entero cambia de veredicto. Lo que cambia es el
 * caso no entero: la respuesta exacta suele ser periódica o irracional y el
 * alumno la escribe redondeada, y con tolerancia 0 un `0,33` contra `1/3`
 * quedaba mal. Peor todavía, `7/4` calculado como división podía fallar contra
 * `1.75` por un error de representación de 1e-17, imposible de explicarle a
 * nadie.
 */
export function isCorrectNumeric(question: NumericQuestion, selected: number, texto?: string): boolean {
  // K2: con `fraccion`, la forma importa (`6/8` contra una irreducible); sin
  // ella, `corregirNumerica` es exactamente la comparación de siempre.
  return corregirNumerica(question, selected, texto).correcta
}
