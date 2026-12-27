// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { ResultsScreen } from './results-screen'
import { leerRechazos } from '@/lib/entregas-rechazadas'
import { useAppStore } from '@/lib/store'

/** EQC11.1 · Rechazada con los resultados a la vista: esta pantalla lo dice y Mis tareas no lo repite. Con la cola real. */
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated', data: { user: { role: 'ALUMNO' } } }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => '/aulas' }))
vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => 'u-ana' }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('ResultsScreen · EQC11.1', () => {
  it('no anota el aviso de lo que está mostrando', async () => {
    const pedidos = vi.fn(async (url: string) =>
      url === '/api/quiz/save-result' ? new Response('{"error":"Vencida"}', { status: 403 }) : new Response('{}'))
    vi.stubGlobal('fetch', pedidos)
    useAppStore.setState({
      currentQuiz: {
        ...useAppStore.getState().currentQuiz,
        startedAt: '2026-12-24T12:00:00Z',
        config: { subject: 'classroom-1', subjectName: 'Matemática', topics: [], mode: 'mixto', questionCount: 1, classroomId: 1, assignmentId: 7, quizTitle: 'Fracciones' },
        questions: [{ id: 'q1', topic: 't', topicName: 'T', type: 'multiple_choice', question: '¿?', options: ['a', 'b'], correctAnswer: 0, explanation: '' }],
        answers: [{ questionId: 'q1', topic: 't', topicName: 'T', type: 'multiple_choice', questionText: '¿?', options: ['a', 'b'], selectedAnswer: 0, correctAnswer: 0, isCorrect: true, explanation: '' }],
      },
    } as never)
    render(<ResultsScreen />)
    await screen.findByText(/Vencida/)
    expect(pedidos.mock.calls.some(([u]) => u === '/api/quiz/save-result')).toBe(true)
    expect(leerRechazos(localStorage, 'u-ana')).toEqual([])
  })
})
