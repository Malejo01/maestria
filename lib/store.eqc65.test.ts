import { beforeEach, describe, expect, it, vi } from 'vitest'

/** EQC6.5 · Cada tema de «A reforzar» que guarda el aparato es de alguien: nadie suma, resta ni saca el de otra persona. */
const m = vi.hoisted(() => ({ viendo: 'ana' as string | null }))
vi.mock('@/lib/viewer-cliente', () => ({ viewerIdConocido: () => m.viendo, obtenerViewerId: async () => m.viendo }))

import { useAppStore } from '@/lib/store'
import type { Answer, Question, QuizConfig } from '@/lib/types'

const temas = () => useAppStore.getState().userProgress.weakPoints.map((w) => [w.duenio, w.topic, w.count])
const sumar = (topic: string, duenio?: string) => useAppStore.getState().addWeakPoint(topic, `Tema ${topic}`, 'Matemática', undefined, undefined, undefined, duenio)

beforeEach(() => {
  m.viendo = 'ana'
  useAppStore.getState().vaciarWeakPoints()
})

describe('EQC6.5 · el dueño de cada tema', () => {
  it('se marca con quien está y agrupa por tema y dueño', () => {
    sumar('t1')
    sumar('t1')
    m.viendo = 'beto'
    sumar('t1')
    expect(temas()).toEqual([['ana', 't1', 2], ['beto', 't1', 1]])
  })

  it('el de la pantalla manda sobre quien está ahora (pestaña de antes)', () => {
    m.viendo = 'beto'
    const answers = [{ type: 'short_answer', questionId: 'a', topic: 't1', topicName: 'T', questionText: '¿?', isCorrect: false, explanation: '' } as unknown as Answer]
    const config = { subject: 'mat', subjectName: 'Matemática', topics: [], mode: 'mixto', questionCount: 1, assignmentId: 5, duenio: 'ana' } as unknown as QuizConfig
    useAppStore.setState((s) => ({ currentQuiz: { ...s.currentQuiz, config, answers, questions: [{ id: 'a' }] as unknown as Question[], startedAt: '2026-12-26T12:00:00.000Z' } }))
    useAppStore.getState().finishQuiz()
    expect(temas()).toEqual([['ana', 't1', 1]])
  })

  it('restar y sacar tocan solo lo propio (y lo viejo sin dueño)', () => {
    sumar('t1', 'ana')
    sumar('t1', 'beto')
    sumar('t1', 'beto')
    useAppStore.getState().restarWeakPoint('t1', 'beto')
    expect(temas()).toEqual([['ana', 't1', 1], ['beto', 't1', 1]])
    m.viendo = 'beto'
    useAppStore.getState().removeWeakPoint('t1')
    expect(temas()).toEqual([['ana', 't1', 1]])
    useAppStore.getState().removeWeakPoint('Tema t1', 'ana')
    expect(temas()).toEqual([])
  })

  it('quita solo lo enviado y recuerda a quién no hay que volver a mandarle', () => {
    sumar('t1', 'ana')
    sumar('t1', 'beto')
    sumar('t2', 'ana')
    useAppStore.getState().marcarDebilesAjenos([{ topic: 't1', duenio: 'ana' }], 'beto')
    useAppStore.getState().marcarDebilesAjenos([{ topic: 't1', duenio: 'ana' }], 'beto')
    useAppStore.getState().quitarDebiles([{ topic: 't1', duenio: 'beto' }])
    expect(temas()).toEqual([['ana', 't1', 1], ['ana', 't2', 1]])
    expect(useAppStore.getState().userProgress.weakPoints.map((w) => w.noEsDe)).toEqual([['beto'], undefined])
  })
})
