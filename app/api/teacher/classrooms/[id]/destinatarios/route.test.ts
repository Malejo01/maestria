import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, getTeacherViewer, getOwnedClassroom, tieneLa052, bloqueoIndividual } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  getTeacherViewer: vi.fn(),
  getOwnedClassroom: vi.fn(),
  tieneLa052: vi.fn(),
  bloqueoIndividual: vi.fn(),
}))

vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/planes-server', () => ({ bloqueoIndividual }))
vi.mock('@/lib/classrooms-server', () => ({ getOwnedClassroom }))
vi.mock('@/lib/destinatarios-server', () => ({ tieneLa052 }))

import { GET } from './route'

const pedir = (id = '9') => GET(new Request('http://x'), { params: Promise.resolve({ id }) })
const textos = () => sqlMock.mock.calls.map(([p]) => (p as TemplateStringsArray).join('?').replace(/\s+/g, ' '))

let miembros: Record<string, unknown>[]
let invitaciones: Record<string, unknown>[]

beforeEach(() => {
  vi.clearAllMocks()
  miembros = []
  invitaciones = []
  getTeacherViewer.mockResolvedValue({ id: 'docente', email: 'd@example.com' })
  getOwnedClassroom.mockResolvedValue({ id: 9 })
  tieneLa052.mockResolvedValue(true)
  bloqueoIndividual.mockResolvedValue(null)
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('FROM classroom_invitations')) return invitaciones
    if (q.includes('FROM classroom_members')) return miembros
    return []
  })
})

describe('GET /api/teacher/classrooms/[id]/destinatarios (AS2)', () => {
  it('sin sesión de docente: 403 (la ruta responde que es solo para docentes) y no toca la base', async () => {
    getTeacherViewer.mockResolvedValue(null)
    const res = await pedir()
    expect([401, 403]).toContain(res.status)
    expect(sqlMock).not.toHaveBeenCalled()
  })

  it('un id inválido: 400', async () => {
    expect((await pedir('abc')).status).toBe(400)
    expect((await pedir('0')).status).toBe(400)
  })

  it('un grupo de otro docente: 404, sin listar alumnos', async () => {
    getOwnedClassroom.mockResolvedValue(null)
    const res = await pedir()
    expect(res.status).toBe(404)
    expect(getOwnedClassroom).toHaveBeenCalledWith(9, 'docente')
    expect(sqlMock).not.toHaveBeenCalled()
  })

  it('grupo vacío: lista vacía', async () => {
    const res = await pedir()
    expect(await res.json()).toEqual({ disponible: true, permitido: true, alumnos: [] })
  })

  it('un solo miembro', async () => {
    miembros = [{ user_id: 'u1', display_name: 'Ana Prueba' }]
    const { alumnos } = await (await pedir()).json()
    expect(alumnos).toHaveLength(1)
    expect(alumnos[0]).toMatchObject({ userId: 'u1', invitacionId: null, nombre: 'Ana Prueba', pendiente: false })
  })

  it('miembros activos e invitaciones pendientes juntos, ordenados por nombre', async () => {
    miembros = [
      { user_id: 'u2', display_name: 'Zoe Prueba' },
      { user_id: 'u1', display_name: 'Ana Prueba' },
    ]
    invitaciones = [{ id: 5, nombre: 'Marta Prueba' }]
    const { alumnos } = await (await pedir()).json()
    expect(alumnos.map((a: { nombre: string }) => a.nombre)).toEqual(['Ana Prueba', 'Marta Prueba', 'Zoe Prueba'])
    const marta = alumnos.find((a: { nombre: string }) => a.nombre === 'Marta Prueba')
    expect(marta).toMatchObject({ userId: null, invitacionId: 5, pendiente: true })
  })

  it('una invitación cuyo nombre ya es de un miembro activo (ya entró) no aparece dos veces', async () => {
    miembros = [{ user_id: 'u1', display_name: 'Ana Prueba' }]
    invitaciones = [{ id: 5, nombre: 'ana prueba' }, { id: 6, nombre: 'Luz Prueba' }]
    const { alumnos } = await (await pedir()).json()
    expect(alumnos.map((a: { nombre: string }) => a.nombre)).toEqual(['Ana Prueba', 'Luz Prueba'])
  })

  it('la consulta de miembros pide sólo activos (no removidos) y excluye al docente', async () => {
    await pedir()
    const q = textos().find((t) => t.includes('FROM classroom_members') && t.includes('user_id,'))!
    expect(q).toContain("status = 'active'")
    expect(q).toContain('user_id <>')
  })

  it('sin la 052: disponible falso y lista vacía, sin consultar alumnos', async () => {
    tieneLa052.mockResolvedValue(false)
    const res = await pedir()
    expect(await res.json()).toEqual({ disponible: false, permitido: false, alumnos: [] })
    expect(sqlMock).not.toHaveBeenCalled()
  })

  it('plan Aula: lista pero permitido falso', async () => {
    bloqueoIndividual.mockResolvedValue(new Response('{}', { status: 402 }))
    miembros = [{ user_id: 'u1', display_name: 'Ana Prueba' }]
    const cuerpo = await (await pedir()).json()
    expect(cuerpo.permitido).toBe(false)
    expect(cuerpo.alumnos).toHaveLength(1)
  })

  it('si la base falla: 500', async () => {
    sqlMock.mockRejectedValue(new Error('boom'))
    expect((await pedir()).status).toBe(500)
  })
})
