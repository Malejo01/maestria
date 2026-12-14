import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, filaDeLaTarea } = vi.hoisted(() => ({ sqlMock: vi.fn(), filaDeLaTarea: { valor: {} as Record<string, unknown> } }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => ({ id: 'alu', isGuest: false }) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: async (filas: unknown[]) => filas }))
vi.mock('@/lib/pistas-en-tareas-server', () => ({ tieneLa063: async () => false }))

import { GET } from './route'

const params = { params: Promise.resolve({ id: '9' }) }

beforeEach(() => {
  vi.clearAllMocks()
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('FROM classroom_assignments')) return [filaDeLaTarea.valor]
    if (q.includes('FROM quiz_attempts')) return [{ attempts_used: 0 }]
    return []
  })
})

const fila = (selected_topics: unknown) => ({
  id: 9,
  classroom_id: 1,
  opens_at: null,
  due_at: null,
  max_attempts: null,
  classroom_status: 'open',
  teacher_program_id: 3,
  quiz_id: 5,
  title: 'Tarea',
  mode: 'practico',
  question_count: 1,
  questions: [],
  selected_topics,
  pedagogy_context: null,
  subject_name: 'Matemática',
  solo_user_id: null,
  solo_invitacion_id: null,
})

describe('GET /api/student/assignments/[id] · LS16b, forma de los temas', () => {
  it('selected_topics como textos sueltos (filas sembradas a mano): salen como { id, name }', async () => {
    filaDeLaTarea.valor = fila(['Funciones', 'Ecuaciones'])
    const res = await GET(new Request('http://x'), params)
    expect(res.status).toBe(200)
    expect((await res.json()).assignment.selectedTopics).toEqual([
      { id: 'Funciones', name: 'Funciones' },
      { id: 'Ecuaciones', name: 'Ecuaciones' },
    ])
  })

  it('descarta los temas sin nombre y deja los que lo tienen', async () => {
    filaDeLaTarea.valor = fila([{ id: 'a' }, null, '', { id: 'c', name: 'Fracciones' }])
    const res = await GET(new Request('http://x'), params)
    expect((await res.json()).assignment.selectedTopics).toEqual([{ id: 'c', name: 'Fracciones' }])
  })
})
