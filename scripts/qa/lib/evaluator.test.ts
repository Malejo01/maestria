/**
 * AJ1 · el evaluador usa el modelo del registro. Proveedores y `generateObject` simulados: cero llamadas.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  claveDelGateway: undefined as string | undefined,
  idsPedidos: [] as string[],
  llamadas: [] as Record<string, unknown>[],
  respuesta: undefined as unknown,
  error: undefined as unknown,
}))

vi.mock('@sentry/nextjs', () => ({ captureMessage: () => {} }))
vi.mock('@ai-sdk/google', () => ({ createGoogleGenerativeAI: () => (id: string) => ({ provider: 'google', modelId: id }) }))
vi.mock('@ai-sdk/anthropic', () => ({ createAnthropic: () => (id: string) => ({ provider: 'anthropic', modelId: id }) }))
vi.mock('@ai-sdk/gateway', () => ({
  createGateway: (o: { apiKey?: string }) => (id: string) => {
    mocks.claveDelGateway = o.apiKey
    mocks.idsPedidos.push(id)
    return { specificationVersion: 'v3', provider: 'gateway', modelId: id, supportedUrls: {}, doGenerate: async () => ({}), doStream: async () => ({}) }
  },
}))
vi.mock('ai', async (original) => ({
  ...((await original()) as object),
  generateObject: async (args: Record<string, unknown>) => {
    mocks.llamadas.push(args)
    if (mocks.error) throw mocks.error
    return mocks.respuesta
  },
}))

import { ClaveRechazadaError, estimateCostUsd, evaluate, requireApiKey, resolverModeloDelFlag, usageDelSdk } from './evaluator'
import { personaById } from '../../../lib/qa/personas'

const persona = personaById('superior-matematica-sistemas')
const base = {
  persona,
  materia: 'Matemática',
  groundTruth: { text: 'PROGRAMA', unitCount: 1, hasProfessionalContext: true, units: [] },
  questions: [
    { id: 'q1', topic: 't', topicName: 'T', question: '¿2+2?', explanation: '', type: 'true_false' as const, correctAnswer: true },
    { id: 'q2', topic: 't', topicName: 'T', question: '¿3+3?', explanation: '', type: 'true_false' as const, correctAnswer: true },
  ],
}

beforeEach(() => {
  mocks.claveDelGateway = undefined
  mocks.idsPedidos.length = 0
  mocks.llamadas.length = 0
  mocks.error = undefined
  mocks.respuesta = {
    object: {
      findings: [
        { dimension: 'adecuacion_programa', severity: 'critical', questionIndex: 1, justification: 'Fuera de programa.' },
        { dimension: 'adecuacion_nivel', severity: 'minor', questionIndex: 9, justification: 'Índice inexistente.' },
      ],
      summary: 'Resumen.',
    },
    usage: { inputTokens: 1_000_000, outputTokens: 100_000, inputTokenDetails: { noCacheTokens: 200_000, cacheReadTokens: 700_000, cacheWriteTokens: 100_000 } },
  }
  vi.unstubAllEnvs()
  for (const k of ['ANTHROPIC_API_KEY', 'AI_GATEWAY_API_KEY', 'MAESTRIA_MODELO_EVALUAR_CALIDAD']) vi.stubEnv(k, '')
})

describe('evaluate por el gateway', () => {
  it('sin clave de Claude: error ruidoso y ninguna llamada', async () => {
    await expect(evaluate(base)).rejects.toThrow(/ANTHROPIC_API_KEY o AI_GATEWAY_API_KEY/)
    expect(mocks.llamadas).toHaveLength(0)
    expect(() => requireApiKey({})).toThrow()
    expect(() => requireApiKey({ GOOGLE_GENERATIVE_AI_API_KEY: 'g' })).toThrow()
  })

  it('usa el modelo del registro (Opus 5 por el gateway), cachea el prefijo y marca source model', async () => {
    vi.stubEnv('AI_GATEWAY_API_KEY', 'clave-de-prueba')
    const r = await evaluate(base)
    expect(mocks.claveDelGateway).toBe('clave-de-prueba')
    expect(mocks.idsPedidos).toEqual(['anthropic/claude-opus-5'])
    const messages = mocks.llamadas[0].messages as { role: string; providerOptions?: unknown }[]
    expect(messages[0]).toMatchObject({ role: 'system', providerOptions: { anthropic: { cacheControl: { type: 'ephemeral' } } } })
    expect(r.findings).toHaveLength(1)
    expect(r.findings[0]).toMatchObject({ source: 'model', severity: 'critical', questionIndex: 1 })
    expect(r.droppedFindings).toBe(1)
    expect(r.dimensionsEvaluated).toContain('situacion_profesional')
  })

  it('--model pisa el del registro y el costo sale de lib/ai-usage (Opus 5 a 5/25, caché 0,1x y 1,25x)', async () => {
    vi.stubEnv('AI_GATEWAY_API_KEY', 'k')
    const r = await evaluate({ ...base, model: 'claude-sonnet-5-5' })
    expect(mocks.idsPedidos).toEqual(['anthropic/claude-sonnet-5-5'])
    // Sonnet 2/10: 0,2M·2 + 0,7M·2·0,1 + 0,1M·2·1,25 + 0,1M·10 = 0,4 + 0,14 + 0,25 + 1
    expect(r.costUsd).toBeCloseTo(1.79, 6)
  })

  it('--model inválido (errata o de otro proveedor) corta con mensaje claro, sin llamar', async () => {
    vi.stubEnv('AI_GATEWAY_API_KEY', 'k')
    await expect(evaluate({ ...base, model: 'claude-opus-55' })).rejects.toThrow(/no es un modelo de Claude del catálogo/)
    await expect(evaluate({ ...base, model: 'google/gemini-2.5-flash' })).rejects.toThrow(/Válidos/)
    expect(mocks.llamadas).toHaveLength(0)
    expect(resolverModeloDelFlag('claude-opus-5')).toBe('anthropic/claude-opus-5')
  })

  it('un 401 del proveedor se vuelve ClaveRechazadaError (la corrida se frena sin seguir)', async () => {
    vi.stubEnv('AI_GATEWAY_API_KEY', 'k')
    mocks.error = Object.assign(new Error('Unauthenticated'), { statusCode: 401 })
    await expect(evaluate(base)).rejects.toBeInstanceOf(ClaveRechazadaError)
  })

  it('el gateway sin clave (sin código de estado) también es ClaveRechazadaError', async () => {
    vi.stubEnv('AI_GATEWAY_API_KEY', 'k')
    mocks.error = new Error('Unauthenticated request. To authenticate, set the AI_GATEWAY_API_KEY environment variable')
    await expect(evaluate(base)).rejects.toBeInstanceOf(ClaveRechazadaError)
  })

  it('otros errores pasan tal cual', async () => {
    vi.stubEnv('AI_GATEWAY_API_KEY', 'k')
    mocks.error = Object.assign(new Error('boom'), { statusCode: 500 })
    await expect(evaluate(base)).rejects.toThrow('boom')
  })
})

describe('costos', () => {
  it('estimateCostUsd: un modelo sin precio se cobra al más caro del evaluador', () => {
    const uso = { inputTokens: 1_000_000, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 }
    expect(estimateCostUsd('claude-sonnet-5-5', uso)).toBe(2)
    expect(estimateCostUsd('modelo-que-no-existe', uso)).toBe(5)
  })

  it('usageDelSdk separa la caché del total para no cobrarla dos veces', () => {
    expect(usageDelSdk({ inputTokens: 1000, outputTokens: 10, inputTokenDetails: { cacheReadTokens: 600 } })).toEqual({
      inputTokens: 400,
      outputTokens: 10,
      cacheReadTokens: 600,
      cacheWriteTokens: 0,
    })
    expect(usageDelSdk(undefined)).toEqual({ inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 })
  })
})
