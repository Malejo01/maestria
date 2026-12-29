import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS429 · /api/generate-quiz (camino JSON, sin stream) con un pedido grande: hasta 50 preguntas. Con el modelo simulado:
 * se reparte en llamadas parejas (LS409), salen todas, el uso de TODAS las llamadas queda en UNA sola fila de ai_usage_log
 * (un solo `finish`), y una parte que corta por `length` se parte en mitades y el pedido sale igual.
 */
const { generateObject, generateText, guardFinish, guardFail, guardAiCall, sqlMock, getViewer, paramsDePracticaExtra } = vi.hoisted(() => ({
  generateObject: vi.fn(),
  generateText: vi.fn(),
  guardFinish: vi.fn(),
  guardFail: vi.fn(),
  guardAiCall: vi.fn(),
  sqlMock: vi.fn(),
  getViewer: vi.fn(),
  paramsDePracticaExtra: vi.fn(),
}))

vi.mock('ai', () => ({ generateObject, generateText }))
vi.mock('@ai-sdk/google', () => ({ createGoogleGenerativeAI: () => (model: string) => ({ modelId: model }) }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall }))
vi.mock('@/lib/observability', () => ({ captureAiSchemaFailure: vi.fn(), captureRouteFailure: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getViewer }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaGenerar: vi.fn() }))
vi.mock('@/lib/fichas-server', () => ({ perfilSinRomper: vi.fn() }))
vi.mock('@/lib/autodidacta-server', () => ({ accesoParaGenerar: vi.fn(async () => ({ personal: false })), registrarUso: vi.fn() }))
vi.mock('@/lib/practica-extra-server', () => ({ paramsDePracticaExtra, marcarPracticaExtraGenerada: async () => true }))

import { POST } from './route'

/** Una palabra distinta por pregunta, sin números: la dedup por plantilla no confunde dos enunciados. */
const palabra = (n: number) => {
  let s = ''
  let k = n + 1
  while (k > 0) {
    s = String.fromCharCode(97 + ((k - 1) % 26)) + s
    k = Math.floor((k - 1) / 26)
  }
  return `${s}${s}${s}`.replace(/(.)\1\1\1/g, '$1$1')
}
let contador = 0
const pregunta = () => {
  contador++
  const w = palabra(contador * 7)
  return {
    id: `x${contador}`, topic: 't1', topicName: 'Álgebra', explanation: 'Porque sí.', type: 'multiple_choice' as const,
    question: `Describí el concepto ${w} del álgebra`, options: [`Uno ${w}`, `Dos ${w}`, `Tres ${w}`, `Cuatro ${w}`], correctAnswer: 1,
  }
}
const cantidadPedida = (args: { schemaDescription: string }) => Number(args.schemaDescription.match(/exactamente (\d+) preguntas/)?.[1] ?? 0)
const USO = { inputTokens: 100, outputTokens: 50 }
const responde = async (args: { schemaDescription: string }) => ({ object: { questions: Array.from({ length: cantidadPedida(args) }, pregunta) }, usage: USO })

const pedido = (extra: Record<string, unknown> = {}) =>
  new Request('http://localhost/api/generate-quiz', {
    method: 'POST',
    body: JSON.stringify({ subject: 'Matemática', topics: [{ id: 't1', name: 'Álgebra' }], mode: 'practico', questionCount: 50, nivel: 'Secundario', grado: '4to Año', questionTypes: ['multiple_choice'], ...extra }),
  })

const VERIFICADOR_ANTES = process.env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA
beforeEach(() => {
  vi.clearAllMocks()
  generateObject.mockReset()
  generateText.mockReset()
  generateText.mockRejectedValue(new Error('sin respaldo de texto'))
  process.env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA = 'ninguno'
  contador = 0
  for (const m of ['log', 'warn', 'error'] as const) vi.spyOn(console, m).mockImplementation(() => {})
  getViewer.mockResolvedValue(null)
  sqlMock.mockResolvedValue([])
  guardAiCall.mockResolvedValue({ ok: true, viewer: { id: 'u1', role: 'ALUMNO', isGuest: false, displayName: 'A', email: 'a@b.c' }, actor: 'alumno', finish: guardFinish, fail: guardFail })
})
afterEach(() => {
  vi.restoreAllMocks()
  if (VERIFICADOR_ANTES === undefined) delete process.env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA
  else process.env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA = VERIFICADOR_ANTES
})

