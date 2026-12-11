import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS302 · la revancha de un error (abre uso de IA; la usan alumnos e invitados). Sin sesión o sin
 * cupo no se llama al modelo; el camino feliz devuelve una pregunta con el id propio; si falla el
 * formato estructurado se prueba con texto; si todo falla se cierra la fila de uso como fallida.
 * Con la IA simulada: no se llama a ningún modelo.
 *
 * Esta base no valida entradas en la ruta (lo hacen LS280 y LS295 en sus ramas); acá no se prueban 400.
 */
const m = vi.hoisted(() => ({
  guardOk: true,
  fin: vi.fn(),
  fallo: vi.fn(),
  guard: vi.fn(),
  generateObject: vi.fn(),
  generateText: vi.fn(),
}))

vi.mock('ai', () => ({ generateObject: m.generateObject, generateText: m.generateText }))
vi.mock('@/lib/modelos-ia', () => ({ modeloPara: () => ({ modelo: { modelId: 'simulado' } }) }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall: m.guard }))
vi.mock('@/lib/observability', () => ({ captureAiSchemaFailure: vi.fn(), captureRouteFailure: vi.fn() }))

import { POST } from './route'

const PREGUNTA = { question: '¿Cuánto es 2 + 2?', options: ['3', '4', '5', '6'], correctAnswer: 1, explanation: '¡Bien!' }
const cuerpo = {
  question: '¿Cuánto es 1 + 1?',
  selectedAnswer: 0,
  correctAnswer: 1,
  options: ['3', '2', '5', '6'],
  topic: 't1',
  topicName: 'Sumas',
  subject: 'Matemática',
  nivel: 'primario',
  grado: '3',
}
const pedir = (c: unknown = cuerpo) => POST(new Request('http://x.test/api/quiz/revancha', { method: 'POST', body: JSON.stringify(c) }))

beforeEach(() => {
  m.guardOk = true
  m.fin.mockReset().mockResolvedValue(undefined)
  m.fallo.mockReset().mockResolvedValue(undefined)
  m.guard.mockReset().mockImplementation(async () =>
    m.guardOk
      ? { ok: true, finish: m.fin, fail: m.fallo, alRespaldo: undefined }
      : { ok: false, response: new Response(JSON.stringify({ error: 'Necesitás entrar' }), { status: 401 }) },
  )
  m.generateObject.mockReset().mockResolvedValue({ object: PREGUNTA, usage: { inputTokens: 10, outputTokens: 20 } })
  m.generateText.mockReset().mockResolvedValue({ text: JSON.stringify(PREGUNTA), usage: { inputTokens: 5, outputTokens: 5 } })
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('POST /api/quiz/revancha', () => {
  it('sin sesión o sin cupo: devuelve la respuesta del guard y no llama al modelo', async () => {
    m.guardOk = false
    const res = await pedir()
    expect(res.status).toBe(401)
    expect(m.generateObject).not.toHaveBeenCalled()
    expect(m.generateText).not.toHaveBeenCalled()
  })

  it('abre el uso en el cupo de feedback, con el nivel del pedido normalizado (LS280)', async () => {
    await pedir()
    expect(m.guard).toHaveBeenCalledWith(expect.objectContaining({ bucket: 'feedback', uso: 'revancha', nivel: 'Primario' }))
  })

  it('camino feliz: una pregunta de opción múltiple y el uso se cierra con los tokens', async () => {
    const res = await pedir()
    expect(res.status).toBe(200)
    const { question } = await res.json()
    expect(question).toMatchObject({ type: 'multiple_choice', topic: 't1', topicName: 'Sumas', question: PREGUNTA.question, correctAnswer: 1 })
    expect(question.id).toMatch(/^revancha-/)
    expect(m.fin).toHaveBeenCalledTimes(1)
    expect(m.fallo).not.toHaveBeenCalled()
    expect(m.generateText).not.toHaveBeenCalled()
  })

  it('el prompt lleva la opción elegida y la correcta, no un id ni un nombre', async () => {
    await pedir()
    const { system } = m.generateObject.mock.calls[0][0]
    expect(system).toContain('Opción que eligió por error: "3"')
    expect(system).toContain('Respuesta correcta: "2"')
  })

  it('si falla el formato estructurado, prueba con texto y suma los tokens de las dos', async () => {
    m.generateObject.mockRejectedValue(new Error('no matchea el esquema'))
    const res = await pedir()
    expect(res.status).toBe(200)
    expect((await res.json()).question.question).toBe(PREGUNTA.question)
    expect(m.generateText).toHaveBeenCalledTimes(1)
    expect(m.fin).toHaveBeenCalledTimes(1)
  })

  it('si el texto tampoco se puede leer: 500 amable y la fila queda como fallida', async () => {
    m.generateObject.mockRejectedValue(new Error('no matchea'))
    m.generateText.mockResolvedValue({ text: 'sin json', usage: undefined })
    const res = await pedir()
    expect(res.status).toBe(500)
    expect((await res.json()).error).toBeTruthy()
    expect(m.fallo).toHaveBeenCalledTimes(1)
    expect(m.fin).not.toHaveBeenCalled()
  })

  it('el cuerpo roto no abre uso de IA ni llama al modelo', async () => {
    const res = await POST(new Request('http://x.test/api/quiz/revancha', { method: 'POST', body: 'no es json' }))
    expect(res.status).toBeGreaterThanOrEqual(400)
    expect(m.generateObject).not.toHaveBeenCalled()
  })
})
