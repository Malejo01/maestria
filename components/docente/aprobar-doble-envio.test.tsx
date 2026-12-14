// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

// La compuerta real (TeacherQuizReview) es enorme: acá solo importa su botón «Aprobar todas y mandar».
vi.mock('@/components/teacher-quiz-review', () => ({
  TeacherQuizReview: ({ quiz, onAprobarYMandar }: { quiz: unknown; onAprobarYMandar: (q: unknown) => void }) => (
    <button type="button" onClick={() => onAprobarYMandar(quiz)}>
      Aprobar todas y mandar
    </button>
  ),
}))
vi.mock('@/lib/tarea-docente', () => ({ tareaDesdeFila: (fila: unknown) => fila }))

import { AprobarPractica } from './reparto/aprobar-practica'
import { AprobarDiagnostico } from './grupo/aprobar-diagnostico'
import { DIAGNOSTICO, REPARTO } from '@/lib/textos'

/** LS371 · «Aprobar todas y mandar» no manda dos veces al darle dos clics seguidos. */
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function servidor() {
  const f = vi.fn(async (_url: string, init?: RequestInit) =>
    init?.method === 'POST' ? new Response(JSON.stringify({ ok: true }), { status: 200 }) : new Response(JSON.stringify({ quiz: { id: 7, title: 'Tarea de Prueba' } }), { status: 200 }),
  )
  vi.stubGlobal('fetch', f)
  return f
}
const posts = (f: ReturnType<typeof servidor>) => f.mock.calls.filter(([, i]) => (i as RequestInit | undefined)?.method === 'POST')

describe('aprobar y mandar · doble clic', () => {
  it('una práctica del reparto: un solo POST', async () => {
    const f = servidor()
    const alAprobar = vi.fn()
    render(<AprobarPractica grupoId={3} repartoId={41} practicaId={9} quizId={7} unidad="Unidad 1" alAprobar={alAprobar} />)
    fireEvent.click(screen.getByRole('button', { name: REPARTO.revisar.aprobarAria('Unidad 1') }))
    const boton = await screen.findByRole('button', { name: 'Aprobar todas y mandar' })
    fireEvent.click(boton)
    fireEvent.click(boton)
    await waitFor(() => expect(alAprobar).toHaveBeenCalled())
    expect(posts(f)).toHaveLength(1)
  })

  it('un diagnóstico: un solo POST', async () => {
    const f = servidor()
    const alAprobar = vi.fn()
    render(<AprobarDiagnostico quizId={7} diagnosticoId={12} titulo="Diagnóstico de Prueba" alAprobar={alAprobar} />)
    fireEvent.click(screen.getByRole('button', { name: DIAGNOSTICO.aprobar.botonAria('Diagnóstico de Prueba') }))
    const boton = await screen.findByRole('button', { name: 'Aprobar todas y mandar' })
    fireEvent.click(boton)
    fireEvent.click(boton)
    await waitFor(() => expect(alAprobar).toHaveBeenCalled())
    expect(posts(f)).toHaveLength(1)
  })
})
