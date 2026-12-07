/**
 * QA · AH2 y AH3: casos borde del registro de modelos y del respaldo.
 * El proveedor está simulado (cero llamadas reales, cero gasto).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const llamadas: string[] = []
const comportamiento: Record<string, () => unknown> = {}
let ultimosParams: Record<string, unknown> = {}

function falso(provider: string, modelId: string) {
  return {
    specificationVersion: 'v3',
    provider,
    modelId,
    supportedUrls: {},
    doGenerate: async (params: unknown) => {
      llamadas.push(`${provider}:${modelId}`)
      const f = comportamiento[`${provider}:${modelId}`]
      if (f) return f()
      ultimosParams = params as Record<string, unknown>
      return { ok: modelId }
    },
    doStream: async () => {
      llamadas.push(`${provider}:${modelId}:stream`)
      return { stream: modelId }
    },
  }
}

vi.mock('@ai-sdk/google', () => ({
  createGoogleGenerativeAI: () => (id: string) => falso('google', id),
}))
vi.mock('@ai-sdk/anthropic', () => ({
  createAnthropic: () => (id: string) => falso('anthropic', id),
}))
vi.mock('@ai-sdk/gateway', () => ({
  createGateway: () => (id: string) => falso('gateway', id),
}))
const captureMessage = vi.fn()
vi.mock('@sentry/nextjs', () => ({ captureMessage: (...a: unknown[]) => captureMessage(...a) }))

import { AI_MODEL } from '@/lib/ai-model'
import { MODEL_PRICING_USD_PER_MTOK } from '@/lib/ai-usage'
import {
  CATALOGO,
  USOS_IA,
  esFalloDelProveedor,
  idModeloPara,
  modeloPara,
  parsearModelo,
  reiniciarAvisosDeModelos,
} from '@/lib/modelos-ia'

const generar = (m: unknown, params: Record<string, unknown> = {}) =>
  (m as { doGenerate: (p: unknown) => Promise<unknown> }).doGenerate(params)

beforeEach(() => {
  llamadas.length = 0
  for (const k of Object.keys(comportamiento)) delete comportamiento[k]
  captureMessage.mockClear()
  reiniciarAvisosDeModelos()
})

describe('AH2 · registro por uso', () => {
  it('sin ninguna variable: todos los usos devuelven el modelo de hoy', () => {
    // evaluar_calidad es el único uso que NUNCA cae a Gemini (se prueba en modelos-ia.evaluador.test.ts).
    for (const uso of USOS_IA.filter((u) => u !== 'evaluar_calidad')) {
      expect(idModeloPara(uso, {})).toBe(AI_MODEL)
      const m = modeloPara(uso, {}, {})
      expect(m.id).toBe(AI_MODEL)
      expect(m.proveedor).toBe('google')
      expect(m.respaldoId).toBeUndefined()
    }
    expect(captureMessage).not.toHaveBeenCalled()
  })

  it('variable vacía o solo espacios = como si no existiera, sin aviso', () => {
    expect(idModeloPara('pista', { MAESTRIA_MODELO_PISTA: '   ' })).toBe(AI_MODEL)
    expect(idModeloPara('pista', { MAESTRIA_MODELO_PISTA: '' })).toBe(AI_MODEL)
    expect(captureMessage).not.toHaveBeenCalled()
  })

  it('con variable válida cambia solo ese uso', () => {
    const env = { MAESTRIA_MODELO_PISTA: 'anthropic/claude-haiku-5-5', AI_GATEWAY_API_KEY: 'x' }
    expect(idModeloPara('pista', env)).toBe('claude-haiku-5-5')
    expect(idModeloPara('ensayo', env)).toBe(AI_MODEL)
    expect(modeloPara('pista', {}, env).proveedor).toBe('anthropic')
  })

  it('el id que se guarda es el nombre sin prefijo y tiene precio', () => {
    for (const entrada of CATALOGO) {
      const id = entrada.slice(entrada.indexOf('/') + 1)
      expect(MODEL_PRICING_USD_PER_MTOK[id], `${entrada} sin precio`).toBeDefined()
    }
  })

  it('el nombre de la variable sale del uso en mayúsculas', () => {
    expect(idModeloPara('generar_cuestionario', { MAESTRIA_MODELO_GENERAR_CUESTIONARIO: 'google/gemini-2.5-flash' })).toBe('gemini-2.5-flash')
  })

  it.each([
    ['sin barra', 'claude-haiku-5-5'],
    ['barra al final', 'anthropic/'],
    ['barra al principio', '/claude-haiku-5-5'],
    ['proveedor desconocido', 'openai/gpt-9'],
    ['modelo fuera del catálogo', 'google/gemini-99'],
  ])('variable inválida (%s) = lo de hoy + aviso a Sentry', (_n, valor) => {
    expect(idModeloPara('pista', { MAESTRIA_MODELO_PISTA: valor, AI_GATEWAY_API_KEY: 'x' })).toBe(AI_MODEL)
    expect(captureMessage).toHaveBeenCalledTimes(1)
    expect(String(captureMessage.mock.calls[0][0])).toContain('MAESTRIA_MODELO_PISTA')
  })

  it('anthropic sin ninguna clave = lo de hoy + aviso (nunca tumba la generación)', () => {
    const m = modeloPara('pista', {}, { MAESTRIA_MODELO_PISTA: 'anthropic/claude-haiku-5-5' })
    expect(m.id).toBe(AI_MODEL)
    expect(m.proveedor).toBe('google')
    expect(captureMessage).toHaveBeenCalledTimes(1)
  })

  it('el aviso a Sentry sale una sola vez por variable y por proceso', () => {
    const env = { MAESTRIA_MODELO_PISTA: 'basura' }
    idModeloPara('pista', env)
    idModeloPara('pista', env)
    idModeloPara('pista', env)
    expect(captureMessage).toHaveBeenCalledTimes(1)
    idModeloPara('ensayo', { MAESTRIA_MODELO_ENSAYO: 'basura' })
    expect(captureMessage).toHaveBeenCalledTimes(2)
  })

  it('si Sentry explota al avisar, igual devuelve el modelo de hoy', () => {
    captureMessage.mockImplementationOnce(() => {
      throw new Error('sentry caído')
    })
    expect(idModeloPara('pista', { MAESTRIA_MODELO_PISTA: 'basura' })).toBe(AI_MODEL)
  })

  it('con la clave de Anthropic directa, no usa el gateway; con solo el gateway, usa el gateway', async () => {
    const solo = modeloPara('pista', {}, { MAESTRIA_MODELO_PISTA: 'anthropic/claude-haiku-5-5', AI_GATEWAY_API_KEY: 'g' })
    await generar(solo.modelo)
    expect(llamadas.at(-1)).toBe('gateway:anthropic/claude-haiku-5-5')
    const directo = modeloPara('pista', {}, { MAESTRIA_MODELO_PISTA: 'anthropic/claude-haiku-5-5', ANTHROPIC_API_KEY: 'a', AI_GATEWAY_API_KEY: 'g' })
    await generar(directo.modelo)
    expect(llamadas.at(-1)).toBe('anthropic:claude-haiku-5-5')
  })

  it('Claude no recibe temperature/topP/topK; Gemini sí', async () => {
    const claude = modeloPara('pista', {}, { MAESTRIA_MODELO_PISTA: 'anthropic/claude-haiku-5-5', ANTHROPIC_API_KEY: 'a', MAESTRIA_MODELO_RESPALDO: 'ninguno' })
    await generar(claude.modelo, { temperature: 0.7, topP: 0.9, topK: 40, prompt: 'x' })
    expect(ultimosParams.temperature).toBeUndefined()
    expect(ultimosParams.topP).toBeUndefined()
    expect(ultimosParams.topK).toBeUndefined()
    expect(ultimosParams.prompt).toBe('x')
    const gemini = modeloPara('pista', {}, {})
    await generar(gemini.modelo, { temperature: 0.7 })
    expect(ultimosParams.temperature).toBe(0.7)
  })
})

describe('AH3 · respaldo automático', () => {
  const GEMINI = `google:${AI_MODEL}`
  const HAIKU_GW = 'gateway:anthropic/claude-haiku-5-5'
  const HAIKU = 'anthropic:claude-haiku-5-5'
  const cuota = () => {
    throw Object.assign(new Error('quota exceeded'), { statusCode: 429 })
  }

  it('sin clave de respaldo: sin respaldo y el error de siempre llega tal cual', async () => {
    comportamiento[GEMINI] = cuota
    const m = modeloPara('pista', {}, {})
    expect(m.respaldoId).toBeUndefined()
    await expect(generar(m.modelo)).rejects.toMatchObject({ statusCode: 429 })
    expect(llamadas).toEqual([GEMINI])
  })

  it('falla → respaldo → éxito, una sola vez cada uno', async () => {
    comportamiento[GEMINI] = cuota
    const m = modeloPara('pista', {}, { AI_GATEWAY_API_KEY: 'g' })
    expect(m.respaldoId).toBe('claude-haiku-5-5')
    await expect(generar(m.modelo)).resolves.toBeDefined()
    expect(llamadas).toEqual([GEMINI, HAIKU_GW])
  })

  it('el respaldo también falla → IaNoDisponibleError con el error del respaldo como causa, sin tercer intento (BA3)', async () => {
    comportamiento[GEMINI] = cuota
    comportamiento[HAIKU_GW] = () => {
      throw Object.assign(new Error('boom'), { statusCode: 503 })
    }
    const m = modeloPara('pista', {}, { AI_GATEWAY_API_KEY: 'g' })
    const error = (await generar(m.modelo).catch((e) => e)) as { cause?: unknown }
    expect(error).toMatchObject({ name: 'IaNoDisponibleError', uso: 'pista', proveedor: 'google' })
    expect(error.cause).toMatchObject({ statusCode: 503 })
    // Copia el status de la causa: el reintento del SDK y quien mire el status no pierden nada.
    expect(error).toMatchObject({ statusCode: 503 })
    expect(llamadas).toEqual([GEMINI, HAIKU_GW])
  })

  it('avisa con alRespaldo (para anotar el modelo real) y su fallo no tapa la respuesta', async () => {
    comportamiento[GEMINI] = cuota
    const alRespaldo = vi.fn().mockRejectedValue(new Error('no pude anotar'))
    const m = modeloPara('pista', { alRespaldo }, { ANTHROPIC_API_KEY: 'a' })
    await expect(generar(m.modelo)).resolves.toBeDefined()
    expect(alRespaldo).toHaveBeenCalledTimes(1)
    expect(alRespaldo.mock.calls[0][0]).toMatchObject({ de: AI_MODEL, a: 'claude-haiku-5-5' })
    expect(llamadas).toEqual([GEMINI, HAIKU])
  })

  it.each(['ninguno', 'off', 'NO'])('MAESTRIA_MODELO_RESPALDO=%s apaga el respaldo', (v) => {
    expect(modeloPara('pista', {}, { AI_GATEWAY_API_KEY: 'g', MAESTRIA_MODELO_RESPALDO: v }).respaldoId).toBeUndefined()
  })

  it('MAESTRIA_MODELO_RESPALDO válida elige ese modelo', async () => {
    comportamiento[GEMINI] = cuota
    const m = modeloPara('pista', {}, { AI_GATEWAY_API_KEY: 'g', MAESTRIA_MODELO_RESPALDO: 'anthropic/claude-sonnet-5-5' })
    expect(m.respaldoId).toBe('claude-sonnet-5-5')
    await generar(m.modelo)
    expect(llamadas.at(-1)).toBe('gateway:anthropic/claude-sonnet-5-5')
  })

  it('MAESTRIA_MODELO_RESPALDO inválida: usa el respaldo por defecto y avisa a Sentry', () => {
    const m = modeloPara('pista', {}, { AI_GATEWAY_API_KEY: 'g', MAESTRIA_MODELO_RESPALDO: 'cualquiera' })
    expect(m.respaldoId).toBe('claude-haiku-5-5')
    expect(captureMessage).toHaveBeenCalledTimes(1)
  })

  it('MAESTRIA_MODELO_RESPALDO sin clave de Anthropic: sin respaldo', () => {
    const m = modeloPara('pista', {}, { MAESTRIA_MODELO_RESPALDO: 'anthropic/claude-haiku-5-5' })
    expect(m.respaldoId).toBeUndefined()
  })

  it('si el principal ya es el modelo de respaldo, no se reintenta con el mismo', () => {
    const m = modeloPara('pista', {}, { AI_GATEWAY_API_KEY: 'g', MAESTRIA_MODELO_PISTA: 'anthropic/claude-haiku-5-5' })
    expect(m.respaldoId).toBeUndefined()
  })

  it('Claude principal con Gemini de respaldo: sin saldo en Anthropic cae a Gemini', async () => {
    comportamiento[HAIKU] = () => {
      throw Object.assign(new Error('Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.'), { statusCode: 400 })
    }
    const m = modeloPara('pista', {}, { ANTHROPIC_API_KEY: 'a', MAESTRIA_MODELO_PISTA: 'anthropic/claude-haiku-5-5', MAESTRIA_MODELO_RESPALDO: `google/${AI_MODEL}` })
    expect(m.respaldoId).toBe(AI_MODEL)
    await expect(generar(m.modelo)).resolves.toBeDefined()
    expect(llamadas).toEqual([HAIKU, GEMINI])
  })

  it.each([
    ['403 de Gemini con saldo impago', { statusCode: 403, message: 'Your billing account has an outstanding balance. Make a payment at https://aistudio.google.com/billing to restore service. For more information, see https://ai.google.dev/gemini-api/docs/troubleshooting#project-unavailable.' }],
    ['403 de proyecto suspendido', { statusCode: 403, message: "Permission denied: Consumer 'api_key:x' has been suspended." }],
    ['403 de organización deshabilitada', { statusCode: 403, message: 'This organization has been disabled.' }],
  ])('%s SÍ dispara respaldo', async (_n, props) => {
    comportamiento[GEMINI] = () => {
      throw Object.assign(new Error(String(props.message)), props)
    }
    // Como en producción: Gemini principal y la clave de Anthropic directa.
    const m = modeloPara('pista', {}, { ANTHROPIC_API_KEY: 'a' })
    await expect(generar(m.modelo)).resolves.toBeDefined()
    expect(llamadas).toEqual([GEMINI, HAIKU])
  })

  it.each([
    ['403 de clave sin permiso', { statusCode: 403, message: 'Method doesn\'t allow unregistered callers (callers without established identity). Please use API Key or other form of API consumer identity to call this API.' }],
    ['400 prompt inválido', { statusCode: 400, message: 'invalid prompt' }],
    ['401 clave mala', { statusCode: 401, message: 'unauthorized' }],
    ['403 sin crédito de texto ajeno', { statusCode: 403, message: 'forbidden' }],
    ['AbortError', { name: 'AbortError', message: 'aborted' }],
  ])('%s NO dispara respaldo', async (_n, props) => {
    comportamiento[GEMINI] = () => {
      throw Object.assign(new Error(String(props.message)), props)
    }
    const m = modeloPara('pista', {}, { AI_GATEWAY_API_KEY: 'g' })
    await expect(generar(m.modelo)).rejects.toBeDefined()
    expect(llamadas).toEqual([GEMINI])
  })

  it('si el usuario canceló (abortSignal.aborted), no se reintenta aunque el error parezca de red', async () => {
    comportamiento[GEMINI] = () => {
      throw Object.assign(new Error('terminated'), {})
    }
    const m = modeloPara('pista', {}, { AI_GATEWAY_API_KEY: 'g' })
    await expect(generar(m.modelo, { abortSignal: { aborted: true } })).rejects.toBeDefined()
    expect(llamadas).toEqual([GEMINI])
  })

  it.each([
    ['429', { statusCode: 429 }],
    ['500', { statusCode: 500 }],
    ['503', { statusCode: 503 }],
    ['402 sin crédito', { statusCode: 402 }],
    ['404 modelo no disponible', { statusCode: 404 }],
    ['400 con "prepayment credits depleted"', { statusCode: 400, message: 'Your prepayment credits are depleted' }],
    ['400 de Anthropic sin saldo ("credit balance is too low")', { statusCode: 400, message: 'Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.' }],
    ['red ECONNRESET', { code: 'ECONNRESET' }],
    ['fetch failed', { message: 'fetch failed' }],
    ['causa anidada 503', { message: 'x', cause: { statusCode: 503 } }],
  ])('%s sí es falla del proveedor', (_n, props) => {
    expect(esFalloDelProveedor(Object.assign(new Error(String((props as { message?: string }).message ?? 'e')), props))).toBe(true)
  })

  it('null, undefined, string y error sin pistas no son falla del proveedor', () => {
    expect(esFalloDelProveedor(null)).toBe(false)
    expect(esFalloDelProveedor(undefined)).toBe(false)
    expect(esFalloDelProveedor('boom')).toBe(false)
    expect(esFalloDelProveedor(new Error('esquema inválido'))).toBe(false)
  })

  it('el streaming también cae al respaldo', async () => {
    const m = modeloPara('pista', {}, { AI_GATEWAY_API_KEY: 'g' })
    const base = m.modelo as unknown as { doStream: (p: unknown) => Promise<unknown> }
    await expect(base.doStream({})).resolves.toBeDefined()
    expect(llamadas).toEqual([`google:${AI_MODEL}:stream`])
  })
})

describe('parsearModelo', () => {
  it('acepta modelos del catálogo con espacios alrededor', () => {
    expect(parsearModelo('  google/gemini-2.5-flash  ', {}).ok).toBe(true)
  })
  it('modelo con barras extra queda fuera del catálogo', () => {
    expect(parsearModelo('google/gemini-2.5-flash/extra', {}).ok).toBe(false)
  })
})
