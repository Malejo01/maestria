// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'

/** EQC15.4 · El generador de /practicar ofrece la práctica a medias ANTES de pedir otra. */
const startQuiz = vi.hoisted(() => vi.fn())
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/lib/store', () => ({ useAppStore: () => ({ startQuiz, startQuizPreview: vi.fn(), retomarQuiz: vi.fn(), finishQuiz: vi.fn(), setActiveView: vi.fn(), currentQuiz: { config: null } }) }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => 'guest_ana' }))
vi.mock('@/lib/viewer-cliente', () => ({ viewerIdConocido: () => 'guest_ana', obtenerViewerId: async () => 'guest_ana' }))
vi.mock('@/components/curriculum-selector', () => ({
  CurriculumSelector: (p: { onStartQuiz: (s: unknown) => void }) => (
    <button onClick={() => p.onStartQuiz({ materia: 'Historia', nivel: 'Secundario', grado: '1', selectedTopics: [{ id: 't', name: 'T', eje: 'E' }], mode: 'practico', questionCount: 1, difficulty: 'intermedio', questionTypes: [] })}>generar</button>
  ),
}))
vi.mock('@/components/loading-screen', () => ({ LoadingScreen: () => null }))

import { PracticarCliente } from './practicar-cliente'
import { armarBorrador, guardarBorrador } from '@/lib/borrador-cuestionario'
import { CUESTIONARIO_EMPEZADO as E } from '@/lib/textos'
import type { Answer, Question, QuizConfig } from '@/lib/types'

const p = { id: 'q1', type: 'multiple_choice', topic: 't', topicName: 'T', question: 'La vieja', explanation: '', options: ['a', 'b'], correctAnswer: 0 } as unknown as Question
const aMedias = () => {
  const respuesta = { type: 'multiple_choice', questionId: 'q1', questionText: 'La vieja', options: ['a', 'b'], selectedAnswer: 0, correctAnswer: 0, isCorrect: true, topic: 't', topicName: 'T' } as unknown as Answer
  const config = { subject: 'Matemática', subjectName: 'Matemática', topics: [], mode: 'practico', questionCount: 2 } as unknown as QuizConfig
  guardarBorrador(window.localStorage, 'guest_ana', armarBorrador({ config, questions: [p, { ...p, id: 'q2' }], answers: [respuesta], currentIndex: 1, startedAt: null }, { ahora: new Date() })!)
}
const click = (name: string) => act(async () => void fireEvent.click(screen.getByRole('button', { name })))
const generaciones = () => vi.mocked(fetch).mock.calls.filter(([url]) => url === '/api/generate-quiz').length

beforeEach(() => {
  window.localStorage.clear()
  startQuiz.mockReset()
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ questions: [p] }))))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('/practicar · generar otra con una práctica a medias', () => {
  const abrir = async () => {
    render(<PracticarCliente inicial={{ classrooms: [], autodidactaDisponible: false }} />)
    // La que quedó a medias apareció después de entrar (se generó, se respondió y se cerró la capa).
    aMedias()
    await click('generar')
  }

  it('ofrece la vieja sin pedir nada, y una sola vez', async () => {
    await abrir()
    expect(screen.getAllByTestId('retomar-cuestionario')).toHaveLength(1)
    expect(generaciones()).toBe(0)
  })

  it('«Salir» cierra y no queda otro aviso detrás', async () => {
    await abrir()
    await click(E.salir)
    expect(screen.queryByTestId('retomar-cuestionario')).toBeNull()
    expect(generaciones()).toBe(0)
  })

  it('«Empezar de nuevo» genera la elegida', async () => {
    await abrir()
    await click(E.empezarDeNuevo)
    await click(E.confirmar.si)
    expect(generaciones()).toBe(1)
    expect(startQuiz).toHaveBeenCalledTimes(1)
  })
})
