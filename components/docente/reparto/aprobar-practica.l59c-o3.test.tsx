// @vitest-environment jsdom
/** L59 · O3: el aviso de los que quedaron fuera del cupo al aprobar una práctica del reparto. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FUERA_DEL_CUPO, REPARTO } from '@/lib/textos'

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

import { AprobarPractica } from './aprobar-practica'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

async function mandarCon(respuesta: object) {
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => new Response(JSON.stringify(init?.method === 'POST' ? respuesta : { quiz: { id: 7, title: 'T' } }), { status: 200 })))
  const alAprobar = vi.fn()
  render(<AprobarPractica grupoId={3} repartoId={41} practicaId={8} quizId={7} unidad="U" alAprobar={alAprobar} />)
  fireEvent.click(screen.getByRole('button', { name: REPARTO.revisar.aprobarAria('U') }))
  fireEvent.click(await screen.findByRole('button', { name: 'Aprobar y mandar' }))
  await waitFor(() => expect(alAprobar).toHaveBeenCalled())
}

describe('O3 · aviso al aprobar una práctica', () => {
  it('con gente afuera, lo dice', async () => {
    await mandarCon({ ok: true, fueraDelCupo: 1 })
    expect(toast).toHaveBeenCalledWith({ description: FUERA_DEL_CUPO.aviso(1) })
  })

  it('sin nadie afuera, no', async () => {
    await mandarCon({ ok: true })
    expect(toast).not.toHaveBeenCalled()
  })
})
