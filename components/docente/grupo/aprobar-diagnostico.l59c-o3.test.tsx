// @vitest-environment jsdom
/** L59 · O3: el aviso de los que quedaron fuera del cupo al aprobar un diagnóstico. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DIAGNOSTICO, FUERA_DEL_CUPO } from '@/lib/textos'

const toast = vi.hoisted(() => vi.fn())
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }))
vi.mock('@/components/teacher-quiz-review', () => ({
  TeacherQuizReview: ({ quiz, onAprobarYMandar }: { quiz: unknown; onAprobarYMandar: (q: unknown) => void }) => (
    <button type="button" onClick={() => onAprobarYMandar(quiz)}>
      Aprobar y mandar
    </button>
  ),
}))
vi.mock('@/lib/tarea-docente', () => ({ tareaDesdeFila: (fila: unknown) => fila }))

import { AprobarDiagnostico } from './aprobar-diagnostico'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

async function mandarCon(respuesta: object) {
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => new Response(JSON.stringify(init?.method === 'POST' ? respuesta : { quiz: { id: 7, title: 'T' } }), { status: 200 })))
  const alAprobar = vi.fn()
  render(<AprobarDiagnostico quizId={7} diagnosticoId={12} titulo="D" alAprobar={alAprobar} />)
  fireEvent.click(screen.getByRole('button', { name: DIAGNOSTICO.aprobar.botonAria('D') }))
  fireEvent.click(await screen.findByRole('button', { name: 'Aprobar y mandar' }))
  await waitFor(() => expect(alAprobar).toHaveBeenCalled())
}

describe('O3 · aviso al aprobar un diagnóstico', () => {
  it('con gente afuera, lo dice', async () => {
    await mandarCon({ ok: true, fueraDelCupo: 2 })
    expect(toast).toHaveBeenCalledWith({ description: FUERA_DEL_CUPO.aviso(2) })
  })

  it('sin nadie afuera, no', async () => {
    await mandarCon({ ok: true })
    expect(toast).not.toHaveBeenCalled()
  })
})
