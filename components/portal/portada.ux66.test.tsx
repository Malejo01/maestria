// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { Portada } from './portada'
import { PEDIR_MATERIA, PORTAL, PORTAL_VUELTA } from '@/lib/textos'

/** ux66 (L62) · Al volver al portal, «Seguir» es lo principal y «Guardar con Google» lo secundario; los años se dicen igual. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ signIn: vi.fn(), getProviders: async () => ({ google: {} }) }))

afterEach(cleanup)

const portal = { id: 1, slug: 'instituto-demo', nombre: 'Instituto Demo', descripcion: '', carreras: [], materias: 0 } as never

describe('volver al portal', () => {
  it('un solo «Seguir» principal (el de la última) y «Guardar con Google» secundario', () => {
    const { container } = render(<Portada portal={portal} quien={{ nombre: 'Ana', esInvitado: true }} empezadas={[{ id: 7, nombre: 'Álgebra' }, { id: 8, nombre: 'Análisis' }]} />)
    const principales = container.querySelectorAll('a [data-principal]')
    expect(principales).toHaveLength(1)
    expect(principales[0].className).toContain('bg-accion')
    expect(principales[0].closest('a')!.getAttribute('href')).toBe('/autodidacta/7')
    expect(principales[0].textContent).toBe(PORTAL.portada.seguir)
    const google = screen.getByRole('button', { name: PORTAL_VUELTA.boton })
    expect(google.className).toContain('border-borde-control')
    expect(google.className.split(' ')).not.toContain('bg-accion')
  })
})

describe('los años', () => {
  it.each([1, 2, 3, 4, 5])('%i: igual en la portada y en «Pedí tu materia»', (n) => {
    expect(PEDIR_MATERIA.anioDe(n)).toBe(PORTAL.portada.anio(n))
  })
  it('1.er y 3.er', () => {
    expect([1, 2, 3].map(PEDIR_MATERIA.anioDe)).toEqual(['1.er año', '2.º año', '3.er año'])
  })
})
