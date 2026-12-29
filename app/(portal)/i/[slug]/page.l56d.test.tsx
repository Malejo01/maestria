import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L56 (C680) · Desde el portal, la coordinación vuelve a la coordinación. */
const m = vi.hoisted(() => ({ viewer: vi.fn(), mia: vi.fn(), activas: vi.fn() }))
vi.mock('next/navigation', () => ({ permanentRedirect: vi.fn(), notFound: vi.fn() }))
vi.mock('@/lib/portal-institucion-server', () => ({ leerPortal: async () => ({ id: 1, slug: 'demo', nombre: 'Demo', descripcion: '', carreras: [], materias: 0 }), materiasDelViewerEnElPortal: async () => [], pedidasYaPublicadas: async () => [], tieneAlgoGuardado: async () => false }))
vi.mock('@/lib/auth-session', () => ({ getViewer: m.viewer }))
vi.mock('@/lib/repaso-server', () => ({ cuantasParaRepasar: vi.fn() }))
vi.mock('@/lib/instituciones', async (original) => ({ ...(await original<typeof import('@/lib/instituciones')>()), institucionesActivas: m.activas }))
vi.mock('@/lib/instituciones-server', () => ({ miInstitucion: m.mia }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import Pagina from './page'

const docente = { id: 'd', isGuest: false, displayName: 'Marta', role: 'DOCENTE' }
const miPanel = async () => (await Pagina({ params: Promise.resolve({ slug: 'demo' }), searchParams: Promise.resolve({}) })).props.miPanel

beforeEach(() => {
  vi.clearAllMocks()
  m.viewer.mockResolvedValue(docente)
  m.activas.mockReturnValue(true)
  m.mia.mockResolvedValue({ id: 9, nombre: 'Demo', rol: 'coordinacion' })
})

describe('C680 · a dónde vuelve', () => {
  it('la coordinación, a la coordinación', async () => {
    expect(await miPanel()).toBe('/teacher/institucion')
  })
  it('una docente, a su panel; y si no se puede saber, también', async () => {
    m.mia.mockResolvedValue({ id: 9, nombre: 'Demo', rol: 'docente' })
    expect(await miPanel()).toBe('/teacher')
    m.mia.mockRejectedValue(new Error('x'))
    expect(await miPanel()).toBe('/teacher')
  })
  it.each([
    ['sin sesión', () => m.viewer.mockResolvedValue(null)],
    ['una alumna', () => m.viewer.mockResolvedValue({ ...docente, role: 'ALUMNO' })],
    ['sin instituciones', () => m.activas.mockReturnValue(false)],
  ])('%s: no se consulta', async (_caso, preparar) => {
    preparar()
    expect(await miPanel()).toBe('/teacher')
    expect(m.mia).not.toHaveBeenCalled()
  })
})
