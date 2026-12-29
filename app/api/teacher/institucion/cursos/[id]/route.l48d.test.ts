import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L48-8 (J5) · GET: lo que el diálogo de cerrar muestra del plan, solo a la dueña del curso. */
const m = vi.hoisted(() => ({ viewer: vi.fn(), disponibles: vi.fn(), al: vi.fn(), captura: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: m.viewer }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: m.disponibles, cerrarCurso: vi.fn(), renovarLink: vi.fn() }))
vi.mock('@/lib/cierre-de-curso-en-el-plan-server', () => ({ alCerrarElCurso: m.al }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.captura }))

import { GET } from './route'

const pedir = (id = '4') => GET(new Request('https://ejemplo.test/x'), { params: Promise.resolve({ id }) })

beforeEach(() => {
  vi.clearAllMocks()
  m.disponibles.mockResolvedValue(true)
  m.viewer.mockResolvedValue({ id: 'doc', email: 'd@x.invalid' })
  m.al.mockResolvedValue({ pasan: 2, total: 3, corto: null })
})

describe('GET /api/teacher/institucion/cursos/[id]', () => {
  it('devuelve la cuenta de ese curso de esa docente', async () => {
    const res = await pedir()
    expect(await res.json()).toEqual({ pasan: 2, total: 3, corto: null })
    expect(m.al).toHaveBeenCalledWith('doc', 'd@x.invalid', 4)
  })
  it('sin cursos, id raro o curso ajeno: 404; sin sesión de docente: 401', async () => {
    expect((await pedir('abc')).status).toBe(404)
    m.al.mockResolvedValue(null)
    expect((await pedir()).status).toBe(404)
    m.viewer.mockResolvedValue(null)
    expect((await pedir()).status).toBe(401)
    m.disponibles.mockResolvedValue(false)
    expect((await pedir()).status).toBe(404)
  })
  it('si la lectura falla: 500 sin lanzar', async () => {
    m.al.mockRejectedValue(new Error('x'))
    expect((await pedir()).status).toBe(500)
    expect(m.captura).toHaveBeenCalled()
  })
})
