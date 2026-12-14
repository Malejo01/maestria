// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { CARGANDO } from '@/lib/textos'

vi.mock('@/components/teacher-quiz-review', () => ({
  TeacherQuizReview: () => <p>revisión cargada</p>,
}))

import { TeacherQuizReview } from './revision-perezosa'

describe('LS427 · la revisión de cuestionario se baja al abrirla', () => {
  it('mientras llega muestra un estado de carga con rol status, y después la revisión', async () => {
    render(<TeacherQuizReview quiz={{} as never} onClose={() => {}} onSaved={() => {}} />)
    expect(screen.getByRole('status').textContent).toBe(CARGANDO.pantalla)
    expect(await screen.findByText('revisión cargada')).toBeTruthy()
    expect(screen.queryByRole('status')).toBeNull()
  })
})
