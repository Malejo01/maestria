// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'

const montado = vi.fn()
vi.mock('./quiz-mode-dialog', () => ({
  QuizModeDialog: ({ open }: { open: boolean }) => {
    montado(open)
    return open ? <p>diálogo de modos</p> : null
  },
}))

import { QuizModeDialog } from './quiz-mode-dialog-perezoso'
import { dejarPasar } from '@/tests/lib/turnos'

const base = { onOpenChange: () => {}, onSelectMode: () => {}, rol: 'alumno' as const }

describe('QuizModeDialog perezoso (LS470)', () => {
  afterEach(() => {
    cleanup()
    montado.mockClear()
  })

  it('no baja ni monta el diálogo mientras nadie lo abre', async () => {
    render(<QuizModeDialog {...base} open={false} />)
    await dejarPasar(30)
    expect(montado).not.toHaveBeenCalled()
  })

  it('al abrirlo muestra un estado de carga accesible y después el diálogo', async () => {
    const { rerender } = render(<QuizModeDialog {...base} open={false} />)
    rerender(<QuizModeDialog {...base} open />)
    expect(screen.getByRole('status')).toBeTruthy()
    await waitFor(() => expect(screen.getByText('diálogo de modos')).toBeTruthy())
  })

  it('una vez abierto sigue montado al cerrarse (animación de cierre y foco)', async () => {
    const { rerender } = render(<QuizModeDialog {...base} open />)
    await waitFor(() => expect(screen.getByText('diálogo de modos')).toBeTruthy())
    montado.mockClear()
    rerender(<QuizModeDialog {...base} open={false} />)
    await waitFor(() => expect(montado).toHaveBeenCalledWith(false))
  })
})
