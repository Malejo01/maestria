/** L59 (K9) · A un grupo de un curso del instituto no se le importa una lista de nombres. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ delCurso: vi.fn(), crear: vi.fn() }))
vi.mock('@/lib/grupo-del-curso-server', () => ({ gruposDelCursoDeLaDocente: m.delCurso }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'docente', email: 'd@x.com' }) }))
vi.mock('@/lib/importar-alumnos-server', () => ({ leerGrupoParaImportar: async () => ({ id: 5, nombre: '3.º B', existentes: [] }), crearInvitaciones: m.crear, borrarInvitaciones: vi.fn() }))
vi.mock('@/lib/planes-server', () => ({ lugaresParaImportar: async () => ({ libres: null, limite: null }) }))
vi.mock('@/lib/hitos-server', () => ({ marcarHitoDespues: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { CURSO_DEL_INSTITUTO } from '@/lib/textos'
import { POST } from './route'

const pedir = () => POST(new Request('http://localhost/x', { method: 'POST', body: JSON.stringify({ nombres: ['Ana'] }) }), { params: Promise.resolve({ id: '5' }) })

beforeEach(() => {
  vi.clearAllMocks()
  m.crear.mockResolvedValue([1])
})

describe('POST /api/teacher/grupos/[id]/importar (L59 K9)', () => {
  it('grupo de un curso del instituto: 409 y no se crea ninguna invitación', async () => {
    m.delCurso.mockResolvedValue({ codigos: ['ABC234'], grupos: [5], materias: [10] })
    const res = await pedir()
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: CURSO_DEL_INSTITUTO.mandarElLinkDelCurso, soloPorElInstituto: true })
    expect(m.crear).not.toHaveBeenCalled()
  })
  it('grupo común: como siempre', async () => {
    m.delCurso.mockResolvedValue({ codigos: [], grupos: [], materias: [] })
    expect((await pedir()).status).toBe(200)
    expect(m.crear).toHaveBeenCalled()
  })
})
