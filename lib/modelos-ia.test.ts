/**
 * AH2/AH3 con el AI SDK de verdad (`generateObject`) y modelos simulados de
 * `ai/test`: cero llamadas reales. Los casos borde de la resolución están en
 * modelos-ia.respaldo.test.ts.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MockLanguageModelV3 } from 'ai/test'
import { generateObject } from 'ai'
import { z } from 'zod'

const mocks = vi.hoisted(() => ({ porId: {} as Record<string, unknown>, captureMessage: vi.fn() }))
vi.mock('@ai-sdk/google', () => ({ createGoogleGenerativeAI: () => (id: string) => mocks.porId[`google:${id}`] }))
vi.mock('@ai-sdk/anthropic', () => ({ createAnthropic: () => (id: string) => mocks.porId[`anthropic:${id}`] }))
vi.mock('@ai-sdk/gateway', () => ({ createGateway: () => (id: string) => mocks.porId[`gateway:${id}`] }))
vi.mock('@sentry/nextjs', () => ({ captureMessage: mocks.captureMessage }))

import { AI_MODEL } from '@/lib/ai-model'
import { MODEL_PRICING_USD_PER_MTOK } from '@/lib/ai-usage'
import { CATALOGO, USOS_IA, esfuerzoPara, modeloPara, reiniciarAvisosDeModelos, verificadorApagado } from '@/lib/modelos-ia'

const esquema = z.object({ n: z.number() })
const respuesta = (texto: string) => ({
  content: [{ type: 'text' as const, text: texto }],
  finishReason: { unified: 'stop' as const, raw: 'stop' },
  usage: { inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 1, text: 1, reasoning: 0 } },
  warnings: [],
})
const apiError = (statusCode: number, message = 'boom') => Object.assign(new Error(message), { name: 'AI_APICallError', statusCode, isRetryable: false })

let principal: MockLanguageModelV3
let respaldo: MockLanguageModelV3
const ENV = { GOOGLE_GENERATIVE_AI_API_KEY: 'g', AI_GATEWAY_API_KEY: 'k' }

beforeEach(() => {
  reiniciarAvisosDeModelos()
  mocks.captureMessage.mockReset()
  principal = new MockLanguageModelV3({ provider: 'google', modelId: AI_MODEL, doGenerate: async () => respuesta('{"n":1}') })
  respaldo = new MockLanguageModelV3({ provider: 'gateway', modelId: 'anthropic/claude-haiku-5-5', doGenerate: async () => respuesta('{"n":2}') })
  mocks.porId = { [`google:${AI_MODEL}`]: principal, 'gateway:anthropic/claude-haiku-5-5': respaldo }
})

const pedir = (env: Record<string, string | undefined>, alRespaldo?: () => void) =>
  generateObject({ model: modeloPara('pista', { alRespaldo }, env).modelo, schema: esquema, prompt: 'x', maxRetries: 0 })

describe('registro con el SDK real', () => {
  it('sin variables ni claves: el objeto del proveedor, sin envoltorio', () => {
    expect(modeloPara('pista', {}, { GOOGLE_GENERATIVE_AI_API_KEY: 'g' }).modelo).toBe(principal)
  })

  it('todo el catálogo tiene precio, con el id sin prefijo', () => {
    for (const par of CATALOGO) expect(MODEL_PRICING_USD_PER_MTOK[par.split('/')[1]], par).toBeDefined()
  })

  it('variable válida: ese modelo y ese id', () => {
    const r = modeloPara('pista', {}, { ...ENV, MAESTRIA_MODELO_PISTA: 'anthropic/claude-haiku-5-5', MAESTRIA_MODELO_RESPALDO: 'ninguno' })
    expect(r).toMatchObject({ id: 'claude-haiku-5-5', proveedor: 'anthropic' })
  })

  it('variable inválida: lo de hoy y un solo aviso a Sentry', () => {
    const env = { ...ENV, MAESTRIA_MODELO_PISTA: 'openai/gpt' }
    expect(modeloPara('pista', {}, env).id).toBe(AI_MODEL)
    modeloPara('pista', {}, env)
    expect(mocks.captureMessage).toHaveBeenCalledTimes(1)
  })
})

describe('respaldo con generateObject', () => {
  it('principal 429 → respaldo → éxito, y se anota el respaldo', async () => {
    principal.doGenerate = async () => { throw apiError(429, 'RESOURCE_EXHAUSTED') }
    const alRespaldo = vi.fn()
    const r = await pedir(ENV, alRespaldo)
    expect(r.object).toEqual({ n: 2 })
    expect(alRespaldo).toHaveBeenCalledWith(expect.objectContaining({ a: 'claude-haiku-5-5' }))
  })

  it('principal 503 → respaldo', async () => {
    principal.doGenerate = async () => { throw apiError(503) }
    expect((await pedir(ENV)).object).toEqual({ n: 2 })
  })

  it('sin crédito → respaldo', async () => {
    principal.doGenerate = async () => { throw apiError(400, 'Your prepayment credits are depleted') }
    expect((await pedir(ENV)).object).toEqual({ n: 2 })
  })

  it('los dos fallan → IaNoDisponibleError (BA3), con el error del respaldo como causa', async () => {
    principal.doGenerate = async () => { throw apiError(500, 'principal') }
    respaldo.doGenerate = async () => { throw apiError(500, 'respaldo') }
    const error = await pedir(ENV).catch((e) => e)
    expect(error).toMatchObject({ name: 'IaNoDisponibleError' })
    expect(String((error.cause as Error).message)).toContain('respaldo')
  })

  it('error de esquema: sin respaldo', async () => {
    principal.doGenerate = async () => respuesta('{"n":"no es un número"}')
    await expect(pedir(ENV)).rejects.toThrow()
    expect(respaldo.doGenerateCalls).toHaveLength(0)
  })

  it('400 por prompt inválido: sin respaldo', async () => {
    principal.doGenerate = async () => { throw apiError(400, 'invalid argument') }
    await expect(pedir(ENV)).rejects.toThrow('invalid argument')
    expect(respaldo.doGenerateCalls).toHaveLength(0)
  })

  it('sin clave de respaldo: sin respaldo', async () => {
    principal.doGenerate = async () => { throw apiError(429) }
    await expect(pedir({ GOOGLE_GENERATIVE_AI_API_KEY: 'g' })).rejects.toThrow('boom')
    expect(respaldo.doGenerateCalls).toHaveLength(0)
  })

  it('con los reintentos del SDK (maxRetries por defecto) el principal se golpea una vez y se anota un solo respaldo', async () => {
    let golpesAlPrincipal = 0
    principal.doGenerate = async () => { golpesAlPrincipal++; throw apiError(503, 'principal') }
    respaldo.doGenerate = async () => { throw apiError(503, 'respaldo') }
    const alRespaldo = vi.fn()
    const modelo = modeloPara('pista', { alRespaldo }, ENV).modelo
    await expect(generateObject({ model: modelo, schema: esquema, prompt: 'x' })).rejects.toThrow()
    expect(golpesAlPrincipal).toBe(1)
    expect(alRespaldo).toHaveBeenCalledTimes(1)
    // El respaldo sí puede reintentarse (2 reintentos del SDK), pero sin volver al principal.
    expect(respaldo.doGenerateCalls.length).toBeLessThanOrEqual(3)
  })

  it('un error de validación con «timeout» en el texto no dispara respaldo', async () => {
    principal.doGenerate = async () => { throw Object.assign(new Error('Type validation failed: timeout'), { name: 'AI_TypeValidationError' }) }
    await expect(pedir(ENV)).rejects.toThrow('timeout')
    expect(respaldo.doGenerateCalls).toHaveLength(0)
  })

  it('401 y 403 no disparan respaldo aunque el texto diga billing o quota', async () => {
    for (const status of [401, 403]) {
      principal.doGenerate = async () => { throw apiError(status, 'billing quota exceeded your current quota') }
      await expect(pedir(ENV)).rejects.toThrow('billing')
    }
    expect(respaldo.doGenerateCalls).toHaveLength(0)
  })

  it('el respaldo avisa cómo terminó (ok con tokens) para cerrar su fila', async () => {
    principal.doGenerate = async () => { throw apiError(429) }
    const terminar = vi.fn()
    await generateObject({ model: modeloPara('pista', { alRespaldo: () => terminar }, ENV).modelo, schema: esquema, prompt: 'x', maxRetries: 0 })
    expect(terminar).toHaveBeenCalledWith(expect.objectContaining({ ok: true, usage: { inputTokens: 1, outputTokens: 1 } }))
  })
})

describe('uso «ayuda» (AN5)', () => {
  it('sin variable queda en el modelo de siempre y con la variable usa Haiku', () => {
    expect(USOS_IA).toContain('ayuda')
    expect(modeloPara('ayuda', {}, ENV).id).toBe(AI_MODEL)
    expect(modeloPara('ayuda', {}, { ...ENV, MAESTRIA_MODELO_AYUDA: 'anthropic/claude-haiku-5-5' }).id).toBe('claude-haiku-5-5')
  })
})

describe('uso «verificar_pregunta» (AS0)', () => {
  it('es un uso y, sin variable, sigue el mismo defecto que los demás', () => {
    expect(USOS_IA).toContain('verificar_pregunta')
    expect(modeloPara('verificar_pregunta', {}, ENV).id).toBe(AI_MODEL)
    expect(modeloPara('verificar_pregunta', {}, { ...ENV, MAESTRIA_MODELO_VERIFICAR_PREGUNTA: 'anthropic/claude-haiku-5-5' }).id).toBe('claude-haiku-5-5')
  })
  it('«ninguno» lo apaga; otro valor, no', () => {
    expect(verificadorApagado({})).toBe(false)
    expect(verificadorApagado({ MAESTRIA_MODELO_VERIFICAR_PREGUNTA: 'ninguno' })).toBe(true)
    expect(verificadorApagado({ MAESTRIA_MODELO_VERIFICAR_PREGUNTA: ' Ninguno ' })).toBe(true)
    expect(verificadorApagado({ MAESTRIA_MODELO_VERIFICAR_PREGUNTA: 'anthropic/claude-haiku-5-5' })).toBe(false)
  })
  it('el esfuerzo se lee igual que el de los demás usos', () => {
    expect(esfuerzoPara('verificar_pregunta', {})).toBe('ninguno')
    expect(esfuerzoPara('verificar_pregunta', { MAESTRIA_ESFUERZO_VERIFICAR_PREGUNTA: 'bajo' })).toBe('bajo')
  })
})

describe('uso «extraer_preguntas» (BB1)', () => {
  it('sin variable, el defecto de siempre; con variable, el que se pide', () => {
    expect(USOS_IA).toContain('extraer_preguntas')
    expect(modeloPara('extraer_preguntas', {}, ENV).id).toBe(AI_MODEL)
    expect(modeloPara('extraer_preguntas', {}, { ...ENV, MAESTRIA_MODELO_EXTRAER_PREGUNTAS: 'anthropic/claude-haiku-5-5' }).id).toBe('claude-haiku-5-5')
  })
})
