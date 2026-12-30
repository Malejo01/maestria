// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, it, vi } from 'vitest'
import { cuerpoMandado, esperarEnElPedido, pedidoAlModelo } from '@/tests/ayudas/contrato-ia'

vi.mock('@/lib/store', () => ({ useAppStore: (sel: (s: unknown) => unknown) => sel({ startQuiz: vi.fn(), setActiveView: vi.fn(), getUsedQuestionIds: () => [] }) }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))

import { ResultadoDelDiagnostico } from './resultado-del-diagnostico'
import { RESULTADO_DEL_DIAGNOSTICO as T } from '@/lib/textos'
import type { StudentClassroom } from '@/lib/types'

const grupo = { id: 3, subjectName: 'Geometría analítica', nivel: 'Secundario', grado: '4to Año', teacherProgramId: 7, units: [], assignments: [] } as unknown as StudentClassroom
const cerrado = { cerrado: true, bien: [], aReforzar: [{ temaId: 't2', nombre: 'La elipse' }], practicables: [{ id: 't2', name: 'La elipse' }] }

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('L67-2 · «Practicar lo que me falta»', () => {
  it('la materia, los temas a reforzar, el año y el nivel llegan al modelo', async () => {
    const f = vi.fn(async (url: unknown) => new Response(JSON.stringify(String(url).includes('/resultado') ? cerrado : { questions: [] })))
    vi.stubGlobal('fetch', f)
    render(<ResultadoDelDiagnostico asignacionId={5} classroom={grupo} />)
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(T.practicar, 'i') }))
    await waitFor(() => cuerpoMandado(f, '/api/generate-quiz'))
    esperarEnElPedido(await pedidoAlModelo('/api/generate-quiz', cuerpoMandado(f, '/api/generate-quiz')), 'Geometría analítica', 'La elipse', '4º Año', 'Secundario')
  })
})
