import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, getTeacherViewer, tieneLa052, bloqueoIndividual } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  getTeacherViewer: vi.fn(),
  tieneLa052: vi.fn(),
  bloqueoIndividual: vi.fn(),
}))

vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaMandar: vi.fn(async () => null), bloqueoIndividual }))
vi.mock('@/lib/destinatarios-server', () => ({ tieneLa052 }))

import { GET } from './route'

const pedir = (consulta: string) => GET(new Request(`http://x/api/teacher/mandar-a-alumno?${consulta}`))
const consultas = () =>
  sqlMock.mock.calls.map(([p, ...valores]) => ({ q: (p as TemplateStringsArray).join('?').replace(/\s+/g, ' '), valores }))

let filas: Record<string, unknown>[]

beforeEach(() => {
  vi.clearAllMocks()
  filas = []
  getTeacherViewer.mockResolvedValue({ id: 'docente', email: 'd@example.com' })
  tieneLa052.mockResolvedValue(true)
  bloqueoIndividual.mockResolvedValue(null)
  sqlMock.mockImplementation(async () => filas)
})

describe('GET /api/teacher/mandar-a-alumno (AS2)', () => {
  it('sin sesión de docente: 403 y no toca la base', async () => {
    getTeacherViewer.mockResolvedValue(null)
    const res = await pedir('userId=u1')
    expect([401, 403]).toContain(res.status)
    expect(sqlMock).not.toHaveBeenCalled()
  })

  it('sin alumno ni invitación: 400', async () => {
    expect((await pedir('')).status).toBe(400)
    expect((await pedir('invitacionId=abc')).status).toBe(400)
  })

  it('por alumno: la consulta se limita a los grupos del docente, abiertos y con el alumno activo', async () => {
    filas = [{ grupo_id: 3, grupo: '3.º A', materia_id: 31, materia: 'Física' }]
    const cuerpo = await (await pedir('userId=u1')).json()
    expect(cuerpo.grupos).toEqual([{ classroomId: 3, nombre: '3.º A', materiaId: 31, materia: 'Física' }])
    const { q, valores } = consultas()[0]
    expect(q).toContain('c.teacher_id =')
    expect(q).toContain("c.status = 'open'")
    expect(q).toContain("m.status = 'active'")
    expect(valores).toEqual(['docente', 'u1'])
  })

  it('un alumno de otro docente: la base no devuelve nada y la lista queda vacía (no filtra grupos ajenos)', async () => {
    filas = []
    const cuerpo = await (await pedir('userId=alumno-de-otra')).json()
    expect(cuerpo.grupos).toEqual([])
    expect(consultas()[0].valores[0]).toBe('docente')
  })

  it('por invitación: también filtra por docente y grupo abierto', async () => {
    filas = [{ grupo_id: 4, grupo: 'B', materia_id: 8, materia: 'Química' }]
    const cuerpo = await (await pedir('invitacionId=12')).json()
    expect(cuerpo.grupos).toHaveLength(1)
    const { q, valores } = consultas()[0]
    expect(q).toContain('FROM classroom_invitations')
    expect(q).toContain('c.teacher_id =')
    expect(q).toContain("c.status = 'open'")
    expect(valores).toEqual(['docente', 12])
  })

  it('una invitación ajena: lista vacía', async () => {
    expect((await (await pedir('invitacionId=999')).json()).grupos).toEqual([])
  })

  it('devuelve varios grupos del mismo alumno', async () => {
    filas = [
      { grupo_id: 3, grupo: 'A', materia_id: 31, materia: 'Física' },
      { grupo_id: 5, grupo: 'B', materia_id: 32, materia: 'Química' },
    ]
    expect((await (await pedir('userId=u1')).json()).grupos).toHaveLength(2)
  })

  it('sin la 052: disponible falso y no consulta', async () => {
    tieneLa052.mockResolvedValue(false)
    expect(await (await pedir('userId=u1')).json()).toEqual({ disponible: false, permitido: false, grupos: [] })
    expect(sqlMock).not.toHaveBeenCalled()
  })

  it('plan Aula: permitido falso', async () => {
    bloqueoIndividual.mockResolvedValue(new Response('{}', { status: 402 }))
    expect((await (await pedir('userId=u1')).json()).permitido).toBe(false)
  })
})
