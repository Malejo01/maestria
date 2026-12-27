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

const pedir = (id = '9', consulta = '') => GET(new Request(`http://x/${consulta}`), { params: Promise.resolve({ id }) })
const textos = () => sqlMock.mock.calls.map(([p]) => (p as TemplateStringsArray).join('?').replace(/\s+/g, ' '))

let miembros: Record<string, unknown>[]
let invitaciones: Record<string, unknown>[]
let anteriores: Record<string, unknown>[]

beforeEach(() => {
  vi.clearAllMocks()
  miembros = []
  invitaciones = []
  anteriores = []
  getTeacherViewer.mockResolvedValue({ id: 'docente', email: 'd@example.com' })
  getOwnedClassroom.mockResolvedValue({ id: 9 })
  tieneLa052.mockResolvedValue(true)
  bloqueoIndividual.mockResolvedValue(null)
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('classroom_assignment_alumnos')) return anteriores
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
    expect(await res.json()).toEqual({ disponible: true, permitido: true, alumnos: [], anteriores: [] })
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

describe('GET destinatarios · CE7b: a quiénes se mandó la tarea', () => {
  it('con ?tarea=ID devuelve las claves de la última entrega de ese grupo, leída de la asignación del grupo de la docente', async () => {
    miembros = [{ user_id: 'u1', display_name: 'Ana' }]
    anteriores = [{ user_id: 'u1', invitation_id: null }, { user_id: null, invitation_id: 7 }]
    const datos = await (await pedir('9', '?tarea=55')).json()
    expect(datos.anteriores).toEqual(['u:u1', 'i:7'])
    const lectura = textos().find((q) => q.includes('classroom_assignment_alumnos'))!
    expect(lectura).toContain('a.classroom_id = ?')
    expect(lectura).toContain('para_varios = TRUE')
    expect(sqlMock.mock.calls.find(([p]) => (p as TemplateStringsArray).join('?').includes('classroom_assignment_alumnos'))!.slice(1)).toEqual([9, 55])
  })

  it('sin ?tarea no lee nada de más y devuelve lista vacía', async () => {
    const datos = await (await pedir()).json()
    expect(datos.anteriores).toEqual([])
    expect(textos().some((q) => q.includes('classroom_assignment_alumnos'))).toBe(false)
  })

  it('si la lectura falla, el selector sale como siempre', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      const q = partes.join('?')
      if (q.includes('classroom_assignment_alumnos')) throw new Error('boom')
      return []
    })
    const res = await pedir('9', '?tarea=55')
    expect(res.status).toBe(200)
    expect((await res.json()).anteriores).toEqual([])
  })
})

describe('EQD1.3 · «los flojos en estos temas» solo mira la materia de la tarea', () => {
  const intento = (materiaId: number, materia: string, bien: number) => ({
    user_id: 'u1', assignment_id: null, topics: ['Funciones'], materia_id: materiaId, materia_nombre: materia, dia: '2026-12-20',
    correct_answers: bien, total_questions: 10, ungraded_answers: 0,
    respuestas: [{ t: 'Funciones', c: true, n: bien }, { t: 'Funciones', c: false, n: 10 - bien }],
  })
  const pedirConIntentos = async (intentos: unknown[]) => {
    getOwnedClassroom.mockResolvedValue({ id: 9, teacher_program_id: 1, subject_name: 'Matemática' })
    miembros = [{ user_id: 'u1', display_name: 'Ana Prueba' }]
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      const q = partes.join('?')
      if (q.includes('AS respuestas')) return intentos
      if (q.includes('classroom_assignment_alumnos')) return anteriores
      if (q.includes('FROM classroom_invitations')) return invitaciones
      if (q.includes('FROM classroom_members')) return miembros
      return []
    })
    return (await (await pedir()).json()).alumnos[0]
  }

  it('flojo en Física no la marca en un grupo de Matemática', async () => {
    const ana = await pedirConIntentos([intento(1, 'Matemática', 9), intento(2, 'Física', 1)])
    expect(ana.flojos).toEqual([])
    expect(ana.temaFlojo).toBeNull()
  })

  it('lo flojo en otro curso de Matemática (mismo nombre) sí cuenta', async () => {
    const ana = await pedirConIntentos([intento(3, 'matematica', 1)])
    expect(ana.flojos).toEqual(['Funciones'])
  })
})
