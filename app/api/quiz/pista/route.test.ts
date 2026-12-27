import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  getViewer: vi.fn(),
  abrirTareaParaCorregir: vi.fn(),
  tieneLa063: vi.fn(),
  registrarPista: vi.fn(),
  liberarPista: vi.fn(),
  guardAiCall: vi.fn(),
  pensarPista: vi.fn(),
  finish: vi.fn(),
  fail: vi.fn(),
  registrarVerificador: vi.fn(),
  esquemaFallido: vi.fn(),
}))
const db = vi.hoisted(() => ({ filas: [] as unknown[] }))
vi.mock('@/lib/db', () => ({ sql: async () => db.filas }))
vi.mock('@/lib/ai-usage', () => ({ registrarLlamadaDeVerificador: m.registrarVerificador }))
vi.mock('@/lib/auth-session', () => ({ getViewer: m.getViewer }))
vi.mock('@/lib/tarea-alumno-server', () => ({ abrirTareaParaCorregir: m.abrirTareaParaCorregir }))
vi.mock('@/lib/pistas-en-tareas-server', () => ({ tieneLa063: m.tieneLa063, registrarPista: m.registrarPista, liberarPista: m.liberarPista }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall: m.guardAiCall }))
vi.mock('@/lib/pista-ia', () => ({ pensarPista: m.pensarPista }))
vi.mock('@/lib/observability', () => ({ captureAiSchemaFailure: m.esquemaFallido }))

import { base } from '@/lib/pregunta-alumno.ejemplos'
import { evaluateAiRateLimit, type AiBucket } from '@/lib/ai-rate-limit'
import { IaNoDisponibleError } from '@/lib/ia-no-disponible-error'
import { POST } from './route'

const pregunta = { ...base, id: 'q1', type: 'multiple_choice', question: 'Elegí', options: ['A', 'B', 'C'], correctAnswer: 1 }
const delCliente = { ...pregunta, correctAnswer: undefined }
const pedir = (contexto: unknown) => POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ question: delCliente, contexto }) }))
const enTarea = { assignmentId: 7, tipo: 'tarea', pistasEnTareas: true }

beforeEach(() => {
  vi.clearAllMocks()
  m.getViewer.mockResolvedValue({ id: 'ana' })
  m.tieneLa063.mockResolvedValue(true)
  m.abrirTareaParaCorregir.mockResolvedValue({ ok: true, preguntas: [pregunta], tipo: 'tarea', classroomId: 3, intentosUsados: 1 })
  m.registrarPista.mockResolvedValue(true)
  m.guardAiCall.mockResolvedValue({ ok: true, finish: m.finish, fail: m.fail, alRespaldo: undefined })
  m.pensarPista.mockResolvedValue('Pensá en lo que pide el enunciado.')
})

