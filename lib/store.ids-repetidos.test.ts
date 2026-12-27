// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useAppStore } from './store'
import type { Answer, Question, QuizConfig } from './types'

/** EQC15.5 · «Repasar hoy» junta preguntas de varias tareas, y en cada una la numeración empieza en «q1». */
const p = (texto: string, id = 'q1') => ({ id, type: 'multiple_choice', topic: 't1', topicName: texto, question: texto, explanation: '', options: ['uno', 'dos'], correctAnswer: 0 }) as unknown as Question
const config = { subject: 'repaso-Matemática', subjectName: 'Matemática', topics: [], mode: 'mixto', questionCount: 2 } as unknown as QuizConfig
const responder = (i: number, selectedAnswer: number) => {
  const q = useAppStore.getState().currentQuiz.questions[i]
  useAppStore.getState().answerQuestion({ type: 'multiple_choice', questionId: q.id, questionText: q.question, options: ['uno', 'dos'], selectedAnswer, correctAnswer: 0, isCorrect: selectedAnswer === 0, topic: q.topic, topicName: q.topicName } as unknown as Answer)
}

afterEach(() => {
  useAppStore.getState().resetQuiz()
  vi.restoreAllMocks()
})

describe('EQC15.5 · dos preguntas con el mismo id', () => {
  it('quedan las dos respuestas, la nota cuenta las dos y el error va a «A reforzar»', () => {
    const aReforzar = vi.fn()
    useAppStore.setState({ addWeakPoint: aReforzar })
    useAppStore.getState().startQuiz(config, [p('Fracciones'), p('Potencias')])
    responder(0, 1)
    responder(1, 0)
    expect(useAppStore.getState().currentQuiz.answers.map((a) => a.questionText)).toEqual(['Fracciones', 'Potencias'])
    const r = useAppStore.getState().finishQuiz()
    expect(r.score).toBe(5)
    expect(r.incorrectAnswers).toHaveLength(1)
    expect(aReforzar).toHaveBeenCalledTimes(1)
  })

  it.each(['startQuizPreview', 'retomarQuiz'] as const)('%s también las separa, y sin repetidos no cambia ningún id', (accion) => {
    const abrir = (preguntas: Question[]) =>
      accion === 'retomarQuiz'
        ? useAppStore.getState().retomarQuiz({ config, questions: preguntas, answers: [], currentIndex: 0, startedAt: null })
        : useAppStore.getState().startQuizPreview(config, preguntas)
    const ids = () => useAppStore.getState().currentQuiz.questions.map((q) => q.id)
    abrir([p('a'), p('b'), p('c', 'q2')])
    expect(ids()).toEqual(['q1', 'q1-2', 'q2'])
    abrir([p('a'), p('b', 'q2')])
    expect(ids()).toEqual(['q1', 'q2'])
  })
})
