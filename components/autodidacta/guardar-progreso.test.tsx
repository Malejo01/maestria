// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

const signIn = vi.hoisted(() => vi.fn())
vi.mock('next-auth/react', () => ({ signIn }))

import { GuardarProgreso } from './guardar-progreso'

afterEach(() => {
  cleanup()
  signIn.mockReset()
})

describe('GuardarProgreso', () => {
  it('invita a guardar con Google y entra con vuelta a /aulas (ahí se traspasa el progreso)', () => {
    render(<GuardarProgreso />)
    expect(screen.getByRole('heading', { name: 'Guardá tu progreso con Google' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Guardar con Google' }))
    expect(signIn).toHaveBeenCalledWith('google', { callbackUrl: '/aulas' })
  })

  it('se puede cerrar', () => {
    render(<GuardarProgreso />)
    fireEvent.click(screen.getByRole('button', { name: 'Ahora no' }))
    expect(screen.queryByRole('heading', { name: 'Guardá tu progreso con Google' })).toBeNull()
  })
})
