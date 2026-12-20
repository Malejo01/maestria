import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * CL3 · «Las que más erraron»: permiso antes de leer, 404 para lo ajeno, 403 sin sesión de docente, destinatarios y tope.
 * La base simulada anota cada consulta (el texto y los valores), para contar lo que se lee.
 */
const m = vi.hoisted(() => ({ sql: vi.fn(), viewer: vi.fn(), duenio: vi.fn() }))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: m.viewer }))
vi.mock('@/lib/classrooms-server', () => ({ getOwnedClassroom: m.duenio }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: vi.fn(async (f: unknown[]) => f) }))
vi.mock('@/lib/db', () => ({ sql: (...a: unknown[]) => m.sql(...a) }))

import { GET } from './route'

const llamar = (id = '4', tarea = '9') => GET(new Request('http://x'), { params: Promise.resolve({ id, assignmentId: tarea }) })
const TAREA = { id: 9, solo_user_id: null, solo_invitacion_id: null }
const resp = (u: string, i: number, ok: boolean) => ({
  user_id: u, question_id: `q${i}`, question_index: i, question_text: `Consigna ${i}`, question_type: 'multiple_choice',
  options: ['a', 'b'], selected_answer: 0, correct_answer: 1, answer_payload: null, topic_name: 'Tema', is_correct: ok,
})

beforeEach(() => {
  Object.values(m).forEach((f) => f.mockReset())
  m.viewer.mockResolvedValue({ id: 'irina' })
  m.duenio.mockResolvedValue({ id: 4 })
})

describe('GET .../assignments/[assignmentId]/preguntas (CL3)', () => {
  it('la docente dueña recibe los conteos, sin ids ni nombres de alumnos', async () => {
    m.sql.mockResolvedValueOnce([TAREA]).mockResolvedValueOnce([resp('u1', 1, false), resp('u2', 1, false), resp('u3', 1, true), resp('u1', 2, true), resp('u2', 2, false), resp('u3', 2, true)])
    const res = await llamar()
    expect(res.status).toBe(200)
    const cuerpo = await res.json()
    expect(cuerpo.preguntas.map((p: { indice: number; erraron: number; de: number }) => [p.indice, p.erraron, p.de])).toEqual([[1, 2, 3], [2, 1, 3]])
    expect(JSON.stringify(cuerpo)).not.toMatch(/u1|u2|u3|user/)
    expect(m.duenio).toHaveBeenCalledWith(4, 'irina')
  })

  it('otra docente: 404 y no se lee nada', async () => {
    m.duenio.mockResolvedValue(null)
    expect((await llamar()).status).toBe(404)
    expect(m.sql).not.toHaveBeenCalled()
  })

  it('una tarea que no es de ese grupo (la consulta con el dueño no la trae): 404 y no se leen respuestas', async () => {
    m.sql.mockResolvedValueOnce([])
    expect((await llamar()).status).toBe(404)
    expect(m.sql).toHaveBeenCalledTimes(1)
  })

  it('el dueño se comprueba en las dos consultas (teacher_id)', async () => {
    m.sql.mockResolvedValueOnce([TAREA]).mockResolvedValueOnce([])
    await llamar()
    for (const llamada of m.sql.mock.calls) {
      expect((llamada[0] as string[]).join('?')).toContain('c.teacher_id')
      expect(llamada).toContain('irina')
    }
  })

  it('un invitado o un alumno (sin viewer de docente): 403 y no lee nada', async () => {
    m.viewer.mockResolvedValue(null)
    expect((await llamar()).status).toBe(403)
    expect(m.duenio).not.toHaveBeenCalled()
    expect(m.sql).not.toHaveBeenCalled()
  })

  it('ids basura o fuera de rango: 404 sin tocar nada', async () => {
    for (const [g, t] of [['x', '9'], ['4', 'abc'], ['0', '9'], ['4', '-1'], ['4', '2147483648'], ['1.5', '9']]) {
      expect((await llamar(g, t)).status).toBe(404)
    }
    expect(m.duenio).not.toHaveBeenCalled()
    expect(m.sql).not.toHaveBeenCalled()
  })

  it('una tarea individual cuenta solo a su destinatario (y con uno solo no hay lista)', async () => {
    m.sql.mockResolvedValueOnce([{ ...TAREA, solo_user_id: 'u1' }]).mockResolvedValueOnce([resp('u1', 1, false), resp('u2', 1, false), resp('u3', 1, false)])
    const res = await llamar()
    expect(res.status).toBe(200)
    expect((await res.json()).preguntas).toEqual([])
  })

  it('con dos alumnos alcanzados cuenta a esos dos y no al resto', async () => {
    m.sql.mockResolvedValueOnce([{ ...TAREA, destinatarios: [{ user_id: 'u1' }, { user_id: 'u2' }], para_varios: true }])
      .mockResolvedValueOnce([resp('u1', 1, false), resp('u2', 1, true), resp('u3', 1, false)])
    const { preguntas } = await (await llamar()).json()
    expect(preguntas.map((p: { erraron: number; de: number }) => [p.erraron, p.de])).toEqual([[1, 2]])
  })

  it('la consulta de respuestas lleva LIMIT', async () => {
    m.sql.mockResolvedValueOnce([TAREA]).mockResolvedValueOnce([])
    await llamar()
    expect((m.sql.mock.calls[1][0] as string[]).join('?')).toMatch(/LIMIT/)
  })

  it('si la lectura falla: 500 sin texto técnico', async () => {
    m.sql.mockRejectedValueOnce(new Error('la base se cayó'))
    const res = await llamar()
    expect(res.status).toBe(500)
    expect(JSON.stringify(await res.json())).not.toContain('la base se cayó')
  })
})
