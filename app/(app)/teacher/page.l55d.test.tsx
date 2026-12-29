import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L55 (C670) · La página decide quién empieza por «Armar mi primer curso»: docente de un instituto, sin materias ni curso abierto. */
const m = vi.hoisted(() => ({ mia: vi.fn(), disponibles: vi.fn(), cursos: vi.fn(), sql: vi.fn() }))
vi.mock('@/lib/auth-session', () => {
  const viewer = async () => ({ id: 'doc', email: 'eqa@staging.invalid', role: 'DOCENTE', isGuest: false })
  return { getViewer: viewer, getTeacherViewer: viewer }
})
vi.mock('@/lib/plan-del-panel-server', () => ({ planDelPanel: async () => ({ plan: { alumnos: 1 } }) }))
vi.mock('@/lib/plan-del-curso-server', () => ({ soloDaCursosDelInstituto: async () => false }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/esta-semana-server', () => ({ leerEstaSemana: vi.fn(async () => null) }))
vi.mock('@/lib/tareas-del-docente-server', () => ({ leerTareasDelDocente: vi.fn(async () => []) }))
vi.mock('@/lib/navegacion-del-docente-server', () => ({ inicioDelDocente: vi.fn(async () => undefined) }))
vi.mock('@/lib/instituciones-server', () => ({ miInstitucion: m.mia }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: m.disponibles, cursosDeLaDocente: m.cursos, sugerenciasDeMisCursos: async () => new Map() }))
vi.mock('@/components/docente/panel-del-docente', () => ({ PanelDelDocente: () => null }))

import Pagina from './page'

const armar = async () => (await Pagina({ searchParams: Promise.resolve({}) })).props.armarPrimerCurso

beforeEach(() => {
  vi.clearAllMocks()
  m.mia.mockResolvedValue({ rol: 'docente' })
  m.disponibles.mockResolvedValue(true)
  m.cursos.mockResolvedValue([])
  m.sql.mockResolvedValue([])
})

describe('/teacher · armar el primer curso', () => {
  it('docente de instituto sin materias ni curso abierto (nueva, o con todos cerrados)', async () => {
    expect(await armar()).toBe(true)
  })
  it.each([
    ['con materias propias', () => m.sql.mockResolvedValue([{ '?column?': 1 }])],
    ['con un curso abierto', () => m.cursos.mockResolvedValue([{ id: 1, nombre: 'Curso eqa', linkVigente: false, venceEl: null }])],
    ['particular (sin instituto)', () => m.mia.mockResolvedValue(null)],
    ['coordinación', () => m.mia.mockResolvedValue({ rol: 'coordinacion' })],
    ['sin los cursos disponibles', () => m.disponibles.mockResolvedValue(false)],
    ['si no se pueden leer sus cursos', () => m.cursos.mockRejectedValue(new Error('x'))],
  ])('%s, no', async (_caso, preparar) => {
    preparar()
    expect(await armar()).toBe(false)
  })
})
