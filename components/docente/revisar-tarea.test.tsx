// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { RevisarTarea } from './revisar-tarea'
import { esperarQueSeAsiente, responderConError, simularSesionVencida } from '@/tests/ayudas/sesion-vencida'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/components/teacher-quiz-review', () => ({ TeacherQuizReview: () => null }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('RevisarTarea · LS95c · sesión vencida', () => {
  it('un 500 muestra «Reintentar» (control)', async () => {
    responderConError(500, { error: 'Se cayó' })
    render(<RevisarTarea quizId={7} volver="/teacher" />)
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })

  it('un 401 sesion_vencida no pinta CargaFallida ni «Tu sesión venció»: ya lo dice la franja global', async () => {
    const avisada = simularSesionVencida()
    render(<RevisarTarea quizId={7} volver="/teacher" />)
    await esperarQueSeAsiente(avisada)
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
    expect(screen.queryByText(/Tu sesión venció/)).toBeNull()
    expect(screen.getByRole('status')).toBeTruthy()
  })
})
