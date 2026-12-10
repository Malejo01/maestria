import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getViewer, getSession, leerModalidad } = vi.hoisted(() => ({ getViewer: vi.fn(), getSession: vi.fn(), leerModalidad: vi.fn() }))
vi.mock('@/lib/modalidad-server', () => ({ leerModalidad }))
vi.mock('@/lib/auth-session', () => ({ getViewer, getSession }))
vi.mock('@/components/app-guards', () => ({ AppGuards: () => null }))
vi.mock('@/components/caparazon/caparazon', () => ({ Caparazon: () => null }))
vi.mock('@/app/(entrada)/layout', () => ({ default: () => null }))

import { SessionProvider } from 'next-auth/react'
import { AppGuards } from '@/components/app-guards'
import { Caparazon } from '@/components/caparazon/caparazon'
import EntradaLayout from '@/app/(entrada)/layout'
import PublicaLayout from './layout'

beforeEach(() => {
  vi.clearAllMocks()
  getSession.mockResolvedValue(null)
})

describe('AG2 · el marco de /ayuda, /novedades y /precios', () => {
  it('sin sesión: el marco de la entrada de siempre', async () => {
    getViewer.mockResolvedValue(null)
    const el = await PublicaLayout({ children: 'x' })
    expect(el.type).toBe(EntradaLayout)
  })

  it('con sesión (docente): el caparazón de su contexto, con su barra y su menú', async () => {
    const sesion = { user: { name: 'Irina Ejemplo' } }
    getSession.mockResolvedValue(sesion)
    getViewer.mockResolvedValue({ id: 'd1', role: 'DOCENTE', isGuest: false, displayName: 'Irina Ejemplo', email: 'irina@x.com' })
    const el = await PublicaLayout({ children: 'x' })
    // LS41: la sesión del servidor viaja en el proveedor (el navegador no la vuelve a pedir).
    expect(el.type).toBe(SessionProvider)
    expect(el.props.session).toBe(sesion)
    expect(el.props.children.type).toBe(AppGuards)
    expect(el.props.children.props.children.type).toBe(Caparazon)
    expect(el.props.children.props.children.props.quien).toMatchObject({ rol: 'DOCENTE', esInvitado: false })
    expect(leerModalidad).toHaveBeenCalledWith('d1')
  })

  it('el docente de curso llega con su modalidad (el destino se llama «Grupos»)', async () => {
    leerModalidad.mockResolvedValue('curso')
    getViewer.mockResolvedValue({ id: 'd2', role: 'DOCENTE', isGuest: false, displayName: 'Ana Ejemplo', email: 'ana@x.com' })
    const el = await PublicaLayout({ children: 'x' })
    expect(el.props.children.props.children.props.quien).toMatchObject({ modalidad: 'curso' })
  })

  it('con cookie de invitado: también el caparazón (con su franja «Crear cuenta»)', async () => {
    getViewer.mockResolvedValue({ id: 'guest_1', role: 'ALUMNO', isGuest: true, displayName: 'Ana', email: null })
    const el = await PublicaLayout({ children: 'x' })
    expect(el.props.children.props.children.props.quien).toMatchObject({ esInvitado: true })
    expect(leerModalidad).not.toHaveBeenCalled()
  })
})
