import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L51 (J3): durante el piloto la materia del curso del instituto no se borra (se llevaría su grupo y sus alumnos). */
const { sqlMock, cursosSinPlan } = vi.hoisted(() => ({ sqlMock: vi.fn(), cursosSinPlan: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => ({ id: 'doc', isGuest: false }) }))
vi.mock('@/lib/es-docente-server', () => ({ esDocenteEnLaBase: async () => true }))
vi.mock('@/lib/plan-del-curso-server', () => ({ cursosSinPlan, cursosSinPlanOFalla: cursosSinPlan }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { MATERIA_DEL_INSTITUTO as T } from '@/lib/textos'
import { DELETE } from './route'

const borrar = () => DELETE(new Request('http://x', { method: 'DELETE' }), { params: Promise.resolve({ id: '12' }) })
let suya: boolean

beforeEach(() => {
  vi.clearAllMocks()
  suya = true
  cursosSinPlan.mockResolvedValue({ materias: [12], grupos: [] })
  sqlMock.mockImplementation(async () => (suya ? [{ id: 12 }] : []))
})

describe('DELETE materia del curso del instituto', () => {
  it('403 con su texto y sin borrar', async () => {
    const res = await borrar()
    expect(res.status).toBe(403)
    expect((await res.json()).error).toBe(T.noSeEdita)
    expect(sqlMock).not.toHaveBeenCalled()
    expect(cursosSinPlan).toHaveBeenCalledWith('doc')
  })

  it('una que no es suya sigue siendo 404', async () => {
    suya = false
    cursosSinPlan.mockResolvedValue({ materias: [], grupos: [] })
    expect((await borrar()).status).toBe(404)
  })

  it('una personal (o pasado el piloto) se borra como siempre', async () => {
    cursosSinPlan.mockResolvedValue({ materias: [], grupos: [] })
    expect((await borrar()).status).toBe(200)
  })
})
