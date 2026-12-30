// @vitest-environment jsdom
/** L70-3 · Al cerrar con la X, el foco no se pierde: va al título de la página. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

vi.mock('next-auth/react', () => ({ signIn: vi.fn(), getProviders: async () => ({}), useSession: () => ({ data: null }) }))

import { GuardarProgreso } from './guardar-progreso'
import { PORTAL_MATERIA as T } from '@/lib/textos'

afterEach(cleanup)

describe('GuardarProgreso · foco al cerrar', () => {
  it('pasa al h1', () => {
    render(
      <>
        <h1>Materia (ficticia)</h1>
        <GuardarProgreso />
      </>,
    )
    fireEvent.click(screen.getByRole('button', { name: T.guardarCerrar }))
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(document.activeElement).toBe(h1)
    expect(h1.getAttribute('tabindex')).toBe('-1')
  })
})
