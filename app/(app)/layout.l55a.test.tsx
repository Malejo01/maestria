/**
 * L55 · C668 — La cuenta que quedó sumada a un curso y sin rol queda como alumna al entrar, antes de que se dibuje nada.
 * Con rol, de invitada, sin sesión o sin cursos, abrir la app no escribe.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ viewer: vi.fn(), disponibles: vi.fn(), queda: vi.fn(), falla: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getSession: async () => null, getViewer: m.viewer }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: m.disponibles, quedaComoAlumnaPorSuCurso: m.queda }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.falla }))
vi.mock('@/lib/modalidad-server', () => ({ leerModalidad: vi.fn(async () => null) }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }))
vi.mock('next-auth/react', () => ({ SessionProvider: () => null }))
vi.mock('@/components/app-guards', () => ({ AppGuards: () => null }))
vi.mock('@/components/sistema/aviso-sesion-vencida', () => ({ AvisoSesionVencida: () => null }))
vi.mock('@/components/caparazon/caparazon', () => ({ Caparazon: () => null }))
vi.mock('@/components/caparazon/sincroniza-contexto', () => ({ SincronizaContexto: () => null }))

import Layout from './layout'

const abrir = () => Layout({ children: null })
const sinRol = { id: 'alu-1', isGuest: false, role: null }

beforeEach(() => {
  vi.clearAllMocks()
  m.viewer.mockResolvedValue(sinRol)
  m.disponibles.mockResolvedValue(true)
  m.queda.mockResolvedValue(undefined)
})

describe('C668 · entrar a la app sin rol', () => {
  it('cuenta sin rol: se intenta dejarla como alumna (la sentencia mira que tenga un curso)', async () => {
    await abrir()
    expect(m.queda).toHaveBeenCalledWith('alu-1')
  })

  it.each([
    ['alumna', { id: 'alu-1', isGuest: false, role: 'ALUMNO' }],
    ['docente', { id: 'doc-1', isGuest: false, role: 'DOCENTE' }],
    ['invitada', { id: 'g', isGuest: true, role: null }],
    ['sin sesión', null],
  ])('%s: ni pregunta ni escribe', async (_caso, viewer) => {
    m.viewer.mockResolvedValue(viewer)
    await abrir()
    expect(m.disponibles).not.toHaveBeenCalled()
    expect(m.queda).not.toHaveBeenCalled()
  })

  it('sin cursos disponibles no escribe; si falla, la app sale igual', async () => {
    m.disponibles.mockResolvedValue(false)
    await abrir()
    expect(m.queda).not.toHaveBeenCalled()
    m.disponibles.mockRejectedValue(new Error('sin base'))
    await expect(abrir()).resolves.toBeTruthy()
    expect(m.falla).toHaveBeenCalled()
  })
})
