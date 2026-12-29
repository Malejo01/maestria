import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L57: el link de coordinación de un instituto que ya tiene una se avisa al abrirlo. */
const m = vi.hoisted(() => ({ asignada: vi.fn(), invitacion: vi.fn(), puede: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => ({ id: 'u1', isGuest: false }) }))
vi.mock('@/lib/instituciones', () => ({ institucionesActivas: () => true }))
vi.mock('@/lib/instituciones-server', () => ({ institucionDeLaInvitacion: m.invitacion, puedeSumarseComoDocente: m.puede, rolDeLaCuenta: async () => 'ALUMNO', miInstitucion: async () => null }))
vi.mock('@/lib/invitacion-de-coordinacion-server', () => ({ coordinacionYaAsignada: m.asignada, esInvitacionDeCoordinacion: async () => true }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: async () => true }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('next/navigation', () => ({ notFound: vi.fn() }))
vi.mock('@/components/institucion/aceptar-invitacion', () => ({ AceptarInvitacion: () => 'con-boton' }))
vi.mock('@/components/institucion/coordinacion-ocupada', () => ({ CoordinacionOcupada: () => 'ocupada' }))

import { renderToStaticMarkup } from 'react-dom/server'
import Pagina from './page'

const abrir = async () => renderToStaticMarkup(await Pagina({ params: Promise.resolve({ token: 'T'.repeat(43) }) }))

beforeEach(() => {
  vi.clearAllMocks()
  m.puede.mockResolvedValue(true)
  m.invitacion.mockResolvedValue({ nombre: 'Instituto eqa' })
  m.asignada.mockResolvedValue(true)
})

describe('abrir el link', () => {
  it.each([
    ['vigente', () => {}],
    ['ya vencido al aceptarse otro', () => m.invitacion.mockResolvedValue(null)],
    ['con cuenta de alumno', () => m.puede.mockResolvedValue(false)],
  ])('%s: el aviso y nada más', async (_caso, preparar) => {
    preparar()
    const html = await abrir()
    expect(html).toContain('ocupada')
    expect(html).not.toContain('con-boton')
  })
  it('sin coordinación asignada, como siempre', async () => {
    m.asignada.mockResolvedValue(false)
    expect(await abrir()).toContain('con-boton')
  })
})
