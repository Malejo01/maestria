// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/** EQB20.1 · «Los alumnos de esta práctica ya no están…» según la modalidad que provee la página del grupo. */
vi.mock('@/components/docente/revision-perezosa', () => ({
  TeacherQuizReview: ({ onAprobarYMandar }: { onAprobarYMandar: (t: unknown) => void }) => (
    <button type="button" onClick={() => onAprobarYMandar({})}>
      mandar
    </button>
  ),
}))
vi.mock('@/lib/tarea-docente', () => ({ tareaDesdeFila: () => ({}) }))

import { AprobarPractica } from './aprobar-practica'
import { TextoSinAlumnosDelReparto, textoSinAlumnosDelReparto } from './texto-sin-alumnos'
import { REPARTO, vocabularioDe } from '@/lib/textos'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('EQB20.1 · práctica sin alumnos', () => {
  it.each([
    [null, 'Los alumnos de esta práctica ya no están en el grupo.'],
    ['curso', 'Los alumnos de esta práctica ya no están en el curso.'],
    ['particular', 'Los alumnos de esta práctica ya no están en la materia.'],
  ] as const)('%s', async (modalidad, esperado) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) =>
        init?.method === 'POST'
          ? new Response(JSON.stringify({ error: REPARTO.errores.sinAlumnos }), { status: 409 })
          : new Response(JSON.stringify({ quiz: {} }), { status: 200 }),
      ),
    )
    render(
      <TextoSinAlumnosDelReparto.Provider value={textoSinAlumnosDelReparto(modalidad === 'particular', vocabularioDe(modalidad))}>
        <AprobarPractica grupoId={3} repartoId={41} practicaId={1} quizId={51} unidad="Unidad 1" alAprobar={() => {}} />
      </TextoSinAlumnosDelReparto.Provider>,
    )
    fireEvent.click(screen.getByRole('button', { name: REPARTO.revisar.aprobarAria('Unidad 1') }))
    fireEvent.click(await screen.findByRole('button', { name: 'mandar' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(esperado))
  })
})
