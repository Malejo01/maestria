import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * AK1 · un alumno con cuenta practica sólo los temas que su docente abrió.
 * Proveedor simulado (`ai` mockeado): ningún test llama a un modelo de verdad.
 */
const { generateQuizSpy, generateObject, generateText, guardAiCall, guardFinish, guardFail, sqlMock, getViewer, gruposDelInvitado, temasAbiertosParaElAlumno } = vi.hoisted(() => ({
  generateQuizSpy: vi.fn(),
  generateObject: vi.fn(),
  generateText: vi.fn(),
  guardAiCall: vi.fn(),
  guardFinish: vi.fn(),
  guardFail: vi.fn(),
  sqlMock: vi.fn(),
  getViewer: vi.fn(),
  gruposDelInvitado: vi.fn(),
  temasAbiertosParaElAlumno: vi.fn(),
}))

vi.mock('ai', () => ({ generateObject, generateText }))
vi.mock('@ai-sdk/google', () => ({ createGoogleGenerativeAI: () => (model: string) => ({ modelId: model }) }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall }))
vi.mock('@/lib/observability', () => ({ captureAiSchemaFailure: vi.fn(), captureRouteFailure: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getViewer }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaGenerar: vi.fn() }))
vi.mock('@/lib/fichas-server', () => ({ perfilSinRomper: vi.fn() }))
vi.mock('@/lib/autodidacta-server', () => ({ accesoParaGenerar: vi.fn().mockResolvedValue({ personal: false }), registrarUso: vi.fn() }))
vi.mock('@/lib/practica-invitado-server', () => ({ gruposDelInvitado }))
vi.mock('@/lib/practica-temas-server', () => ({ temasAbiertosParaElAlumno }))
vi.mock('@/lib/quiz-generation', async (original) => {
  const real = await original<typeof import('@/lib/quiz-generation')>()
  generateQuizSpy.mockImplementation(real.generateQuiz)
  return { ...real, generateQuiz: generateQuizSpy }
})

import { PRACTICA_TEMAS } from '@/lib/textos'
import { POST } from './route'


function pedido(body: Record<string, unknown> = {}) {
  return new Request('http://x/api/generate-quiz', {
    method: 'POST',
    body: JSON.stringify({
      subject: 'Matemática',
      subjectSource: 'teacher',
      teacherProgramId: 7,
      topics: [{ id: 't-ecuaciones', name: 'Ecuaciones' }],
      mode: 'practico',
      questionCount: 3,
      nivel: 'Secundario',
      grado: '4to Año',
      questionTypes: ['multiple_choice'],
      origen: 'practica-grupo',
      ...body,
    }),
  })
}

const pregunta = (n: number) => ({
  id: `g${n}`,
  topic: 't-ecuaciones',
  topicName: 'Ecuaciones',
  question: `¿Cuánto vale x en x + ${n} = ${n + 1}?`,
  explanation: 'Restamos en los dos lados.',
  type: 'multiple_choice' as const,
  options: ['0', '1', '2', '3'],
  correctAnswer: 1,
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  getViewer.mockResolvedValue({ id: 'ana', role: 'ALUMNO', isGuest: false, displayName: 'Ana', email: 'ana@example.com' })
  sqlMock.mockResolvedValue([])
  temasAbiertosParaElAlumno.mockResolvedValue(['t-ecuaciones'])
  guardAiCall.mockResolvedValue({ ok: true, viewer: {}, actor: 'alumno', finish: guardFinish, fail: guardFail })
  generateObject.mockResolvedValue({ object: { questions: [pregunta(1), pregunta(2), pregunta(3)] }, usage: {} })
})

describe('AK1 · el alumno con cuenta y los temas abiertos', () => {
  it('un tema abierto genera', async () => {
    const res = await POST(pedido())
    expect(res.status).toBe(200)
    expect(temasAbiertosParaElAlumno).toHaveBeenCalledWith('ana', 7)
    expect(generateObject).toHaveBeenCalled()
  })

  it('un tema cerrado es 403, lo dice y no gasta', async () => {
    const res = await POST(pedido({ topics: [{ id: 't-funciones', name: 'Funciones' }] }))
    expect(res.status).toBe(403)
    const cuerpo = (await res.json()) as { questions: unknown[]; error: string; rechazadaPorGrupo: string }
    expect(cuerpo.error).toBe(PRACTICA_TEMAS.alumno.rechazo)
    expect(cuerpo.rechazadaPorGrupo).toBe('tema_cerrado')
    expect(guardAiCall).not.toHaveBeenCalled()
    expect(generateObject).not.toHaveBeenCalled()
  })

  it('sin límite (todo el temario abierto o sin la 056): cualquier tema', async () => {
    temasAbiertosParaElAlumno.mockResolvedValue(null)
    const res = await POST(pedido({ topics: [{ id: 't-funciones', name: 'Funciones' }] }))
    expect(res.status).toBe(200)
  })

  it('si la lectura falla, sigue (no es un límite de gasto)', async () => {
    temasAbiertosParaElAlumno.mockRejectedValue(new Error('base caída'))
    const res = await POST(pedido({ topics: [{ id: 't-funciones', name: 'Funciones' }] }))
    expect(res.status).toBe(200)
  })

  it('el docente que prueba su propia materia no pasa por este límite', async () => {
    getViewer.mockResolvedValue({ id: 'doc1', role: 'DOCENTE', isGuest: false, displayName: 'Doc', email: 'doc@example.com' })
    await POST(pedido({ topics: [{ id: 't-funciones', name: 'Funciones' }] }))
    expect(temasAbiertosParaElAlumno).not.toHaveBeenCalled()
  })

  it('sin origen de práctica del grupo (otro cuestionario, a reforzar, etc.) un tema cerrado sigue andando como antes', async () => {
    const res = await POST(pedido({ origen: undefined, topics: [{ id: 't-funciones', name: 'Funciones' }] }))
    expect(res.status).toBe(200)
    expect(temasAbiertosParaElAlumno).not.toHaveBeenCalled()
  })

  it('sin programa de grupo (práctica libre propia) no se consulta nada', async () => {
    await POST(pedido({ teacherProgramId: undefined, subjectSource: 'core' }))
    expect(temasAbiertosParaElAlumno).not.toHaveBeenCalled()
  })
})
