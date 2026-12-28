import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * CG6 · GET /api/teacher/quizzes suma «a quién se mandó» a cada tarea: UNA consulta agrupada más, solo de la docente
 * dueña, con tope, y nada de eso en `?resumen=1`.
 */
const { sqlMock, getViewer, getTeacherViewer, con052 } = vi.hoisted(() => ({ sqlMock: vi.fn(), getViewer: vi.fn(), getTeacherViewer: vi.fn(), con052: { valor: true } }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getViewer, getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/destinatarios-server', () => ({ tieneLa052: async () => con052.valor }))

import { GET } from './route'
import { TOPE_DE_MANDADAS } from '@/lib/tarea-docente'

const tarea = (id: number) => ({
  id, user_id: 'doc', teacher_program_id: 3, title: `T${id}`, subject_name: 'Física', mode: 'teorico', status: 'saved',
  selected_topics: [], question_count: 1, questions: [{ id: 'q' }], pedagogy_context: null, created_at: new Date('2026-12-01T10:00:00Z'), updated_at: null, tipo: null, borrador: null,
})
const FILAS_DE_MANDADAS = [
  { teacher_quiz_id: 1, classroom_id: 10, name: '3.º B', due_at: new Date('2026-12-26T02:59:00Z'), opens_at: new Date('2026-12-21T11:00:00Z'), individual: false, para_varios: false, destinatarios: 0 },
  { teacher_quiz_id: 2, classroom_id: 10, name: '3.º B', due_at: null, opens_at: null, individual: false, para_varios: true, destinatarios: 3 },
]
const textos = () => sqlMock.mock.calls.map(([p]) => (p as TemplateStringsArray).join('?'))

beforeEach(() => {
  vi.clearAllMocks()
  con052.valor = true
  getViewer.mockResolvedValue({ id: 'doc', email: 'd@x.com', isGuest: false })
  getTeacherViewer.mockResolvedValue({ id: 'doc', email: 'd@x.com' })
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => (partes.join('?').includes('FROM classroom_assignments') ? FILAS_DE_MANDADAS : [tarea(1), tarea(2), tarea(3)]))
})

describe('GET /api/teacher/quizzes · CG6 mandadas', () => {
  it('hace exactamente UNA consulta más que la lista sola, sin una por tarea', async () => {
    await GET(new Request('http://x/api/teacher/quizzes?resumen=1'))
    const base = sqlMock.mock.calls.length
    sqlMock.mockClear()
    await GET(new Request('http://x/api/teacher/quizzes'))
    expect(sqlMock.mock.calls.length).toBe(base + 1)
    // y con muchas más tareas, sigue siendo la misma cantidad
    sqlMock.mockClear()
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) =>
      partes.join('?').includes('FROM classroom_assignments') ? FILAS_DE_MANDADAS : Array.from({ length: 40 }, (_, i) => tarea(i + 1)))
    await GET(new Request('http://x/api/teacher/quizzes'))
    expect(sqlMock.mock.calls.length).toBe(base + 1)
  })

  it('cada tarea trae sus mandadas: todo el grupo, tres alumnos y nunca', async () => {
    const { quizzes } = await (await GET(new Request('http://x/api/teacher/quizzes'))).json()
    expect(quizzes[0].mandadas).toEqual([{ classroomId: 10, grupo: '3.º B', hasta: '2026-12-26T02:59:00.000Z', desde: '2026-12-21T11:00:00.000Z', alumnos: null }])
    expect(quizzes[1].mandadas).toEqual([{ classroomId: 10, grupo: '3.º B', hasta: null, desde: null, alumnos: 3 }])
    expect(quizzes[2].mandadas).toEqual([])
  })

  it('la consulta es solo de la docente dueña (sus grupos y sus tareas), con tope y sin GROUP BY (los destinatarios se agregan en un LATERAL)', async () => {
    await GET(new Request('http://x/api/teacher/quizzes'))
    const i = textos().findIndex((q) => q.includes('FROM classroom_assignments'))
    const [, ...valores] = sqlMock.mock.calls[i]
    const q = textos()[i]
    expect(q).toMatch(/c\.teacher_id = \?/)
    expect(q).toMatch(/user_id = \?\)/)
    expect(q).not.toMatch(/GROUP BY/)
    expect(q).toMatch(/CROSS JOIN LATERAL/)
    expect(q).toMatch(/LIMIT \?/)
    expect(valores).toEqual(['doc', 'doc', null, null, TOPE_DE_MANDADAS])
  })

  it('la consulta pide cuándo abre y ordena por lo más reciente antes del tope', async () => {
    await GET(new Request('http://x/api/teacher/quizzes'))
    const q = textos().find((t) => t.includes('FROM classroom_assignments'))!
    expect(q).toMatch(/a\.opens_at/)
    expect(q).toMatch(/ORDER BY a\.created_at DESC/)
    expect(q).not.toMatch(/ORDER BY a\.teacher_quiz_id/)
    expect(q.indexOf('ORDER BY')).toBeLessThan(q.indexOf('LIMIT'))
  })

  it('?resumen=1 no cambia: ni consulta de asignaciones ni campo mandadas', async () => {
    const res = await GET(new Request('http://x/api/teacher/quizzes?resumen=1'))
    expect(textos().some((q) => q.includes('classroom_assignments'))).toBe(false)
    expect((await res.json()).quizzes[0]).not.toHaveProperty('mandadas')
  })

  it('sin la 052 no se lee la tabla de destinatarios', async () => {
    con052.valor = false
    await GET(new Request('http://x/api/teacher/quizzes'))
    expect(textos().some((q) => q.includes('classroom_assignment_alumnos'))).toBe(false)
  })

  it('si el resumen falla, la lista sale igual y sin el campo', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      if (partes.join('?').includes('FROM classroom_assignments')) throw new Error('boom')
      return [tarea(1)]
    })
    const res = await GET(new Request('http://x/api/teacher/quizzes'))
    expect(res.status).toBe(200)
    expect((await res.json()).quizzes[0]).not.toHaveProperty('mandadas')
  })

  it('otra docente: las filas se piden con SU id y la respuesta solo trae sus tareas', async () => {
    getTeacherViewer.mockResolvedValue({ id: 'otra', email: 'o@x.com' })
    getViewer.mockResolvedValue({ id: 'otra', email: 'o@x.com', isGuest: false })
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => (partes.join('?').includes('FROM classroom_assignments') ? [] : []))
    const res = await GET(new Request('http://x/api/teacher/quizzes'))
    expect((await res.json()).quizzes).toEqual([])
    for (const [, ...valores] of sqlMock.mock.calls) expect(valores).not.toContain('doc')
  })

  const filaOculta = (modalidad: string | null) => ({ teacher_quiz_id: 1, classroom_id: 10, name: 'Física', subject_name: 'Física', due_at: null, opens_at: null, individual: false, para_varios: false, destinatarios: 0, total: 24, nombres: ['Ana', 'Ana'], modalidad })
  const mandadasCon = async (fila: Record<string, unknown>) => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => (partes.join('?').includes('FROM classroom_assignments') ? [fila] : [tarea(1)]))
    return (await (await GET(new Request('http://x/api/teacher/quizzes'))).json()).quizzes[0].mandadas
  }
  it('EQB1.3 · docente particular y grupo llamado como la materia: va el total exacto y los nombres, uno por destinatario', async () => {
    expect(await mandadasCon(filaOculta('particular'))).toEqual([{ classroomId: 10, grupo: 'Física', hasta: null, desde: null, alumnos: null, oculto: true, total: 24, nombres: ['Ana', 'Ana'] }])
  })
  it.each([['curso'], ['ambas'], [null]])('EQB1.3 · con modalidad %s queda con el nombre del grupo, como hoy', async (modalidad) => {
    const [m] = await mandadasCon(filaOculta(modalidad as string | null))
    expect(m).not.toHaveProperty('oculto')
    expect(m.grupo).toBe('Física')
  })
  it('EQB1.3 · la modalidad no suma una consulta: viene en la misma', async () => {
    await GET(new Request('http://x/api/teacher/quizzes'))
    expect(textos().filter((q) => q.includes("'modalidad'")).length).toBe(1)
    expect(textos().some((q) => q.includes('FROM users WHERE id'))).toBe(false)
  })
})
