// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { Caparazon } from './caparazon'
import { NAVEGACION } from '@/lib/textos'

const ruta = vi.hoisted(() => ({ pathname: '/aulas', consulta: '' }))
vi.mock('next/navigation', () => ({
  usePathname: () => ruta.pathname,
  useSearchParams: () => new URLSearchParams(ruta.consulta),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))
vi.mock('next-auth/react', () => ({ signIn: vi.fn(), signOut: vi.fn(), useSession: () => ({ data: null, status: 'unauthenticated' }) }))

afterEach(() => {
  cleanup()
  ruta.pathname = '/aulas'
  ruta.consulta = ''
})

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

describe('Caparazon — un solo «Agregar alumno» por pantalla (AQ2)', () => {
  const docente = { nombre: 'Mónica', email: null, rol: 'DOCENTE' as const, esInvitado: false, esAdmin: false, modalidad: 'particular' as const }
  const botonDeLaBarra = () => document.querySelector('header a[data-recorrido="alumno"]') as HTMLElement

  it('en «Hoy», a 390 px el «+ Alumno» de la barra se oculta: ya están los accesos grandes', () => {
    ruta.pathname = '/teacher'
    render(<Caparazon quien={docente}><p>x</p></Caparazon>)
    expect(botonDeLaBarra().className).toContain('max-sm:hidden')
  })

  it('en las otras secciones sigue a mano', () => {
    ruta.pathname = '/teacher'
    ruta.consulta = 'seccion=tareas'
    render(<Caparazon quien={docente}><p>x</p></Caparazon>)
    expect(botonDeLaBarra().className).not.toContain('max-sm:hidden')
  })
})
