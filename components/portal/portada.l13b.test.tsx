// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Portada } from './portada'
import type { PortalDeInstituto } from '@/lib/portal-institucion'
import { PORTAL, PORTAL_VUELTA as T } from '@/lib/textos'

const signIn = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ signIn: (...a: unknown[]) => signIn(...a), getProviders: async () => ({ google: {} }), useSession: () => ({ data: null, status: 'unauthenticated' }) }))

const portal: PortalDeInstituto = {
  id: 1,
  slug: 'instituto-demo',
  nombre: 'Instituto Demo',
  descripcion: '',
  materias: 1,
  carreras: [{ nombre: 'Profesorado', anios: [{ anio: 1, materias: [{ slug: 'algebra', nombre: 'Álgebra', unidades: 2, temas: 7 }] }] }],
}
const invitada = { nombre: 'Ana', esInvitado: true }
const empezadas = [{ id: 5, nombre: 'Álgebra' }]

beforeEach(() => {
  sessionStorage.clear()
  signIn.mockClear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{"ok":true}', { status: 200 })))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Portada · L13.1-b', () => {
  it('con invitada y algo empezado sale «Guardá tu materia», debajo de «Seguí con…», y Google vuelve a la portada', async () => {
    render(<Portada portal={portal} quien={invitada} empezadas={empezadas} />)
    const titulos = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(titulos.indexOf(T.titulo)).toBe(titulos.indexOf(PORTAL.portada.seguiCon) + 1)
    await userEvent.click(screen.getByRole('button', { name: T.boton }))
    await waitFor(() => expect(signIn).toHaveBeenCalledWith('google', { callbackUrl: '/i/instituto-demo' }))
  })

  it.each([
    ['con cuenta', { nombre: 'Ana', esInvitado: false, rol: 'ALUMNO' }, empezadas],
    ['sin cookie', null, empezadas],
    ['sin empezadas', invitada, []],
  ])('%s no sale', (_, quien, lista) => {
    render(<Portada portal={portal} quien={quien} empezadas={lista} />)
    expect(screen.queryByText(T.titulo)).toBeNull()
  })

  it('«No sos vos» lo saca, y para la persona siguiente no queda cerrado', async () => {
    render(<Portada portal={portal} quien={invitada} empezadas={empezadas} />)
    await userEvent.click(screen.getByRole('button', { name: T.cerrar }))
    expect(sessionStorage.length).toBe(1)
    await userEvent.click(screen.getByRole('button', { name: PORTAL.portada.noSoy }))
    // L50 (C604): con materias empezadas se confirma primero.
    await userEvent.click(screen.getByRole('button', { name: PORTAL.portada.empezarDeNuevo.confirmar }))
    await waitFor(() => expect(sessionStorage.length).toBe(0))
    expect(screen.queryByText(T.titulo)).toBeNull()
  })

  it('al cerrar con «Ahora no» el foco va al nombre del instituto, no al body', async () => {
    render(<Portada portal={portal} quien={invitada} empezadas={empezadas} />)
    await userEvent.click(screen.getByRole('button', { name: T.cerrar }))
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }))
  })

  it('el botón de pasar el link está siempre, y no dice «gratis»', () => {
    const { container } = render(<Portada portal={portal} quien={null} />)
    expect(screen.getByRole('button', { name: T.compartir })).toBeTruthy()
    expect(container.textContent).not.toMatch(/gratis/i)
  })
})
