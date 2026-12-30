// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

// La compuerta real es enorme: acá solo importa su botón «Aprobar y mandar».
vi.mock('@/components/teacher-quiz-review', () => ({
  TeacherQuizReview: ({ quiz, onAprobarYMandar }: { quiz: unknown; onAprobarYMandar: (q: unknown) => void }) => (
    <button type="button" onClick={() => onAprobarYMandar(quiz)}>
      Aprobar y mandar
    </button>
  ),
}))
vi.mock('@/lib/tarea-docente', () => ({ tareaDesdeFila: (fila: unknown) => fila }))

import { AprobarDiagnostico } from './aprobar-diagnostico'
import { DIAGNOSTICO } from '@/lib/textos'

/** L59 (K11) · El 402 del plan vencido se dice como tal, no como «no se mandó». */
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function mandarCon(status: number, cuerpo: object) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init?: RequestInit) =>
      init?.method === 'POST' ? new Response(JSON.stringify(cuerpo), { status }) : new Response(JSON.stringify({ quiz: { id: 7, title: 'Tarea de Prueba' } }), { status: 200 }),
    ),
  )
  render(<AprobarDiagnostico quizId={7} diagnosticoId={12} titulo="Diagnóstico de Prueba" alAprobar={() => {}} />)
  fireEvent.click(screen.getByRole('button', { name: DIAGNOSTICO.aprobar.botonAria('Diagnóstico de Prueba') }))
  fireEvent.click(await screen.findByRole('button', { name: 'Aprobar y mandar' }))
  return (await screen.findByRole('alert')).textContent
}

describe('K11 · la pantalla del diagnóstico', () => {
  it('con el plan vencido muestra lo que dice el servidor', async () => {
    expect(await mandarCon(402, { error: 'Tu plan venció, texto de prueba.', codigo: 'planVencido' })).toBe('Tu plan venció, texto de prueba.')
  })
  it('con otra falla, el aviso de siempre', async () => {
    expect(await mandarCon(500, { error: 'detalle interno' })).toBe(DIAGNOSTICO.aprobar.noSeMando)
  })
})
