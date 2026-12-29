import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L51 (C618) · Si solo da cursos del instituto, la página lo dice en cualquier sección; solo se consulta cuando el plan no cuenta a nadie. */
const m = vi.hoisted(() => ({ plan: vi.fn(), solo: vi.fn() }))
vi.mock('@/lib/auth-session', () => {
  const viewer = async () => ({ id: 'doc', email: 'eqa@staging.invalid', role: 'DOCENTE', isGuest: false })
  return { getViewer: viewer, getTeacherViewer: viewer }
})
vi.mock('@/lib/plan-del-panel-server', () => ({ planDelPanel: m.plan }))
vi.mock('@/lib/plan-del-curso-server', () => ({ soloDaCursosDelInstituto: m.solo }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: vi.fn(async () => []) }))
vi.mock('@/lib/esta-semana-server', () => ({ leerEstaSemana: vi.fn(async () => null) }))
vi.mock('@/lib/tareas-del-docente-server', () => ({ leerTareasDelDocente: vi.fn(async () => []) }))
vi.mock('@/lib/navegacion-del-docente-server', () => ({ inicioDelDocente: vi.fn(async () => undefined) }))
vi.mock('@/lib/instituciones-server', () => ({ miInstitucion: vi.fn(async () => null) }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: vi.fn(async () => false), cursosDeLaDocente: vi.fn(), sugerenciasDeMisCursos: vi.fn() }))
vi.mock('@/components/docente/panel-del-docente', () => ({ PanelDelDocente: () => null }))

import Pagina from './page'

const abrir = async (q: Record<string, string>) => (await Pagina({ searchParams: Promise.resolve(q) })).props

beforeEach(() => {
  vi.clearAllMocks()
  m.plan.mockResolvedValue({ plan: { alumnos: 0 } })
  m.solo.mockResolvedValue(true)
})

describe('/teacher · sin línea del plan', () => {
  it.each([{}, { seccion: 'materias' }, { seccion: 'tareas' }])('en %j', async (q) => {
    expect((await abrir(q as Record<string, string>)).sinLineaDelPlan).toBe(true)
  })
  it('con alumnos en el plan ni se consulta', async () => {
    m.plan.mockResolvedValue({ plan: { alumnos: 3 } })
    expect((await abrir({ seccion: 'materias' })).sinLineaDelPlan).toBe(false)
    expect(m.solo).not.toHaveBeenCalled()
  })
  it('si la consulta falla, la línea se muestra como siempre', async () => {
    m.solo.mockRejectedValue(new Error('x'))
    expect((await abrir({ seccion: 'materias' })).sinLineaDelPlan).toBe(false)
  })
})
