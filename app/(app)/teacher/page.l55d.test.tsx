import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L55 (C670) · La página decide quién empieza por «Armar mi primer curso»: docente de un instituto, sin materias ni curso abierto. */
const m = vi.hoisted(() => ({ cerrados: vi.fn(), mia: vi.fn(), programas: vi.fn(), disponibles: vi.fn(), cursos: vi.fn(), sql: vi.fn() }))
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
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: m.disponibles, cursosDeLaDocente: m.cursos, cursosCerradosDeLaDocente: m.cerrados, programasParaCurso: m.programas, sugerenciasDeMisCursos: async () => new Map() }))
vi.mock('@/components/docente/panel-del-docente', () => ({ PanelDelDocente: () => null }))

import Pagina from './page'

const armar = async () => (await Pagina({ searchParams: Promise.resolve({}) })).props.armarPrimerCurso

beforeEach(() => {
  vi.clearAllMocks()
  m.mia.mockResolvedValue({ rol: 'docente' })
  m.disponibles.mockResolvedValue(true)
  m.cursos.mockResolvedValue([])
  m.sql.mockResolvedValue([])
  m.cerrados.mockResolvedValue([])
  m.programas.mockResolvedValue([{ id: 5 }])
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
    ['sin programas publicados en su instituto', () => m.programas.mockResolvedValue([])],
    ['si no se pueden leer los programas', () => m.programas.mockRejectedValue(new Error('x'))],
  ])('%s, no', async (_caso, preparar) => {
    preparar()
    expect(await armar()).toBe(false)
  })
})

describe('/teacher · los programas se preguntan solo si lo demás ya da', () => {
  it.each([
    ['con materias propias', () => m.sql.mockResolvedValue([{ '?column?': 1 }])],
    ['con un curso abierto', () => m.cursos.mockResolvedValue([{ id: 1, nombre: 'Curso eqa', linkVigente: false, venceEl: null }])],
    ['particular', () => m.mia.mockResolvedValue(null)],
    ['coordinación', () => m.mia.mockResolvedValue({ rol: 'coordinacion' })],
  ])('%s, no se leen', async (_caso, preparar) => {
    preparar()
    await armar()
    expect(m.programas).not.toHaveBeenCalled()
  })
})

describe('/teacher · con cursos cerrados ya no es el primero (ux57)', () => {
  const conCerrados = async () => (await Pagina({ searchParams: Promise.resolve({}) })).props.conCursosCerrados
  it('sin ninguno, false', async () => {
    expect(await conCerrados()).toBe(false)
  })
  it('con alguno, true; y si no se pueden leer, también (no promete que sea el primero)', async () => {
    m.cerrados.mockResolvedValue([{ id: 3 }])
    expect(await conCerrados()).toBe(true)
    m.cerrados.mockRejectedValue(new Error('x'))
    expect(await conCerrados()).toBe(true)
  })
  it('a quien no empieza por el curso no se le leen', async () => {
    m.mia.mockResolvedValue(null)
    await conCerrados()
    expect(m.cerrados).not.toHaveBeenCalled()
  })
})
