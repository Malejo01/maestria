// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { Portada } from './portada'
import type { PortalDeInstituto } from '@/lib/portal-institucion'
import { PORTAL } from '@/lib/textos'

/** COM9b · La portada para una cuenta, y el texto que no repite ni se parte. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ signIn: vi.fn(), useSession: () => ({ data: null, status: 'unauthenticated' }) }))

const portal = (descripcion = 'Un instituto de ejemplo.'): PortalDeInstituto => ({
  id: 1,
  slug: 'instituto-demo',
  nombre: 'Instituto Demo',
  descripcion,
  materias: 2,
  carreras: [
    { nombre: 'Profesorado A', anios: [{ anio: 1, materias: [{ slug: 'a', nombre: 'A', unidades: 1, temas: 1 }] }] },
    { nombre: 'Profesorado B', anios: [{ anio: 1, materias: [{ slug: 'b', nombre: 'B', unidades: 1, temas: 1 }] }] },
  ],
})
afterEach(cleanup)

describe('Portada · COM9b', () => {
  it('con una cuenta: no dice «No hace falta cuenta» y ofrece «Ir a mis materias» hacia /autodidacta', () => {
    render(<Portada portal={portal()} quien={{ nombre: 'Ana Pérez', esInvitado: false, rol: 'ALUMNO' }} />)
    expect(screen.queryByText(PORTAL.portada.sinCuenta)).toBeNull()
    expect(screen.getByRole('link', { name: PORTAL.portada.irAMisMaterias }).getAttribute('href')).toBe('/autodidacta')
  })
  it('con un docente: ni «No hace falta cuenta» ni «Ir a mis materias» (las materias son de alumnas)', () => {
    render(<Portada portal={portal()} quien={{ nombre: 'Marta', esInvitado: false, rol: 'DOCENTE' }} />)
    expect(screen.queryByText(PORTAL.portada.sinCuenta)).toBeNull()
    expect(screen.queryByRole('link', { name: PORTAL.portada.irAMisMaterias })).toBeNull()
  })
  it('sin nadie o con un invitado: la frase de siempre y sin ese enlace', () => {
    const { rerender } = render(<Portada portal={portal()} quien={null} />)
    expect(screen.getByText(PORTAL.portada.sinCuenta)).toBeTruthy()
    expect(screen.queryByRole('link', { name: PORTAL.portada.irAMisMaterias })).toBeNull()
    rerender(<Portada portal={portal()} quien={{ nombre: 'Ana', esInvitado: true }} />)
    expect(screen.getByText(PORTAL.portada.sinCuenta)).toBeTruthy()
    expect(screen.queryByRole('link', { name: PORTAL.portada.irAMisMaterias })).toBeNull()
  })
  it('una sola frase en el color principal: la descripción lo es y la genérica queda más suave; sin descripción, la genérica sí', () => {
    const { rerender } = render(<Portada portal={portal()} quien={null} />)
    expect(screen.getByText('Un instituto de ejemplo.').className).toContain('text-texto')
    expect(screen.getByText('Un instituto de ejemplo.').className).not.toContain('text-texto-suave')
    expect(screen.getByText(PORTAL.portada.sinCuenta).className).toContain('text-texto-suave')
    rerender(<Portada portal={portal('')} quien={null} />)
    expect(screen.getByText(PORTAL.portada.sinCuenta).className).not.toContain('text-texto-suave')
  })
  it('el contador «N materias» no se parte en dos renglones', () => {
    render(<Portada portal={portal()} quien={null} />)
    expect(screen.getAllByText(PORTAL.portada.materias(1))[0].className).toContain('whitespace-nowrap')
  })
})
