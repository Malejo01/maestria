// @vitest-environment jsdom
/** ux80-1 · En pantallas bajas (hasta 860 px de alto) el gráfico de la pregunta se achica. */
import { afterEach, describe, expect, it, vi } from 'vitest'
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
import { act, cleanup, render, screen } from '@testing-library/react'
import { QuizEngine } from './quiz-engine'
import { useAppStore } from '@/lib/store'
import type { Question, QuizConfig } from '@/lib/types'

const REGLA = '[@media(max-height:860px)]:max-w-[max(16rem,40dvh)]'
const config = { subject: 'eqa', subjectName: 'Matemática', topics: [{ id: 't1', name: 'T' }], mode: 'practico', questionCount: 1 } as unknown as QuizConfig
const montar = (extra: object) => {
  act(() => useAppStore.getState().startQuiz(config, [{ id: 'a', type: 'multiple_choice', topic: 't1', topicName: 'T', question: 'Pregunta', explanation: 'x', options: ['uno', 'dos'], correctAnswer: 0, ...extra } as Question]))
  render(<QuizEngine />)
  return screen.getByRole('main')
}

afterEach(() => {
  cleanup()
  act(() => useAppStore.getState().resetQuiz())
})

describe('QuizEngine · el gráfico en pantallas bajas', () => {
  it('con gráfico, lleva la regla', () => {
    expect(montar({ grafico: { expresiones: ['x'], dominio: [-3, 3] } }).querySelector('[data-grafico]')!.getAttribute('class')).toContain(REGLA)
  })
  it('sin gráfico, no hay gráfico ni regla', () => {
    const main = montar({})
    expect(main.querySelector('[data-grafico]')).toBeNull()
    expect(main.innerHTML).not.toContain('max-height:860px')
  })
})
