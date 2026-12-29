import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, getViewer, getTeacherViewer } = vi.hoisted(() => ({ sqlMock: vi.fn(), getViewer: vi.fn(), getTeacherViewer: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getViewer, getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/plan-del-curso-server', () => ({ cursosSinPlan: async () => ({ materias: [], grupos: [] }) }))

import { olvidarLa058 } from '@/lib/borrador-docente-server'
import { POST } from './route'

/** L47 · C587: una tarea que no es borrador no se guarda con preguntas sin terminar. */
const buena = { id: 'q1', type: 'multiple_choice', question: '¿Cuánto es 2 + 2?', options: ['4', '5'], correctAnswer: 0 }
const crear = (cuerpo: Record<string, unknown>) =>
  POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ teacherProgramId: 1, title: 'T', subjectName: 'M', selectedTopics: [{ id: 't', name: 'T' }], ...cuerpo }) }))
const inserto = () => sqlMock.mock.calls.some(([p]) => (p as TemplateStringsArray).join('?').includes('INSERT INTO teacher_quizzes'))

beforeEach(() => {
  vi.clearAllMocks()
  olvidarLa058()
  getViewer.mockResolvedValue({ id: 'doc', email: 'd@x.com', isGuest: false })
  getTeacherViewer.mockResolvedValue({ id: 'doc', email: 'd@x.com' })
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('information_schema.columns')) return [{ marca: true }]
    if (q.includes('SET borrador')) return [{ id: 5 }]
    if (q.includes('FROM teacher_programs')) return [{ id: 1 }]
    if (q.includes('INSERT INTO teacher_quizzes')) return [{ id: 5 }]
    return []
  })
})

describe('POST /api/teacher/quizzes · C587', () => {
  it.each([
    ['enunciado vacío', { ...buena, question: '  ' }, 'Pregunta 2: completá el enunciado.'],
    ['opción correcta vacía', { ...buena, options: ['', '5'] }, 'Pregunta 2: completá la opción A.'],
    ['opción incorrecta vacía', { ...buena, options: ['4', ' '] }, 'Pregunta 2: completá la opción B.'],
    ['sin respuesta correcta', { id: 'q', type: 'short_answer', question: '¿?', acceptedAnswers: [] }, 'Pregunta 2: completá la respuesta correcta.'],
  ])('%s: 400 y no escribe', async (_, mala, error) => {
    const res = await crear({ questions: [buena, mala] })
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe(error)
    expect(inserto()).toBe(false)
  })

  it('un borrador sí se puede guardar incompleto', async () => {
    const res = await crear({ questions: [{ ...buena, question: '' }], borrador: true })
    expect(res.status).toBe(200)
    expect(inserto()).toBe(true)
  })

  it('completa, se guarda', async () => {
    expect((await crear({ questions: [buena] })).status).toBe(200)
  })
})
