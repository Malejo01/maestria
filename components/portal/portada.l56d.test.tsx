// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { Portada } from './portada'
import type { PortalDeInstituto } from '@/lib/portal-institucion'
import { PORTAL } from '@/lib/textos'

/** L56 (C680) · «Volver a mi panel» va a donde diga el servidor. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ signIn: vi.fn(), getProviders: async () => ({ google: {} }), useSession: () => ({ data: null, status: 'unauthenticated' }) }))

const portal: PortalDeInstituto = { id: 1, slug: 'demo', nombre: 'Instituto Demo', descripcion: '', materias: 0, carreras: [] }
const docente = { nombre: 'Marta', esInvitado: false, rol: 'DOCENTE' }
const volver = () => screen.getByRole('link', { name: PORTAL.portada.volverAMiPanel }).getAttribute('href')

afterEach(cleanup)

describe('C680 · volver desde el portal', () => {
  it('a la coordinación', () => {
    render(<Portada portal={portal} quien={docente} miPanel="/teacher/institucion" />)
    expect(volver()).toBe('/teacher/institucion')
  })
  it('sin decirlo, al panel', () => {
    render(<Portada portal={portal} quien={docente} />)
    expect(volver()).toBe('/teacher')
  })
})
