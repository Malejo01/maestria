import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, estado, getViewer, getTeacherViewer } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  estado: { borrador: null as string | null, guardadas: [] as unknown[] },
  getViewer: vi.fn(),
  getTeacherViewer: vi.fn(),
}))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getViewer, getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/teacher-quizzes-server', () => ({ getQuizImpact: async () => ({ assignments: [], totalAttempts: 0, totalStudents: 0, requiresDecision: false }) }))

import { olvidarLa058 } from '@/lib/borrador-docente-server'
import { PATCH } from './route'

/** L47 · C587. */
const buena = { id: 'q1', type: 'multiple_choice', question: '¿Cuánto es 2 + 2?', options: ['4', '5'], correctAnswer: 0 }
const vacia = { ...buena, id: 'q2', question: '' }
const patch = (cuerpo: Record<string, unknown>) =>
  PATCH(new Request('http://x', { method: 'PATCH', body: JSON.stringify(cuerpo) }), { params: Promise.resolve({ id: '5' }) })
const escribio = () => sqlMock.mock.calls.some(([p]) => /UPDATE teacher_quizzes|INSERT INTO teacher_quizzes/.test((p as TemplateStringsArray).join('?')))

beforeEach(() => {
  vi.clearAllMocks()
  olvidarLa058()
  estado.borrador = null
  estado.guardadas = [buena]
  getViewer.mockResolvedValue({ id: 'doc', email: 'd@x.com', isGuest: false })
  getTeacherViewer.mockResolvedValue({ id: 'doc', email: 'd@x.com' })
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    const fila = { id: 5, user_id: 'doc', teacher_program_id: 1, title: 'T', subject_name: 'M', mode: 'teorico', status: 'saved', selected_topics: [], question_count: estado.guardadas.length, questions: estado.guardadas, borrador: estado.borrador }
    if (q.includes('information_schema.columns')) return [{ marca: true }]
    if (q.includes('SET borrador')) return [{ id: 5 }]
    if (q.includes('UPDATE teacher_quizzes')) return [fila]
    if (q.includes('FROM teacher_quizzes')) return [fila]
    return []
  })
})

describe('PATCH /api/teacher/quizzes/[id] · C587', () => {
  it('una tarea lista no acepta una pregunta que queda sin enunciado', async () => {
    const res = await patch({ questions: [{ ...buena, question: ' ' }] })
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe('Pregunta 1: completá el enunciado.')
    expect(escribio()).toBe(false)
  })

  it('una opción incorrecta vacía tampoco; si ya estaba así y no se toca, no traba', async () => {
    const res = await patch({ questions: [{ ...buena, options: ['4', ''] }] })
    expect((await res.json()).error).toBe('Pregunta 1: completá la opción B.')
    estado.guardadas = [{ ...buena, options: ['4', ''] }, buena]
    expect((await patch({ questions: estado.guardadas })).status).toBe(200)
  })

  it('tampoco como copia', async () => {
    const res = await patch({ questions: [{ ...buena, options: ['', '5'] }], strategy: 'copy' })
    expect(res.status).toBe(400)
    expect(escribio()).toBe(false)
  })

  it('un borrador se guarda incompleto, pero «Listo: guardar» no', async () => {
    estado.borrador = 'true'
    estado.guardadas = [vacia]
    expect((await patch({ questions: [vacia] })).status).toBe(200)
    sqlMock.mockClear()
    const res = await patch({ questions: [vacia], borrador: false })
    expect(res.status).toBe(400)
    expect(escribio()).toBe(false)
  })

  it('«Listo: guardar» sin mandar preguntas revisa las guardadas', async () => {
    estado.borrador = 'true'
    estado.guardadas = [vacia]
    expect((await patch({ borrador: false })).status).toBe(400)
  })

  it('una pregunta vieja que ya estaba así, sin tocar, no traba el resto', async () => {
    estado.guardadas = [vacia, buena]
    expect((await patch({ questions: [vacia, { ...buena, explanation: 'nueva' }] })).status).toBe(200)
    expect((await patch({ title: 'Otro nombre' })).status).toBe(200)
  })

  it('tampoco si estaba guardada con el id repetido (llega con el id ya separado)', async () => {
    estado.guardadas = [buena, { ...vacia, id: 'q1' }]
    expect((await patch({ questions: [{ ...buena, explanation: 'nueva' }, { ...vacia, id: 'q1-2' }] })).status).toBe(200)
  })
})