describe('POST /api/quiz/pista en una tarea (AS3)', () => {
  it('registra la pista ANTES de pensarla, en el intento en curso, y usa la pregunta guardada', async () => {
    const orden: string[] = []
    m.registrarPista.mockImplementation(async () => (orden.push('registra'), true))
    m.pensarPista.mockImplementation(async () => (orden.push('piensa'), 'Una pista'))
    const res = await pedir(enTarea)
    expect(res.status).toBe(200)
    expect((await res.json()).pista).toBe('Una pista')
    expect(orden).toEqual(['registra', 'piensa'])
    expect(m.registrarPista).toHaveBeenCalledWith({ userId: 'ana', assignmentId: 7, intentoClave: 2, questionId: 'q1' })
    expect(m.pensarPista.mock.calls[0][0].question.correctAnswer).toBe(1)
  })

  it('la segunda pista de la misma pregunta: 409 y no llama a la IA', async () => {
    m.registrarPista.mockResolvedValue(false)
    const res = await pedir(enTarea)
    expect(res.status).toBe(409)
    expect((await res.json()).error).toBe('Ya pediste la pista de esta pregunta.')
    expect(m.guardAiCall).not.toHaveBeenCalled()
    expect(m.pensarPista).not.toHaveBeenCalled()
  })

  it('quien no es destinatario de la tarea: 403 y nada registrado', async () => {
    m.abrirTareaParaCorregir.mockResolvedValue({ ok: false, status: 403, error: 'Este cuestionario es para otro alumno.' })
    const res = await pedir(enTarea)
    expect(res.status).toBe(403)
    expect(m.registrarPista).not.toHaveBeenCalled()
    expect(m.pensarPista).not.toHaveBeenCalled()
  })

  it('un diagnóstico: 403, aunque el cliente diga que es una tarea', async () => {
    m.abrirTareaParaCorregir.mockResolvedValue({ ok: true, preguntas: [pregunta], tipo: 'diagnostico', classroomId: 3, intentosUsados: 0 })
    const res = await pedir(enTarea)
    expect(res.status).toBe(403)
    expect(m.registrarPista).not.toHaveBeenCalled()
    expect(m.pensarPista).not.toHaveBeenCalled()
  })

  it('sin la 063: 403 sin llamar a la IA ni a la base', async () => {
    m.tieneLa063.mockResolvedValue(false)
    const res = await pedir(enTarea)
    expect(res.status).toBe(403)
    expect(m.abrirTareaParaCorregir).not.toHaveBeenCalled()
    expect(m.pensarPista).not.toHaveBeenCalled()
  })

  it('sin sesión: 401', async () => {
    m.getViewer.mockResolvedValue(null)
    expect((await pedir(enTarea)).status).toBe(401)
    expect(m.registrarPista).not.toHaveBeenCalled()
  })

  it('una pregunta que no es de la tarea: 404', async () => {
    m.abrirTareaParaCorregir.mockResolvedValue({ ok: true, preguntas: [{ ...pregunta, id: 'otra' }], tipo: 'tarea', classroomId: 3, intentosUsados: 0 })
    expect((await pedir(enTarea)).status).toBe(404)
  })

  it('si la IA no da una pista que sirva, se devuelve el cupo', async () => {
    m.pensarPista.mockResolvedValue(null)
    expect((await pedir(enTarea)).status).toBe(422)
    expect(m.liberarPista).toHaveBeenCalledWith({ userId: 'ana', assignmentId: 7, intentoClave: 2, questionId: 'q1' })
  })

  it('si el tope diario de la IA la frena, se devuelve el cupo', async () => {
    m.guardAiCall.mockResolvedValue({ ok: false, response: Response.json({ error: 'tope' }, { status: 429 }) })
    expect((await pedir(enTarea)).status).toBe(429)
    expect(m.liberarPista).toHaveBeenCalled()
  })

  it('la práctica libre sigue igual: sin registrar nada', async () => {
    const res = await pedir({})
    expect(res.status).toBe(200)
    expect(m.registrarPista).not.toHaveBeenCalled()
    expect(m.abrirTareaParaCorregir).not.toHaveBeenCalled()
  })

  it('AS7a: la práctica sin sesión o con invitado no gasta IA (401)', async () => {
    m.getViewer.mockResolvedValue(null)
    expect((await pedir({})).status).toBe(401)
    m.getViewer.mockResolvedValue({ id: 'g1', isGuest: true })
    expect((await pedir({})).status).toBe(401)
    expect(m.guardAiCall).not.toHaveBeenCalled()
    expect(m.pensarPista).not.toHaveBeenCalled()
  })

  it('AS7a: un invitado sí pide pista en una tarea', async () => {
    m.getViewer.mockResolvedValue({ id: 'g1', isGuest: true })
    expect((await pedir(enTarea)).status).toBe(200)
  })

  it('AS8: el guard mira el rol con los topes reales: el invitado en una tarea pasa (no es «exclusiva del panel docente»)', async () => {
    m.getViewer.mockResolvedValue({ id: 'g1', isGuest: true })
    m.guardAiCall.mockImplementation(async ({ bucket }: { bucket: AiBucket }) => {
      const d = evaluateAiRateLimit({ bucket, actor: 'guest', usedInDay: 0, usedInHour: 0, now: new Date() })
      return d.allowed ? { ok: true, finish: m.finish, fail: m.fail, alRespaldo: undefined } : { ok: false, response: Response.json({ error: 'Esta función es exclusiva del panel docente.' }, { status: 403 }) }
    })
    const res = await pedir(enTarea)
    expect(res.status).toBe(200)
    expect((await res.json()).pista).toBeTruthy()
  })

  it('AS8: los 403 de «no hay pistas» llevan motivo; el de «no es tu tarea» no', async () => {
    m.tieneLa063.mockResolvedValue(false)
    expect((await (await pedir(enTarea)).json()).motivo).toBe('sin_pistas')
    m.tieneLa063.mockResolvedValue(true)
    m.abrirTareaParaCorregir.mockResolvedValue({ ok: true, preguntas: [pregunta], tipo: 'diagnostico', classroomId: 3, intentosUsados: 0 })
    expect((await (await pedir(enTarea)).json()).motivo).toBe('sin_pistas')
    m.abrirTareaParaCorregir.mockResolvedValue({ ok: false, status: 403, error: 'Este cuestionario es para otro alumno.' })
    expect((await (await pedir(enTarea)).json()).motivo).toBeUndefined()
  })

  it('AS7a: avisa cuando la pista es la general de estrategia (sin IA)', async () => {
    m.pensarPista.mockImplementation(async (p: { onMedida?: (x: unknown) => void }) => (p.onMedida?.({ deterministica: true }), 'Releé.'))
    expect((await (await pedir(enTarea)).json()).general).toBe(true)
    m.pensarPista.mockResolvedValue('Una pista')
    expect((await (await pedir(enTarea)).json()).general).toBe(false)
  })
})

