/**
 * AJ1 · el uso `evaluar_calidad` es Claude y nunca cae a Gemini. Proveedores simulados: cero llamadas.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const captureMessage = vi.fn()
vi.mock('@sentry/nextjs', () => ({ captureMessage: (...a: unknown[]) => captureMessage(...a) }))
vi.mock('@ai-sdk/google', () => ({ createGoogleGenerativeAI: () => (id: string) => ({ provider: 'google', modelId: id }) }))
vi.mock('@ai-sdk/anthropic', () => ({
  createAnthropic: () => (id: string) => ({ specificationVersion: 'v3', provider: 'anthropic', modelId: id, supportedUrls: {}, doGenerate: async () => ({}), doStream: async () => ({}) }),
}))
vi.mock('@ai-sdk/gateway', () => ({
  createGateway: () => (id: string) => ({ specificationVersion: 'v3', provider: 'gateway', modelId: id, supportedUrls: {}, doGenerate: async () => ({}), doStream: async () => ({}) }),
}))

import { MODEL_PRICING_USD_PER_MTOK } from '@/lib/ai-usage'
import { CATALOGO, evaluadorDeCalidad, idModeloPara, MENSAJE_SIN_CLAVE_DE_CLAUDE, modeloPara, reiniciarAvisosDeModelos, viaDeClaude } from '@/lib/modelos-ia'

beforeEach(() => {
  captureMessage.mockClear()
  reiniciarAvisosDeModelos()
})

describe('evaluar_calidad', () => {
  it('sin ninguna clave de Claude: error ruidoso, nunca Gemini', () => {
    expect(() => modeloPara('evaluar_calidad', {}, {})).toThrow(/ANTHROPIC_API_KEY o AI_GATEWAY_API_KEY/)
    expect(() => idModeloPara('evaluar_calidad', {})).toThrow(MENSAJE_SIN_CLAVE_DE_CLAUDE)
    expect(() => evaluadorDeCalidad({})).toThrow()
  })

  it('con sólo la clave de Google sigue sin servir', () => {
    expect(() => modeloPara('evaluar_calidad', {}, { GOOGLE_GENERATIVE_AI_API_KEY: 'g' })).toThrow()
  })

  it('con el gateway: Opus 5 por defecto, vía gateway, sin respaldo', () => {
    const m = modeloPara('evaluar_calidad', {}, { AI_GATEWAY_API_KEY: 'k' })
    expect(m).toMatchObject({ id: 'claude-opus-5', proveedor: 'anthropic' })
    expect(m.respaldoId).toBeUndefined()
    expect(evaluadorDeCalidad({ AI_GATEWAY_API_KEY: 'k' })).toEqual({ id: 'claude-opus-5', via: 'gateway' })
  })

  it('ANTHROPIC_API_KEY tiene prioridad sobre el gateway', () => {
    expect(evaluadorDeCalidad({ ANTHROPIC_API_KEY: 'a', AI_GATEWAY_API_KEY: 'k' }).via).toBe('anthropic')
    expect(viaDeClaude({ AI_GATEWAY_API_KEY: 'k' })).toBe('gateway')
    expect(viaDeClaude({})).toBeNull()
  })

  it('variable válida: Sonnet 5.5; variable de Google o rota: se ignora con aviso y se usa el defecto', () => {
    const base = { AI_GATEWAY_API_KEY: 'k' }
    expect(idModeloPara('evaluar_calidad', { ...base, MAESTRIA_MODELO_EVALUAR_CALIDAD: 'anthropic/claude-sonnet-5-5' })).toBe('claude-sonnet-5-5')
    expect(idModeloPara('evaluar_calidad', { ...base, MAESTRIA_MODELO_EVALUAR_CALIDAD: 'google/gemini-2.5-flash' })).toBe('claude-opus-5')
    expect(idModeloPara('evaluar_calidad', { ...base, MAESTRIA_MODELO_EVALUAR_CALIDAD: 'openai/gpt' })).toBe('claude-opus-5')
    expect(captureMessage).toHaveBeenCalledTimes(1) // un solo aviso por variable y proceso
  })

  it('el respaldo global no se aplica al evaluador', () => {
    const m = modeloPara('evaluar_calidad', {}, { AI_GATEWAY_API_KEY: 'k', MAESTRIA_MODELO_RESPALDO: 'anthropic/claude-haiku-5-5' })
    expect(m.respaldoId).toBeUndefined()
  })

  it('Opus 5 está en el catálogo y tiene precio 5/25', () => {
    expect(CATALOGO).toContain('anthropic/claude-opus-5')
    expect(MODEL_PRICING_USD_PER_MTOK['claude-opus-5']).toEqual({ input: 5, output: 25 })
  })
})