describe('POST /api/generate-quiz · 50 preguntas por el camino JSON', () => {
  it('se reparte en 5 llamadas de 10 y salen las 50, distintas', async () => {
    generateObject.mockImplementation(responde)
    const res = await POST(pedido())
    expect(res.status).toBe(200)
    const { questions } = (await res.json()) as { questions: { question: string }[] }
    expect(questions).toHaveLength(50)
    expect(new Set(questions.map((q) => q.question)).size).toBe(50)
    expect(generateObject.mock.calls.map(([a]) => cantidadPedida(a))).toEqual([10, 10, 10, 10, 10])
  })

  it('el uso de las 5 llamadas queda anotado en UNA sola fila (un solo finish con la suma)', async () => {
    generateObject.mockImplementation(responde)
    await POST(pedido())
    expect(guardFinish).toHaveBeenCalledTimes(1)
    expect(guardFinish).toHaveBeenCalledWith(expect.objectContaining({ inputTokens: 500, outputTokens: 250 }))
    expect(guardFail).not.toHaveBeenCalled()
  })

  it('una parte que corta por length se parte en mitades, el pedido sale y el gasto del corte también se anota', async () => {
    let cortado = false
    generateObject.mockImplementation(async (args: { schemaDescription: string }) => {
      if (!cortado) {
        cortado = true
        throw Object.assign(new Error('No object generated: could not parse the response.'), { finishReason: 'length', usage: { inputTokens: 100, outputTokens: 8000 } })
      }
      return responde(args)
    })
    const res = await POST(pedido())
    expect(res.status).toBe(200)
    expect(((await res.json()) as { questions: unknown[] }).questions).toHaveLength(50)
    expect(generateObject.mock.calls.map(([a]) => cantidadPedida(a)).sort((a, b) => a - b)).toEqual([5, 5, 10, 10, 10, 10, 10])
    expect(generateText).not.toHaveBeenCalled()
    expect(guardFinish).toHaveBeenCalledTimes(1)
    // La que cortó (100 / 8000) más las 6 que salieron bien (4 enteras y 2 mitades, 100 / 50 cada una).
    expect(guardFinish).toHaveBeenCalledWith(expect.objectContaining({ inputTokens: 700, outputTokens: 8300 }))
  })

  it('una parte que falla del todo: la ruta responde error y cierra la fila UNA vez, con lo gastado', async () => {
    generateObject.mockImplementation(async (args: { schemaDescription: string; prompt: string }) => {
      if (String(args.prompt).includes('parte 1 de 5')) throw Object.assign(new Error('No object generated: JSON roto'), { usage: { inputTokens: 100, outputTokens: 8000 } })
      return responde(args)
    })
    const res = await POST(pedido())
    expect(res.status).toBeGreaterThanOrEqual(500)
    expect(guardFail).toHaveBeenCalledTimes(1)
    expect(guardFinish).not.toHaveBeenCalled()
    // Lo que gastó la parte caída (y las hermanas que alcanzaron a terminar) queda anotado en la fila.
    const gastado = guardFail.mock.calls[0][0] as { outputTokens?: number } | undefined
    expect(gastado?.outputTokens ?? 0).toBeGreaterThanOrEqual(8000)
  })
})

describe('práctica extra con un pedido grande', () => {
  it('la tarea pide 30: se reparte y sale completa, con un solo finish', async () => {
    getViewer.mockResolvedValue({ id: 'guest_ana', role: 'ALUMNO', isGuest: true, displayName: 'Ana', email: null })
    paramsDePracticaExtra.mockResolvedValue({
      params: { subject: 'Álgebra', subjectUnits: [], topics: [{ id: 't1', name: 'Álgebra' }], mode: 'practico', previousQuestions: [], questionCount: 30, nivel: 'Superior', carrera: 'Sistemas', difficulty: 'intermedio', explicitQuestionTypes: ['multiple_choice'], teacherProgramId: 7 },
      docente: { id: 'docente-x', email: 'd@ejemplo.com' },
      classroomId: 4,
    })
    generateObject.mockImplementation(responde)
    const res = await POST(new Request('http://x/api/generate-quiz', { method: 'POST', body: JSON.stringify({ practicaExtraId: 31 }) }))
    expect(res.status).toBe(200)
    expect(((await res.json()) as { questions: unknown[] }).questions).toHaveLength(30)
    expect(generateObject.mock.calls.map(([a]) => cantidadPedida(a))).toEqual([10, 10, 10])
    expect(guardFinish).toHaveBeenCalledTimes(1)
    expect(guardFinish).toHaveBeenCalledWith(expect.objectContaining({ inputTokens: 300, outputTokens: 150 }))
  })
})
