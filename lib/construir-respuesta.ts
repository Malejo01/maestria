import type { Answer, Question } from '@/lib/types'
import type { AnswerSelection } from '@/components/quiz-answer-inputs'
import { limpiarRespuesta } from '@/lib/ensayo'
import { esFactorizacion } from '@/lib/factorizacion'

/**
 * Arma la `Answer` tipada que se guarda y se repasa, a partir de la pregunta y
 * de lo que eligió el alumno. Pura: la usan el motor del cuestionario (en el
 * navegador) y save-result (en el servidor, con la pregunta que está en la
 * base, no con la que diga el cliente).
 *
 * `gradingStatus` sólo lo manda `short_answer` cuando la corrección no pudo
 * correr. En ese caso `isCorrect` va en `false` porque el tipo lo exige, pero
 * el que manda es `gradingStatus` — ver el comentario en `BaseAnswer`.
 */
export function construirRespuesta(
  question: Question,
  selection: AnswerSelection,
  isCorrect: boolean,
  gradingStatus?: 'graded' | 'ungraded',
): Answer {
  const base = {
    questionId: question.id,
    questionText: question.question,
    isCorrect,
    topic: question.topic,
    topicName: question.topicName,
    explanation: question.explanation,
    ...(gradingStatus === 'ungraded' ? { gradingStatus } : {}),
  }
  if (question.type === 'multiple_choice' && selection.type === 'multiple_choice') {
    return { ...base, type: 'multiple_choice', options: question.options, selectedAnswer: selection.value ?? -1, correctAnswer: question.correctAnswer }
  }
  if (question.type === 'true_false' && selection.type === 'true_false') {
    return { ...base, type: 'true_false', selectedAnswer: selection.value ?? false, correctAnswer: question.correctAnswer }
  }
  if (question.type === 'numeric' && selection.type === 'numeric') {
    return {
      ...base,
      type: 'numeric',
      selectedValue: selection.value ?? NaN,
      correctAnswer: question.correctAnswer,
      tolerance: question.tolerance,
      ...(selection.texto ? { selectedText: selection.texto } : {}),
      ...(question.fraccion ? { fraccion: question.fraccion, exigeIrreducible: question.exigeIrreducible === true } : {}),
      // L3: para mostrar la correcta como producto de potencias.
      ...(esFactorizacion(question) ? { forma: 'factorizacion' as const } : {}),
    }
  }
  if (question.type === 'short_answer' && selection.type === 'short_answer') {
    return { ...base, type: 'short_answer', selectedText: selection.value, acceptedAnswers: question.acceptedAnswers }
  }
  if (question.type === 'multiple_response' && selection.type === 'multiple_response') {
    return { ...base, type: 'multiple_response', options: question.options, selectedAnswers: selection.value, correctAnswers: question.correctAnswers }
  }
  if (question.type === 'matching' && selection.type === 'matching') {
    return { ...base, type: 'matching', pairs: question.pairs, selectedRights: selection.value }
  }
  if (question.type === 'ordering' && selection.type === 'ordering') {
    return { ...base, type: 'ordering', items: question.items, selectedOrder: selection.value }
  }
  if ((question.type === 'gapselect' || question.type === 'ddwtos') && (selection.type === 'gapselect' || selection.type === 'ddwtos')) {
    return { ...base, type: question.type, text: question.text, choices: question.choices, selectedChoices: selection.value }
  }
  if (question.type === 'calculated' && selection.type === 'calculated') {
    return {
      ...base,
      type: 'calculated',
      formula: question.formula,
      valores: question.valores,
      correctAnswer: question.correctAnswer,
      tolerance: question.tolerance,
      selectedValue: selection.value ?? NaN,
      ...(selection.texto ? { selectedText: selection.texto } : {}),
    }
  }
  if (question.type === 'missing_word' && selection.type === 'missing_word') {
    return { ...base, type: 'missing_word', text: question.text, options: question.options, selectedAnswer: selection.value ?? -1, correctAnswer: question.correctAnswer }
  }
  // W5: el ensayo no se corrige acá: queda sin calificar hasta que el docente confirme.
  if (question.type === 'essay' && selection.type === 'essay') {
    return { ...base, isCorrect: false, gradingStatus: 'ungraded', type: 'essay', selectedText: limpiarRespuesta(selection.value), rubrica: question.rubrica }
  }
  throw new Error('Selection type does not match question type')
}
