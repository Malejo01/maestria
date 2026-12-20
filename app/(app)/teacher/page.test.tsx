import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ getViewer: vi.fn(), plan: vi.fn(), disponibles: vi.fn(), mia: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer: m.getViewer }))
vi.mock('@/lib/plan-del-panel-server', () => ({ planDelPanel: m.plan }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: m.disponibles }))
vi.mock('@/lib/instituciones-server', () => ({ miInstitucion: m.mia }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/components/docente/panel-del-docente', () => ({ PanelDelDocente: () => null }))

import Pagina from './page'

beforeEach(() => {
  vi.clearAllMocks()
  m.getViewer.mockResolvedValue({ id: 'doc-1', isGuest: false, role: 'DOCENTE', email: 'a@x.com' })
  m.plan.mockResolvedValue({})
  m.disponibles.mockResolvedValue(true)
  m.mia.mockResolvedValue({ id: 1, nombre: 'I', rol: 'docente' })
})

describe('/teacher · acceso a «Cursos del instituto» (BZ5)', () => {
  it('la docente de un instituto, con los cursos disponibles: el panel recibe el acceso', async () => {
    expect((await Pagina()).props.cursosDelInstituto).toBe(true)
  })
  it('sin las llaves, siendo coordinación, sin instituto o si la lectura falla: sin acceso', async () => {
    m.disponibles.mockResolvedValue(false)
    expect((await Pagina()).props.cursosDelInstituto).toBe(false)
    m.disponibles.mockResolvedValue(true)
    m.mia.mockResolvedValue({ id: 1, nombre: 'I', rol: 'coordinacion' })
    expect((await Pagina()).props.cursosDelInstituto).toBe(false)
    m.mia.mockResolvedValue(null)
    expect((await Pagina()).props.cursosDelInstituto).toBe(false)
    m.mia.mockRejectedValue(new Error('x'))
    expect((await Pagina()).props.cursosDelInstituto).toBe(false)
  })
})
