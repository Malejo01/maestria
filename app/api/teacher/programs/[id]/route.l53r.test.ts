import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L53: si no se puede saber si la materia es del instituto, no se borra nada. */
const { sqlMock, leer } = vi.hoisted(() => ({ sqlMock: vi.fn(), leer: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => ({ id: 'doc', isGuest: false }) }))
vi.mock('@/lib/es-docente-server', () => ({ esDocenteEnLaBase: async () => true }))
vi.mock('@/lib/plan-del-curso-server', () => ({ cursosSinPlan: async () => ({ materias: [], grupos: [] }), cursosSinPlanOFalla: leer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { ERRORES_API } from '@/lib/textos'
import { DELETE } from './route'

beforeEach(() => {
  vi.clearAllMocks()
  sqlMock.mockResolvedValue([{ id: 12 }])
})

describe('DELETE cuando falla la lectura de los cursos', () => {
  it('500 y sin ninguna escritura', async () => {
    leer.mockRejectedValue(new Error('base caída'))
    const res = await DELETE(new Request('http://x', { method: 'DELETE' }), { params: Promise.resolve({ id: '12' }) })
    expect(res.status).toBe(500)
    expect((await res.json()).error).toBe(ERRORES_API.noPudimosEliminarLaMateriaProba)
    expect(sqlMock).not.toHaveBeenCalled()
  })
})
