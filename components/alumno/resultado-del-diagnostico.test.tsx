// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

const { startQuiz, setActiveView, toast } = vi.hoisted(() => ({ startQuiz: vi.fn(), setActiveView: vi.fn(), toast: vi.fn() }))
vi.mock('@/lib/store', () => ({
  useAppStore: (sel: (s: unknown) => unknown) => sel({ startQuiz, setActiveView, getUsedQuestionIds: () => [] }),
}))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }))

import { ResultadoDelDiagnostico } from './resultado-del-diagnostico'
import { RESULTADO_DEL_DIAGNOSTICO as T } from '@/lib/textos'
import type { StudentClassroom } from '@/lib/types'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'

const grupo = { id: 3, subjectName: 'Matemática', nivel: 'Secundario', grado: '4to Año', teacherProgramId: 7, units: [], assignments: [] } as unknown as StudentClassroom
const pregunta = { id: 'g1', question: '¿x?', type: 'multiple_choice', options: ['1', '2'], correctAnswer: 0 }

const cerrado = {
  cerrado: true,
  bien: [{ temaId: 't1', nombre: 'Fracciones' }],
  aReforzar: [{ temaId: 't2', nombre: 'Ecuaciones' }, { temaId: 't3', nombre: 'Potencias' }],
  practicables: [{ id: 't2', name: 'Ecuaciones' }, { id: 't3', name: 'Potencias' }],
}

beforeEach(() => vi.clearAllMocks())
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('AO2 · ResultadoDelDiagnostico', () => {
  it('abierto: no dibuja nada', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ cerrado: false }), { status: 200 }))
    vi.stubGlobal('fetch', f)
    const { container } = render(<ResultadoDelDiagnostico asignacionId={5} classroom={grupo} />)
    await waitFor(() => expect(f).toHaveBeenCalled())
    // Se vacían las promesas pendientes: comprueba que NO se dibuja nada.
    await vaciarPromesas()
    expect(container.innerHTML).toBe('')
  })

  it('cerrado: temas bien y a reforzar con su palabra, sin nota ni porcentaje', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(cerrado), { status: 200 })))
    const { container } = render(<ResultadoDelDiagnostico asignacionId={5} classroom={grupo} />)
    await screen.findByText('Fracciones')
    expect(screen.getByText('Ecuaciones')).toBeTruthy()
    expect(screen.getAllByText(T.marcaReforzar)).toHaveLength(2)
    expect(screen.getAllByText(T.marcaBien)).toHaveLength(1)
    expect(container.textContent).not.toMatch(/%|\d+ de \d+|puntaje/i)
  })

  it('«Practicar lo que me falta» genera una vez con los temas a reforzar y empieza la práctica', async () => {
    const f = vi.fn(async (url: string) =>
      url.includes('/resultado')
        ? new Response(JSON.stringify(cerrado), { status: 200 })
        : new Response(JSON.stringify({ questions: [pregunta, pregunta] }), { status: 200 }),
    )
    vi.stubGlobal('fetch', f)
    render(<ResultadoDelDiagnostico asignacionId={5} classroom={grupo} />)
    fireEvent.click(await screen.findByRole('button', { name: T.practicar }))
    await waitFor(() => expect(startQuiz).toHaveBeenCalledTimes(1))
    const generar = f.mock.calls.find((c) => String(c[0]).includes('generate-quiz')) as unknown as [string, RequestInit]
    const cuerpo = JSON.parse(generar[1].body as string)
    expect(cuerpo).toMatchObject({ origen: 'practica-grupo', teacherProgramId: 7, topics: cerrado.practicables })
    expect(setActiveView).toHaveBeenCalledWith('quiz')
  })

  it('sin temas practicables no hay botón', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ...cerrado, aReforzar: [], practicables: [] }), { status: 200 })))
    render(<ResultadoDelDiagnostico asignacionId={5} classroom={grupo} />)
    await screen.findByText('Fracciones')
    expect(screen.queryByRole('button')).toBeNull()
  })
})
