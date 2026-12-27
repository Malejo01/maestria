import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS313 · P4. La respuesta del GET de la tarea no cambia cuando el tipo y el conteo de intentos
 * pasan a la consulta principal. El «DB» de acá responde por el texto de la consulta, así que
 * el mismo test vale para la forma anterior (3-4 consultas) y la nueva (2).
 */
const { sqlMock, datos } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  datos: { titulo: 'Tarea', tipo: 'tarea' as string | null, usados: 0, maxIntentos: null as number | null, cerrada: false },
}))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => ({ id: 'alu', isGuest: false }) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: async (filas: unknown[]) => filas }))
vi.mock('@/lib/pistas-en-tareas-server', () => ({ tieneLa063: async () => true }))

import { GET } from './route'

const params = { params: Promise.resolve({ id: '9' }) }

const filaPrincipal = () => ({
  id: 9,
  classroom_id: 1,
  opens_at: null,
  due_at: null,
  max_attempts: datos.maxIntentos,
  classroom_status: datos.cerrada ? 'closed' : 'open',
  teacher_program_id: 3,
  quiz_id: 5,
  title: 'Tarea',
  mode: 'practico',
  question_count: 1,
  questions: [
    { id: 'q1', type: 'multiple_choice', question: '2+2', options: ['3', '4'], correctAnswer: '4', explanation: 'x', topicId: 't', topicName: 'Suma' },
  ],
  selected_topics: [{ id: 't', name: 'Suma' }],
  pedagogy_context: null,
  subject_name: 'Matemática',
  solo_user_id: null,
  solo_invitacion_id: null,
  // Lo que trae la consulta nueva; la anterior lo ignora y lo pide aparte.
  tipo: datos.tipo,
  attempts_used: datos.usados,
})

beforeEach(() => {
  vi.clearAllMocks()
  datos.tipo = 'tarea'
  datos.usados = 0
  datos.maxIntentos = null
  datos.cerrada = false
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('SELECT tipo FROM teacher_quizzes')) return [{ tipo: datos.tipo }]
    if (q.includes('FROM classroom_assignments')) return [filaPrincipal()]
    if (q.includes('FROM quiz_attempts')) return [{ attempts_used: datos.usados }]
    return []
  })
})

describe('GET /api/student/assignments/[id] · forma de la respuesta', () => {
  it('tarea abierta: todos los campos, sin la respuesta correcta', async () => {
    datos.usados = 1
    const res = await GET(new Request('http://x'), params)
    expect(res.status).toBe(200)
    const { assignment } = await res.json()
    expect(Object.keys(assignment).sort()).toEqual(
      ['attemptsUsed', 'classroomId', 'dueAt', 'duenio', 'id', 'maxAttempts', 'mode', 'opensAt', 'pistasEnTareas', 'questionCount', 'questions', 'quizId', 'selectedTopics', 'state', 'subjectName', 'teacherProgramId', 'tipo', 'title'].sort(),
    )
    expect(assignment).toMatchObject({
      id: 9,
      quizId: 5,
      duenio: 'alu',
      tipo: 'tarea',
      pistasEnTareas: true,
      classroomId: 1,
      teacherProgramId: 3,
      title: 'Tarea',
      subjectName: 'Matemática',
      mode: 'practico',
      questionCount: 1,
      attemptsUsed: 1,
      opensAt: null,
      dueAt: null,
      maxAttempts: null,
      state: 'disponible',
      selectedTopics: [{ id: 't', name: 'Suma' }],
    })
    expect(JSON.stringify(assignment.questions)).not.toContain('correctAnswer')
    expect(assignment.questions[0].explanation).toBe('')
  })

  it('un diagnóstico sale como tipo diagnostico', async () => {
    datos.tipo = 'diagnostico'
    const res = await GET(new Request('http://x'), params)
    expect((await res.json()).assignment.tipo).toBe('diagnostico')
  })

  it('sin la columna tipo (sin la 027) o con un valor raro: tarea', async () => {
    for (const t of [null, 'otra-cosa']) {
      datos.tipo = t
      const res = await GET(new Request('http://x'), params)
      expect((await res.json()).assignment.tipo).toBe('tarea')
    }
  })

  it('sin intentos: 403 con el estado, los intentos usados y la ventana', async () => {
    datos.usados = 2
    datos.maxIntentos = 2
    const res = await GET(new Request('http://x'), params)
    expect(res.status).toBe(403)
    expect(await res.json()).toMatchObject({ state: 'sin_intentos', attemptsUsed: 2, maxAttempts: 2, opensAt: null, dueAt: null })
  })

  it('grupo cerrado: 403 cerrada', async () => {
    datos.cerrada = true
    const res = await GET(new Request('http://x'), params)
    expect(res.status).toBe(403)
    expect((await res.json()).state).toBe('cerrada')
  })

  it('no es del aula: 404 y no sigue consultando', async () => {
    sqlMock.mockImplementation(async () => [])
    const res = await GET(new Request('http://x'), params)
    expect(res.status).toBe(404)
    expect(sqlMock).toHaveBeenCalledTimes(1)
  })

  it('P4: una abierta hace 1 consulta a la base (la principal; los destinatarios van aparte)', async () => {
    const res = await GET(new Request('http://x'), params)
    expect(res.status).toBe(200)
    expect(sqlMock).toHaveBeenCalledTimes(1)
  })
})
