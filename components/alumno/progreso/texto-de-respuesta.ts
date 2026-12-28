import { esTipoMoodle, respuestaEnPartes, respuestaGuardadaEnTexto } from '@/lib/tipos-moodle'
import { respuestaEscrita, respuestaCorrectaNumerica } from '@/lib/numeros'
import { fraccionValida } from '@/lib/fraccion'
import type { Answer, AttemptAnswer } from '@/lib/types'

/** Formats a saved quiz_answers row's selected/correct value as display text, per question_type. */
export function formatAttemptAnswerText(answer: AttemptAnswer, which: 'selected' | 'correct'): string {
  const payload = answer.answer_payload ?? {}
  // Ronda T · F2 a F7: los tipos como en Moodle (también guardados como respuesta corta, sin la 042).
  const moodle = respuestaGuardadaEnTexto(answer.question_type, payload)
  // AL0: con intentos por delante la clave no viene: la «correcta» es '' (quien dibuja no muestra la línea).
  if (moodle) return which === 'selected' ? moodle.elegido : Array.isArray(payload.acceptedAnswers) ? moodle.correcto : ''
  switch (answer.question_type) {
    case 'true_false': {
      const value = which === 'selected' ? payload.selectedAnswer : payload.correctAnswer
      if (which === 'correct' && value === undefined) return ''
      return value ? 'Verdadero' : 'Falso'
    }
    case 'numeric': {
      const value = which === 'selected' ? payload.selectedValue : payload.correctAnswer
      if (typeof value !== 'number') return String(value ?? '')
      // K2: la fracción, si la pregunta la traía; las filas de antes no la tienen.
      if (which === 'selected') return respuestaEscrita(value, typeof payload.selectedText === 'string' ? payload.selectedText : null)
      return respuestaCorrectaNumerica({
        correctAnswer: value,
        fraccion: fraccionValida(payload.fraccion) ? payload.fraccion : null,
        forma: payload.forma,
        question: answer.question_text,
      })
    }
    case 'short_answer':
      return which === 'selected' ? String(payload.selectedText ?? '') : (Array.isArray(payload.acceptedAnswers) ? payload.acceptedAnswers.join(' / ') : '')
    case 'multiple_choice':
    default: {
      const index = which === 'selected' ? answer.selected_answer : answer.correct_answer
      const options = answer.options ?? []
      if (index === undefined || index === null) return ''
      return `${String.fromCharCode(65 + index)}) ${options[index] ?? ''}`
    }
  }
}

/** EQD7.1 · La misma respuesta por piezas, para dibujar cada una sola. Si no se puede rearmar igual, entera. */
export function partesDeRespuestaGuardada(answer: AttemptAnswer, which: 'selected' | 'correct'): string[] {
  const texto = formatAttemptAnswerText(answer, which)
  const payload = answer.answer_payload ?? {}
  const tipo = esTipoMoodle(answer.question_type) ? answer.question_type : payload.tipo
  // EQD8.3 · Con intentos por delante no vienen los pares ni las palabras: el servidor manda las piezas de lo elegido.
  let partes: string[] | null = which === 'selected' && Array.isArray(payload.partesElegidas) ? payload.partesElegidas.map(String) : null
  try {
    if (partes) return partes.join('') === texto ? partes : [texto]
    if (esTipoMoodle(tipo)) partes = respuestaEnPartes({ ...payload, type: tipo } as unknown as Answer, which)
    else if (answer.question_type === 'short_answer' && which === 'correct' && Array.isArray(payload.acceptedAnswers))
      partes = payload.acceptedAnswers.flatMap((a, i) => (i ? [' / ', String(a)] : [String(a)]))
  } catch {
    // Una fila de antes sin todos los campos: se muestra el texto guardado.
  }
  return partes && partes.join('') === texto ? partes : [texto]
}
