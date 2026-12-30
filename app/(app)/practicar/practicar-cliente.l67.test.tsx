// @vitest-environment jsdom
/** L67-2 · Lo elegido en «Practicar» llega al modelo. El selector se reemplaza por un botón que entrega una elección. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, it, vi } from 'vitest'
import { cuerpoMandado, esperarEnElPedido, pedidoAlModelo } from '@/tests/ayudas/contrato-ia'

vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/lib/store', () => ({ useAppStore: () => ({ startQuiz: vi.fn(), startQuizPreview: vi.fn() }) }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('@/components/antes-de-practicar', () => ({ useAntesDePracticar: () => ({ antes: (f: () => void) => f(), aviso: null }) }))
vi.mock('@/components/quiz-borrador', () => ({ BorradorDePractica: () => null }))
vi.mock('@/components/sistema/como-funciona', () => ({ ComoFunciona: () => null }))
const eleccion = {
  materia: 'Geometría analítica', nivel: 'Secundario', grado: '4to Año', difficulty: 'intermedio', mode: 'practico', questionCount: 5,
  selectedTopics: [{ id: 't1', name: 'La parábola', eje: 'Cónicas' }],
}
vi.mock('@/components/curriculum-selector', () => ({
  CurriculumSelector: ({ onStartQuiz }: { onStartQuiz: (s: unknown) => void }) => <button onClick={() => onStartQuiz(eleccion)}>generar</button>,
}))

import { PracticarCliente } from './practicar-cliente'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('L67-2 · «Practicar»', () => {
  it('la materia, el tema, el año y el nivel llegan al modelo', async () => {
    const f = vi.fn(async (..._: unknown[]) => new Response('{"questions":[]}'))
    vi.stubGlobal('fetch', f)
    render(<PracticarCliente />)
    fireEvent.click(screen.getByRole('button', { name: 'generar' }))
    await waitFor(() => cuerpoMandado(f, '/api/generate-quiz'))
    esperarEnElPedido(await pedidoAlModelo('/api/generate-quiz', cuerpoMandado(f, '/api/generate-quiz')), 'Geometría analítica', 'La parábola', '4º Año', 'Secundario')
  })
})
