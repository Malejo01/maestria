import { RespuestaDibujada } from '@/components/respuesta-dibujada'
import { respuestaEnPartes, respuestaEnTexto } from '@/lib/tipos-moodle'
import type { Answer } from '@/lib/types'
import { TEXTOS_SUELTOS } from '@/lib/textos'
import { respuestaCorrectaNumerica, respuestaEscrita } from '@/lib/numeros'

/** La respuesta por piezas: juntas son `answerRecapLine`; para dibujarla, `RespuestaDibujada`. */
export function answerRecapParts(answer: Answer, which: 'selected' | 'correct'): string[] {
  if (answer.type === 'short_answer' && which === 'correct') return answer.acceptedAnswers.flatMap((a, i) => (i ? [' / ', a] : [a]))
  return respuestaEnPartes(answer, which) ?? [formatValue(answer, which)]
}

function formatValue(answer: Answer, which: 'selected' | 'correct'): string {
  switch (answer.type) {
    case 'multiple_choice': {
      const index = which === 'selected' ? answer.selectedAnswer : answer.correctAnswer
      return `${String.fromCharCode(65 + index)}) ${answer.options[index] ?? ''}`
    }
    case 'true_false': {
      const value = which === 'selected' ? answer.selectedAnswer : answer.correctAnswer
      return value ? 'Verdadero' : 'Falso'
    }
    case 'numeric': {
      if (which === 'selected') return respuestaEscrita(answer.selectedValue, answer.selectedText)
      return respuestaCorrectaNumerica({ correctAnswer: answer.correctAnswer, fraccion: answer.fraccion, forma: answer.forma, question: answer.questionText })
    }
    case 'short_answer':
      return which === 'selected' ? answer.selectedText : answer.acceptedAnswers.join(' / ')
    default:
      // Ronda T · F2 a F7: los tipos como en Moodle.
      return respuestaEnTexto(answer, which) ?? ''
  }
}

/** "Tu respuesta" vs "Respuesta correcta" recap, rendered the same way regardless of question type. */
export function AnswerRecap({ answer }: { answer: Answer }) {
  return (
    <div className="grid gap-2.5 grid-cols-1 sm:grid-cols-2 w-full min-w-0 max-w-full">
      <div className="p-3.5 rounded-lg bg-flojo/10 border border-flojo/25 space-y-1 min-w-0 max-w-full overflow-hidden break-words">
        <span className="nota font-bold text-texto uppercase tracking-wider block">{TEXTOS_SUELTOS.tuRespuesta}</span>
        <div className="cuerpo-s font-medium text-texto break-words min-w-0 overflow-hidden">
          <RespuestaDibujada partes={answerRecapParts(answer, 'selected')} />
        </div>
      </div>
      <div className="p-3.5 rounded-lg bg-logrado/10 border border-logrado/25 space-y-1 min-w-0 max-w-full overflow-hidden break-words">
        <span className="nota font-bold text-texto uppercase tracking-wider block">{TEXTOS_SUELTOS.respuestaCorrecta}</span>
        <div className="cuerpo-s font-medium text-texto break-words min-w-0 overflow-hidden">
          <RespuestaDibujada partes={answerRecapParts(answer, 'correct')} />
        </div>
      </div>
    </div>
  )
}

/** Compact single-line variant used in results-screen's correct/incorrect answer lists. */
export function answerRecapLine(answer: Answer, which: 'selected' | 'correct'): string {
  return formatValue(answer, which)
}