describe('BA3 · la IA no responde', () => {
  it('con los dos proveedores caídos: 503 con el motivo, sin texto de error para el alumno y el cupo se devuelve', async () => {
    m.pensarPista.mockRejectedValue(new IaNoDisponibleError({ uso: 'pista', proveedor: 'google', modelo: 'gemini-3.1-flash-lite', respaldo: 'claude-haiku-5-5' }))
    const res = await pedir(enTarea)
    expect(res.status).toBe(503)
    expect(await res.json()).toMatchObject({ motivo: 'ia_no_disponible' })
    expect(m.fail).toHaveBeenCalledTimes(1)
    expect(m.liberarPista).toHaveBeenCalledTimes(1)
  })
})

describe('CZ5b · el modelo no devuelve el objeto', () => {
  it('200 con la pista general, el uso anotado, el cupo gastado y el aviso de esquema a Sentry', async () => {
    const error = new Error('No object generated')
    m.pensarPista.mockImplementation(async (p: { onUsage: (u: unknown) => void; onMedida: (x: unknown) => void; onFalloDeObjeto: (e: unknown, f?: string) => void }) => {
      p.onFalloDeObjeto(error, 'length')
      p.onMedida({ deterministica: true })
      p.onUsage({ inputTokens: 5, outputTokens: 800 })
      return 'Releé.'
    })
    const res = await pedir(enTarea)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ pista: 'Releé.', general: true })
    expect(m.finish).toHaveBeenCalledWith({ inputTokens: 5, outputTokens: 800 })
    expect(m.fail).not.toHaveBeenCalled()
    expect(m.liberarPista).not.toHaveBeenCalled()
    expect(m.esquemaFallido).toHaveBeenCalledWith(error, expect.objectContaining({ endpoint: '/api/quiz/pista', fallback: 'heuristic', uso: 'pista', finishReason: 'length' }))
  })
})

describe('BJ2: el costo del chequeo en la ruta', () => {
  it('el chequeo del verificador se anota aparte, a su modelo, y la pista sólo con lo suyo', async () => {
    m.pensarPista.mockImplementation(async (p: { onUsage: (u: unknown) => void; onUsageChequeo: (u: unknown, id: string, uso: string) => void }) => {
      p.onUsageChequeo({ inputTokens: 300, outputTokens: 40 }, 'claude-sonnet-5-5', 'verificar_pregunta')
      p.onUsageChequeo({ inputTokens: 100, outputTokens: 10 }, 'claude-haiku-5-5', 'pista')
      p.onUsage({ inputTokens: 1000, outputTokens: 200 })
      return 'Una pista'
    })
    expect((await pedir({})).status).toBe(200)
    expect(m.registrarVerificador).toHaveBeenCalledTimes(1)
    expect(m.registrarVerificador).toHaveBeenCalledWith({ userId: 'ana', isGuest: false, model: 'claude-sonnet-5-5', ok: true, usage: { inputTokens: 300, outputTokens: 40 } })
    expect(m.finish).toHaveBeenCalledWith({ inputTokens: 700, outputTokens: 160, totalTokens: 860 })
  })

  it('si pensarPista lanza después de pagar un chequeo, ese chequeo se anota una sola vez', async () => {
    m.pensarPista.mockImplementation(async (p: { onUsageChequeo: (u: unknown, id: string, uso: string) => void }) => {
      p.onUsageChequeo({ inputTokens: 300, outputTokens: 40 }, 'claude-sonnet-5-5', 'verificar_pregunta')
      throw new Error('cayó')
    })
    expect((await pedir({})).status).toBe(500)
    expect(m.registrarVerificador).toHaveBeenCalledTimes(1)
  })

  it('sin chequeo del verificador, la pista se anota entera como antes', async () => {
    m.pensarPista.mockImplementation(async (p: { onUsage: (u: unknown) => void }) => (p.onUsage({ inputTokens: 5, outputTokens: 2 }), 'Una pista'))
    await pedir({})
    expect(m.registrarVerificador).not.toHaveBeenCalled()
    expect(m.finish).toHaveBeenCalledWith({ inputTokens: 5, outputTokens: 2 })
  })
})

describe('EQC6.1 · la pista de una tarea desde la pantalla de otra persona', () => {
  it('409 con su código: no le gasta la pista a quien está ahora', async () => {
    const res = await POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ question: delCliente, contexto: enTarea, duenio: 'beto' }) }))
    expect(res.status).toBe(409)
    expect((await res.json()).codigo).toBe('resultado_de_otra_cuenta')
    expect(m.registrarPista).not.toHaveBeenCalled()
    expect(m.pensarPista).not.toHaveBeenCalled()
  })
  it('con el dueño de verdad, como siempre', async () => {
    const res = await POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ question: delCliente, contexto: enTarea, duenio: 'ana' }) }))
    expect(res.status).toBe(200)
  })
})

describe('EQC6.2 · la pista de quien cambió de id', () => {
  it('un invitado unido a quien pide la sigue pidiendo', async () => {
    db.filas = [{ uno: 1 }]
    const res = await POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ question: delCliente, contexto: enTarea, duenio: 'viejo' }) }))
    db.filas = []
    expect(res.status).toBe(200)
  })
})
