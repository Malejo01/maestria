// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QuizModeDialog } from './quiz-mode-dialog'

afterEach(cleanup)

const dialogo = (props: Partial<Parameters<typeof QuizModeDialog>[0]>) => render(<QuizModeDialog open onOpenChange={() => {}} onSelectMode={() => {}} rol="docente" {...props} />)

describe('QuizModeDialog · L59 (K17): selector de dificultad', () => {
  it('con las tres opciones, marca la que llega y avisa el cambio', () => {
    const cambiar = vi.fn()
    dialogo({ dificultad: 'intermedio', onDificultadChange: cambiar })
    expect(screen.getByRole('button', { name: 'Intermedia' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: 'Básica' }).getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(screen.getByRole('button', { name: 'Avanzada' }))
    expect(cambiar).toHaveBeenCalledWith('avanzado')
  })

  it('sin quien la reciba (alumno, reintentos) no hay selector', () => {
    dialogo({})
    expect(screen.queryByRole('button', { name: 'Avanzada' })).toBeNull()
  })
})
