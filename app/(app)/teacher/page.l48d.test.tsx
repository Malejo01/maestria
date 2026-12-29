import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** L48-7 (J4) · «Hoy» recibe el aviso solo en la ventana y con cursos abiertos del instituto. */
const m = vi.hoisted(() => ({ getViewer: vi.fn(), cursos: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: vi.fn(async () => []) }))
vi.mock('@/lib/tareas-del-docente-server', () => ({ leerTareasDelDocente: vi.fn() }))
vi.mock('@/lib/esta-semana-server', () => ({ leerEstaSemana: vi.fn(async () => ({})) }))
vi.mock('@/lib/auth-session', () => ({ getViewer: m.getViewer, getTeacherViewer: vi.fn(async () => ({ id: 'doc' })) }))
vi.mock('@/lib/plan-del-panel-server', () => ({ planDelPanel: vi.fn(async () => ({})) }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: vi.fn(async () => true), sugerenciasDeMisCursos: vi.fn(async () => new Map()), cursosDeLaDocente: m.cursos }))
vi.mock('@/lib/instituciones-server', () => ({ miInstitucion: vi.fn(async () => ({ id: 1, nombre: 'I', rol: 'docente' })) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/components/docente/panel-del-docente', () => ({ PanelDelDocente: () => null }))

import Pagina from './page'

const aviso = async () => (await Pagina({ searchParams: Promise.resolve({}) })).props.avisoDelPiloto
const curso = { id: 1, nombre: 'C', programaId: 5, linkVigente: true, venceEl: '2027-04-30T12:00:00.000Z' }

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.stubEnv('MAESTRIA_PILOTO_GRATIS_HASTA', '2027-03-15')
  m.getViewer.mockResolvedValue({ id: 'doc', isGuest: false, role: 'DOCENTE', email: 'd@x.invalid' })
  m.cursos.mockResolvedValue([curso])
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

describe('/teacher · aviso del fin del piloto', () => {
  it('con un curso abierto, dentro de la ventana', async () => {
    vi.setSystemTime(new Date('2027-02-28T12:00:00-03:00'))
    expect(await aviso()).toEqual({ ultimoDiaGratis: '2027-03-15', primerDiaEnElPlan: '2027-03-16' })
  })
  it('antes de la ventana o sin cursos abiertos, nada', async () => {
    vi.setSystemTime(new Date('2027-02-27T12:00:00-03:00'))
    expect(await aviso()).toBeNull()
    vi.setSystemTime(new Date('2027-03-01T12:00:00-03:00'))
    m.cursos.mockResolvedValue([])
    expect(await aviso()).toBeNull()
  })
})
