import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L48-6 (J3): la materia del curso del instituto no se renombra, no cambia de programa ni suma grupos sueltos. */
const { sqlMock, cursosSinPlan } = vi.hoisted(() => ({ sqlMock: vi.fn(), cursosSinPlan: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => ({ id: 'doc', isGuest: false }), getTeacherViewer: async () => ({ id: 'doc', email: 'd@x.com' }) }))
vi.mock('@/lib/es-docente-server', () => ({ esDocenteEnLaBase: async () => true }))
vi.mock('@/lib/plan-del-curso-server', () => ({ cursosSinPlan }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaGenerar: async () => null, bloqueoParaCrearGrupo: async () => null, resumenDelPlan: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { MATERIA_DEL_INSTITUTO as T } from '@/lib/textos'
import { PATCH } from './route'
import { POST as SEPARAR } from './separar-tema/route'
import { POST as CREAR_GRUPO } from '../../classrooms/route'

const params = { params: Promise.resolve({ id: '12' }) }
const pedido = (cuerpo: unknown, method = 'POST') => new Request('http://x', { method, body: JSON.stringify(cuerpo) })
const escrituras = () => sqlMock.mock.calls.filter(([p]) => /^\s*(INSERT|UPDATE|DELETE)/.test((p as TemplateStringsArray).join('?')))

beforeEach(() => {
  vi.clearAllMocks()
  cursosSinPlan.mockResolvedValue({ materias: [12], grupos: [] })
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) =>
    partes.join('?').includes('FROM teacher_programs') ? [{ id: 12, subject_name: 'Física', units: [], pedagogy_profile: {} }] : [],
  )
})

describe('la materia del curso del instituto', () => {
  it.each([
    ['cambiarle el nombre', () => PATCH(pedido({ subjectName: 'Otra' }, 'PATCH'), params), T.noSeEdita],
    ['cambiarle el programa', () => PATCH(pedido({ units: [] }, 'PATCH'), params), T.noSeEdita],
    ['separar un tema', () => SEPARAR(pedido({ unidadId: 'u', temaId: 't' }), params), T.noSeEdita],
    ['crear un grupo aparte', () => CREAR_GRUPO(pedido({ teacherProgramId: 12, name: 'Particulares' })), T.sinGrupos],
  ])('%s: 403 con su texto y sin escribir', async (_caso, hacer, mensaje) => {
    const res = await hacer()
    expect(res.status).toBe(403)
    expect((await res.json()).error).toBe(mensaje)
    expect(escrituras()).toEqual([])
  })

  it('una personal sigue igual', async () => {
    cursosSinPlan.mockResolvedValue({ materias: [99], grupos: [] })
    expect((await CREAR_GRUPO(pedido({ teacherProgramId: 12, name: 'Grupo' }))).status).not.toBe(403)
    expect((await PATCH(pedido({ subjectName: 'Otra' }, 'PATCH'), params)).status).not.toBe(403)
  })
})
