import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, estado, getViewer, getTeacherViewer } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  estado: { hayColumna: true },
  getViewer: vi.fn(),
  getTeacherViewer: vi.fn(),
}))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getViewer, getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { olvidarLa058 } from '@/lib/borrador-docente-server'
import { GET, POST } from './route'

const cuerpo = {
  teacherProgramId: 3,
  title: 'Cuestionario',
  subjectName: 'Física',
  mode: 'teorico',
  selectedTopics: [{ id: 't', name: 'Tema' }],
  questions: [{ id: 'q1', type: 'true_false', question: 'x', correctAnswer: true }],
}
const textos = () => sqlMock.mock.calls.map(([p]) => (p as TemplateStringsArray).join('?'))
const guardar = (extra: Record<string, unknown> = {}) =>
  POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ ...cuerpo, ...extra }) }))

beforeEach(() => {
  vi.clearAllMocks()
  olvidarLa058()
  estado.hayColumna = true
  getViewer.mockResolvedValue({ id: 'doc', email: 'd@x.com', isGuest: false })
  getTeacherViewer.mockResolvedValue({ id: 'doc', email: 'd@x.com' })
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('information_schema.columns')) return [{ marca: estado.hayColumna }]
    if (q.includes('FROM teacher_programs')) return [{ id: 3 }]
    if (q.includes('INSERT INTO teacher_quizzes')) return [{ id: 77, title: 'Cuestionario' }]
    if (q.includes('SET borrador')) return [{ id: 77 }]
    return []
  })
})

describe('POST /api/teacher/quizzes · AM5 crear como borrador', () => {
  it('con la columna y borrador: true, queda con borrador = true', async () => {
    const res = await guardar({ borrador: true })
    expect(res.status).toBe(200)
    const llamada = sqlMock.mock.calls.find(([p]) => (p as TemplateStringsArray).join('?').includes('SET borrador'))!
    expect(llamada.slice(1)).toEqual([true, 77, 'doc'])
    expect((await res.json()).quiz.borrador).toBe('true')
  })

  it('sin la columna (válvula): se guarda como siempre y no toca borrador', async () => {
    estado.hayColumna = false
    const res = await guardar({ borrador: true })
    expect(res.status).toBe(200)
    expect(textos().some((q) => q.includes('SET borrador'))).toBe(false)
    expect((await res.json()).quiz.borrador).toBeNull()
  })

  it('sin pedir borrador: se guarda normal, aunque haya columna', async () => {
    const res = await guardar()
    expect(res.status).toBe(200)
    expect(textos().some((q) => q.includes('SET borrador'))).toBe(false)
  })
})

describe('auth de /api/teacher/quizzes (los códigos de siempre)', () => {
  it('sin sesión: 401 en la lista y al guardar', async () => {
    getViewer.mockResolvedValue(null)
    expect((await GET(new Request('http://x'))).status).toBe(401)
    expect((await guardar()).status).toBe(401)
  })

  it('con sesión pero sin ser docente: 403 al guardar y lista vacía en el GET', async () => {
    getTeacherViewer.mockResolvedValue(null)
    expect((await guardar()).status).toBe(403)
    const lista = await GET(new Request('http://x'))
    expect(lista.status).toBe(200)
    expect((await lista.json()).quizzes).toEqual([])
  })
})

describe('POST /api/teacher/quizzes · EQB16.1 ids repetidos', () => {
  it('guarda cada pregunta con su id propio', async () => {
    const p = { id: 'q1', type: 'true_false', question: 'x', correctAnswer: true }
    expect((await guardar({ questions: [p, { ...p, question: 'y' }] })).status).toBe(200)
    const llamada = sqlMock.mock.calls.find(([q]) => (q as TemplateStringsArray).join('?').includes('INSERT INTO teacher_quizzes'))!
    const guardadas = llamada.slice(1).find((v) => typeof v === 'string' && v.includes('correctAnswer')) as string
    expect(JSON.parse(guardadas).map((q: { id: string }) => q.id)).toEqual(['q1', 'q1-2'])
  })
})
