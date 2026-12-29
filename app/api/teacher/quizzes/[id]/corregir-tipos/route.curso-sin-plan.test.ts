import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L40-c · Con el plan vencido, corregir con IA solo preguntas de temas del programa del curso, con la materia guardada. */
const { sqlMock, proponer, area, bloqueo, cursos } = vi.hoisted(() => ({ sqlMock: vi.fn(), proponer: vi.fn(), area: vi.fn(), bloqueo: vi.fn(), cursos: vi.fn() }))

vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'doc', email: 'd@x.com' }) }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaGenerar: bloqueo }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: async () => true, cursosDeLaDocente: cursos }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall: async () => ({ ok: true, finish: vi.fn(), fail: vi.fn() }) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/ai-usage', () => ({ sumUsage: () => undefined }))
vi.mock('@/lib/area-para-generar-server', () => ({ areaDeLaMateria: area }))
vi.mock('@/lib/corregir-tipos-server', () => ({ proponerCorrecciones: proponer, crearGenerarConGemini: () => vi.fn() }))
// Toda pregunta queda marcada y sin regla: hace falta la IA.
vi.mock('@/lib/corregir-tipos', () => ({ preguntasMarcadas: (p: unknown[]) => p.map((_, indice) => ({ indice, problema: 'x' })), correccionPorRegla: () => null }))

import { POST } from './route'

let tema = { topic: 't1', topicName: 'Secuencias' }
let materiaDelCuestionario = 100
const corregir = () => POST(new Request('http://x', { method: 'POST' }), { params: Promise.resolve({ id: '5' }) })

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('MAESTRIA_INSTITUCIONES', '1')
  vi.stubEnv('MAESTRIA_INSTITUCIONES_CURSOS', '1')
  vi.stubEnv('MAESTRIA_PILOTO_GRATIS_HASTA', '2099-01-01')
  tema = { topic: 't1', topicName: 'Secuencias' }
  materiaDelCuestionario = 100
  bloqueo.mockResolvedValue(Response.json({ error: 'plan' }, { status: 402 }))
  cursos.mockResolvedValue([{ id: 1, programaId: 5 }])
  area.mockResolvedValue(null)
  proponer.mockResolvedValue([])
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('programa_compartido_id = ANY')) return [{ materia_id: 100, grupo_id: null }]
    if (q.includes('FROM teacher_quizzes')) return [{ id: 5, teacher_program_id: materiaDelCuestionario, subject_name: 'Cocina casera', questions: [{ id: 'q1', question: 'x', ...tema }] }]
    if (q.includes('FROM teacher_programs')) return [{ subject_name: 'Didáctica', units: [{ id: 'u1', topics: [{ id: 't1', name: 'Secuencias' }] }], nivel: 'Superior', grado: null, pedagogy_profile: null }]
    return []
  })
})

describe('POST corregir-tipos · curso del instituto con el plan vencido', () => {
  it('corrige, con la materia guardada', async () => {
    expect((await corregir()).status).toBe(200)
    expect(area).toHaveBeenCalledWith(100, 'Didáctica')
  })

  it('un tema fuera del programa o una materia ajena al curso: 402 sin IA', async () => {
    tema = { topic: 'z', topicName: 'Tortas' }
    expect((await corregir()).status).toBe(402)
    tema = { topic: 't1', topicName: 'Secuencias' }
    materiaDelCuestionario = 200
    expect((await corregir()).status).toBe(402)
    expect(proponer).not.toHaveBeenCalled()
  })

  it('con el plan al día, como siempre', async () => {
    bloqueo.mockResolvedValue(null)
    expect((await corregir()).status).toBe(200)
    expect(area).toHaveBeenCalledWith(100, 'Cocina casera')
  })
})
