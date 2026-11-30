// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { Caparazon } from './caparazon'
import { NAVEGACION } from '@/lib/textos'

vi.mock('next/navigation', () => ({
  usePathname: () => '/aulas',
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))
vi.mock('next-auth/react', () => ({ signIn: vi.fn(), signOut: vi.fn(), useSession: () => ({ data: null, status: 'unauthenticated' }) }))

afterEach(cleanup)

describe('Caparazon — «Saltar al contenido» (AG)', () => {
  it('es lo primero que se enfoca y lleva al contenido principal', () => {
    render(
      <Caparazon quien={null}>
        <p>contenido</p>
      </Caparazon>,
    )
    const salto = screen.getByRole('link', { name: NAVEGACION.saltar })
    expect(salto.getAttribute('href')).toBe('#contenido')
    const enfocables = Array.from(document.querySelectorAll<HTMLElement>('a[href], button, [tabindex="0"]'))
    expect(enfocables[0]).toBe(salto)
    const principal = document.getElementById('contenido')
    expect(principal?.tagName).toBe('MAIN')
    expect(principal?.contains(screen.getByText('contenido'))).toBe(true)
  })
})
