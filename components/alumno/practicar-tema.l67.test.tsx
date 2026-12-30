// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, it, vi } from 'vitest'
import { cuerpoMandado, esperarEnElPedido, pedidoAlModelo } from '@/tests/ayudas/contrato-ia'

vi.mock('@/lib/store', () => ({ useAppStore: (sel: (s: unknown) => unknown) => sel({ startQuiz: vi.fn(), setActiveView: vi.fn(), getUsedQuestionIds: () => [] }) }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))

import { PracticarTema } from './practicar-tema'
import type { StudentClassroom } from '@/lib/types'

const grupo = { id: 3, subjectName: 'Geometría analítica', nivel: 'Secundario', grado: '4to Año', teacherProgramId: 7, units: [], assignments: [] } as unknown as StudentClassroom

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('L67-2 · «Practicar [tema]»', () => {
  it('la materia, el tema, el año y el nivel llegan al modelo', async () => {
    const f = vi.fn(async (..._: unknown[]) => new Response('{"questions":[]}'))
    vi.stubGlobal('fetch', f)
    render(<PracticarTema classroom={grupo} tema={{ id: 't1', name: 'La parábola' }} />)
    fireEvent.click(screen.getByRole('button'))
    await waitFor(() => screen.getByRole('button'))
    await waitFor(() => cuerpoMandado(f, '/api/generate-quiz'))
    esperarEnElPedido(await pedidoAlModelo('/api/generate-quiz', cuerpoMandado(f, '/api/generate-quiz')), 'Geometría analítica', 'La parábola', '4º Año', 'Secundario')
  })
})
