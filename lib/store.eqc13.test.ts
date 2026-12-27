import { beforeEach, describe, expect, it } from 'vitest'
import { useAppStore } from '@/lib/store'
import type { Answer, Question, QuizConfig } from '@/lib/types'

/** EQC1.3 · Lo que un cuestionario terminado deja en «A reforzar»: con el nombre de la materia, y solo los errores confirmados. */
const respuesta = (id: string, topic: string, extra: Partial<Answer>): Answer =>
  ({ type: 'short_answer', questionId: id, topic, topicName: `Tema ${topic}`, questionText: '¿?', isCorrect: false, explanation: '', ...extra }) as unknown as Answer

const config = { subject: 'classroom-12', subjectName: 'Matemática', nivel: 'Secundario', grado: '2do Año', topics: [], mode: 'mixto', questionCount: 3, assignmentId: 5, correccionEnServidor: true } as unknown as QuizConfig

beforeEach(() => {
  useAppStore.setState((s) => ({ userProgress: { ...s.userProgress, weakPoints: [] } }))
  const answers = [
    respuesta('a', 't1', { isCorrect: false }),
    respuesta('b', 't2', { gradingStatus: 'ungraded' }),
    respuesta('c', 't3', { isCorrect: true }),
  ]
  useAppStore.setState((s) => ({ currentQuiz: { ...s.currentQuiz, config, answers, questions: answers.map((a) => ({ id: a.questionId })) as unknown as Question[], startedAt: '2026-12-26T12:00:00.000Z' } }))
})

describe('finishQuiz · A reforzar (EQC1.3)', () => {
  it('guarda el nombre de la materia, no el id interno del grupo, con su nivel y su año', () => {
    useAppStore.getState().finishQuiz()
    expect(useAppStore.getState().userProgress.weakPoints).toEqual([expect.objectContaining({ topic: 't1', subject: 'Matemática', nivel: 'Secundario', grado: '2do Año' })])
  })

  it('suma una vez el error, la racha se corta y la vista previa no mueve nada', () => {
    useAppStore.getState().setStreak(4)
    useAppStore.setState((s) => ({ currentQuiz: { ...s.currentQuiz, config: { ...config, previewOnly: true } } }))
    useAppStore.getState().finishQuiz()
    expect(useAppStore.getState().userProgress).toMatchObject({ streak: 4, weakPoints: [] })
    useAppStore.setState((s) => ({ currentQuiz: { ...s.currentQuiz, config } }))
    useAppStore.getState().finishQuiz()
    expect(useAppStore.getState().userProgress).toMatchObject({ streak: 0, weakPoints: [{ topic: 't1', count: 1 }] })
  })

  it('un error guardado antes con el id interno pasa a tener la materia', () => {
    useAppStore.getState().addWeakPoint('t1', 'Tema t1', 'classroom-12')
    useAppStore.getState().finishQuiz()
    expect(useAppStore.getState().userProgress.weakPoints).toEqual([expect.objectContaining({ topic: 't1', subject: 'Matemática', count: 2 })])
  })

  it('el repaso general no inventa una materia', () => {
    useAppStore.setState((s) => ({ currentQuiz: { ...s.currentQuiz, config: { ...config, subject: 'repaso', subjectName: 'Repaso del día' } } }))
    useAppStore.getState().finishQuiz()
    expect(useAppStore.getState().userProgress.weakPoints).toEqual([])
  })

  it('una respuesta sin corregir no es un error', () => {
    useAppStore.getState().finishQuiz()
    expect(useAppStore.getState().userProgress.weakPoints.map((w) => w.topic)).not.toContain('t2')
  })
})
