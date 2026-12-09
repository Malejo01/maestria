/**
 * Tanda AM · AM0: esfuerzo de Claude por uso. Proveedores simulados (cero llamadas reales).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
type ParamsRecibidos = { providerOptions: Record<string, Record<string, unknown>> }

const recibidos: Array<{ provider: string; modelId: string; params: ParamsRecibidos }> = []
let googleFalla = false
let sonnetFalla = false

function falso(provider: string, modelId: string) {
  return {
    specificationVersion: 'v3',
    provider,
    modelId,
    supportedUrls: {},
    doGenerate: async (params: ParamsRecibidos) => {
      recibidos.push({ provider, modelId, params })
      if (provider === 'google' && googleFalla) throw Object.assign(new Error('boom'), { statusCode: 503 })
      if (modelId === 'claude-sonnet-5-5' && sonnetFalla) throw Object.assign(new Error('boom'), { statusCode: 503 })
      return { ok: modelId }
    },
    doStream: async () => ({ stream: modelId }),
  }
}

vi.mock('@ai-sdk/google', () => ({ createGoogleGenerativeAI: () => (id: string) => falso('google', id) }))
vi.mock('@ai-sdk/anthropic', () => ({ createAnthropic: () => (id: string) => falso('anthropic', id) }))
vi.mock('@ai-sdk/gateway', () => ({ createGateway: () => (id: string) => falso('gateway', id) }))
const captureMessage = vi.fn()
vi.mock('@sentry/nextjs', () => ({ captureMessage: (...a: unknown[]) => captureMessage(...a) }))

import { esfuerzoPara, modeloPara, opcionesDeEsfuerzo, reiniciarAvisosDeModelos } from '@/lib/modelos-ia'

const generar = (m: unknown, params: Record<string, unknown> = {}) => (m as { doGenerate: (p: unknown) => Promise<unknown> }).doGenerate(params)
const CLAVE = { ANTHROPIC_API_KEY: 'x' }

beforeEach(() => {
  recibidos.length = 0
  googleFalla = false
  sonnetFalla = false
  captureMessage.mockClear()
  reiniciarAvisosDeModelos()
})

describe('AM0 · esfuerzoPara / opcionesDeEsfuerzo', () => {
  it('defecto ninguno', () => {
    expect(esfuerzoPara('pista', {})).toBe('ninguno')
    expect(esfuerzoPara('pista', { MAESTRIA_ESFUERZO_PISTA: '  ' })).toBe('ninguno')
  })
  it('acepta los tres valores', () => {
    expect(esfuerzoPara('pista', { MAESTRIA_ESFUERZO_PISTA: 'bajo' })).toBe('bajo')
    expect(esfuerzoPara('evaluar_calidad', { MAESTRIA_ESFUERZO_EVALUAR_CALIDAD: 'medio' })).toBe('medio')
    expect(esfuerzoPara('pista', { MAESTRIA_ESFUERZO_PISTA: 'ninguno' })).toBe('ninguno')
  })
  it('inválido → ninguno y un solo aviso', () => {
    expect(esfuerzoPara('pista', { MAESTRIA_ESFUERZO_PISTA: 'alto' })).toBe('ninguno')
    esfuerzoPara('pista', { MAESTRIA_ESFUERZO_PISTA: 'alto' })
    expect(captureMessage).toHaveBeenCalledTimes(1)
  })
  it('mapeo a providerOptions', () => {
    expect(opcionesDeEsfuerzo('ninguno')).toEqual({ thinking: { type: 'disabled' } })
    expect(opcionesDeEsfuerzo('bajo')).toEqual({ thinking: { type: 'adaptive' }, effort: 'low' })
    expect(opcionesDeEsfuerzo('medio')).toEqual({ thinking: { type: 'adaptive' }, effort: 'medium' })
  })
})

describe('AM0 · aplicación en el modelo', () => {
  const env = (extra: Record<string, string> = {}) => ({ ...CLAVE, MAESTRIA_MODELO_PISTA: 'anthropic/claude-haiku-5-5', MAESTRIA_MODELO_RESPALDO: 'ninguno', ...extra })

  it('Anthropic sin variable: thinking disabled', async () => {
    await generar(modeloPara('pista', {}, env()).modelo)
    expect(recibidos[0].params.providerOptions.anthropic).toEqual({ thinking: { type: 'disabled' } })
  })
  it('Anthropic con medio y con bajo', async () => {
    await generar(modeloPara('pista', {}, env({ MAESTRIA_ESFUERZO_PISTA: 'medio' })).modelo)
    expect(recibidos[0].params.providerOptions.anthropic).toEqual({ thinking: { type: 'adaptive' }, effort: 'medium' })
    await generar(modeloPara('pista', {}, env({ MAESTRIA_ESFUERZO_PISTA: 'bajo' })).modelo)
    expect(recibidos[1].params.providerOptions.anthropic).toEqual({ thinking: { type: 'adaptive' }, effort: 'low' })
  })
  it('por gateway también', async () => {
    await generar(modeloPara('pista', {}, { AI_GATEWAY_API_KEY: 'g', MAESTRIA_MODELO_PISTA: 'anthropic/claude-haiku-5-5', MAESTRIA_MODELO_RESPALDO: 'ninguno', MAESTRIA_ESFUERZO_PISTA: 'bajo' }).modelo)
    expect(recibidos[0].provider).toBe('gateway')
    expect(recibidos[0].params.providerOptions.anthropic.effort).toBe('low')
  })
  it('Google no recibe anthropic', async () => {
    await generar(modeloPara('pista', {}, { MAESTRIA_MODELO_PISTA: 'google/gemini-2.5-flash', MAESTRIA_ESFUERZO_PISTA: 'medio', MAESTRIA_MODELO_RESPALDO: 'ninguno' }).modelo, { providerOptions: { google: { a: 1 } } })
    expect(recibidos[0].provider).toBe('google')
    expect(recibidos[0].params.providerOptions).toEqual({ google: { a: 1 } })
  })
  it('no pisa otras providerOptions y la propia de la llamada gana', async () => {
    await generar(modeloPara('pista', {}, env({ MAESTRIA_ESFUERZO_PISTA: 'bajo' })).modelo, {
      providerOptions: { google: { a: 1 }, anthropic: { effort: 'medium', otra: true } },
    })
    expect(recibidos[0].params.providerOptions).toEqual({
      google: { a: 1 },
      anthropic: { thinking: { type: 'adaptive' }, effort: 'medium', otra: true },
    })
  })
  it('el respaldo de Anthropic recibe el esfuerzo del uso', async () => {
    googleFalla = true
    const e = { ...CLAVE, MAESTRIA_ESFUERZO_PISTA: 'bajo' }
    const r = await generar(modeloPara('pista', {}, e).modelo, { providerOptions: { google: { a: 1 } } })
    expect(r).toEqual({ ok: 'claude-haiku-5-5' })
    const resp = recibidos.find((x) => x.provider === 'anthropic')!
    expect(resp.params.providerOptions.anthropic).toEqual({ thinking: { type: 'adaptive' }, effort: 'low' })
    expect(resp.params.providerOptions.google).toEqual({ a: 1 })
  })
  it('principal Sonnet con respaldo Haiku: los dos reciben el esfuerzo del uso', async () => {
    sonnetFalla = true
    const e = { ...CLAVE, MAESTRIA_MODELO_PISTA: 'anthropic/claude-sonnet-5-5', MAESTRIA_ESFUERZO_PISTA: 'medio' }
    const r = await generar(modeloPara('pista', {}, e).modelo)
    expect(r).toEqual({ ok: 'claude-haiku-5-5' })
    const esperado = { thinking: { type: 'adaptive' }, effort: 'medium' }
    expect(recibidos.map((x) => x.modelId)).toEqual(['claude-sonnet-5-5', 'claude-haiku-5-5'])
    for (const x of recibidos) expect(x.params.providerOptions.anthropic).toEqual(esperado)
  })
})
