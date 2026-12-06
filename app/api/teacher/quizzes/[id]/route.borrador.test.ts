import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, estado, getViewer, getTeacherViewer } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  estado: { hayColumna: true, borrador: 'true' as string | null, hayFila: true },
  getViewer: vi.fn(),
  getTeacherViewer: vi.fn(),
}))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getViewer, getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/teacher-quizzes-server', () => ({ getQuizImpact: async () => ({ assignments: [], totalAttempts: 0, totalStudents: 0, requiresDecision: false }) }))

import { olvidarLa058 } from '@/lib/borrador-docente-server'
import { BORRADOR } from '@/lib/textos'
import { PATCH, POST } from './route'

const textos = () => sqlMock.mock.calls.map(([p]) => (p as TemplateStringsArray).join('?'))
const params = { params: Promise.resolve({ id: '5' }) }
const existente = { id: 5, user_id: 'doc', teacher_program_id: 1, title: 'T', subject_name: 'M', mode: 'teorico', status: 'saved', selected_topics: [], question_count: 1, questions: [{ id: 'q1' }], pedagogy_context: null }

beforeEach(() => {
  vi.clearAllMocks()
  olvidarLa058()
  estado.hayColumna = true
  estado.borrador = 'true'
  estado.hayFila = true
  getViewer.mockResolvedValue({ id: 'doc', email: 'd@x.com', isGuest: false })
  getTeacherViewer.mockResolvedValue({ id: 'doc', email: 'd@x.com' })
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('information_schema.columns')) return [{ marca: estado.hayColumna }]
    if (q.includes("->> 'borrador'")) return [{ borrador: estado.borrador }]
    if (q.includes('SET borrador')) return estado.hayFila ? [{ id: 5 }] : []
    if (q.includes('UPDATE teacher_quizzes')) return [{ ...existente }]
    if (q.includes('FROM teacher_quizzes')) return [existente]
    return []
  })
})

const patch = (cuerpo: Record<string, unknown>) => PATCH(new Request('http://x', { method: 'PATCH', body: JSON.stringify(cuerpo) }), params)

describe('PATCH /api/teacher/quizzes/[id] · AM5', () => {
  it('«Listo: guardar» (borrador: false) lo pasa a listo', async () => {
    const res = await patch({ questions: [{ id: 'q1' }], borrador: false })
    expect(res.status).toBe(200)
    const llamada = sqlMock.mock.calls.find(([p]) => (p as TemplateStringsArray).join('?').includes('SET borrador'))!
    expect(llamada.slice(1)).toEqual([false, 5, 'doc'])
    expect((await res.json()).quiz.borrador).toBeNull()
  })

  it('editar las preguntas de un borrador no lo pasa a listo', async () => {
    const res = await patch({ questions: [{ id: 'q1', question: 'nueva' }] })
    expect(res.status).toBe(200)
    expect(textos().some((q) => q.includes('SET borrador'))).toBe(false)
    expect((await res.json()).quiz.borrador).toBe('true')
  })

  it('nunca vuelve a borrador por un PATCH', async () => {
    await patch({ borrador: true })
    const llamada = sqlMock.mock.calls.find(([p]) => (p as TemplateStringsArray).join('?').includes('SET borrador'))
    expect(llamada).toBeUndefined()
  })

  it('sin la 058, guardar anda como antes', async () => {
    estado.hayColumna = false
    const res = await patch({ questions: [{ id: 'q1' }], borrador: false })
    expect(res.status).toBe(200)
    expect(textos().some((q) => q.includes('SET borrador'))).toBe(false)
  })
})

describe('PATCH · más reglas del borrador', () => {
  it('un borrador no pasa a pending_share: 409', async () => {
    const res = await patch({ status: 'pending_share' })
    expect(res.status).toBe(409)
    expect((await res.json()).error).toBe(BORRADOR.noSePuede)
  })

  it('si «Listo: guardar» no tocó ninguna fila del docente: 404', async () => {
    estado.hayFila = false
    const res = await patch({ borrador: false })
    expect(res.status).toBe(404)
  })

  it('si no se pudo saber si es borrador: 503, no «no es borrador»', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      const q = partes.join('?')
      if (q.includes("->> 'borrador'")) throw new Error('caída')
      return [existente]
    })
    expect((await patch({ status: 'pending_share' })).status).toBe(503)
  })

  it('sin sesión 401, sin ser docente 403', async () => {
    getViewer.mockResolvedValue(null)
    expect((await patch({})).status).toBe(401)
    getViewer.mockResolvedValue({ id: 'a', isGuest: false })
    getTeacherViewer.mockResolvedValue(null)
    expect((await patch({})).status).toBe(403)
  })
})

describe('POST /api/teacher/quizzes/[id] (duplicar) · AM5', () => {
  it('un borrador no se duplica', async () => {
    const res = await POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ action: 'duplicate' }) }), params)
    expect(res.status).toBe(409)
    expect((await res.json()).error).toBe(BORRADOR.noSePuede)
  })
})
