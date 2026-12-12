import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS414b — `failAiUsage` no pisa una fila ya cerrada, y el verificador cobra la llamada que falló con tokens. */
const { llamadas, sqlMock } = vi.hoisted(() => {
  const llamadas: Array<{ texto: string; valores: unknown[] }> = []
  const sqlMock = async (strings: TemplateStringsArray, ...valores: unknown[]) => {
    llamadas.push({ texto: strings.join('?'), valores })
    return []
  }
  return { llamadas, sqlMock }
})
vi.mock('@/lib/db', () => ({ sql: sqlMock }))

import { failAiUsage, registrarLlamadaDeVerificador } from './ai-usage'

beforeEach(() => {
  llamadas.length = 0
})

describe('failAiUsage', () => {
  it('con tokens, sólo actualiza una fila que sigue «pending»', async () => {
    await failAiUsage(7, { model: 'gemini-2.5-flash', usage: { inputTokens: 100, outputTokens: 8000 } })
    expect(llamadas).toHaveLength(1)
    expect(llamadas[0].texto).toMatch(/status = 'pending'/)
    expect(llamadas[0].texto).toMatch(/SET status = 'error'/)
  })
  it('sin tokens, también', async () => {
    await failAiUsage(7)
    expect(llamadas[0].texto).toMatch(/WHERE id = \? AND status = 'pending'/)
  })
  it('sin id no escribe', async () => {
    await failAiUsage(null)
    expect(llamadas).toHaveLength(0)
  })
})

describe('registrarLlamadaDeVerificador', () => {
  const base = { userId: 'u1', isGuest: false, model: 'gemini-2.5-flash' }
  // INSERT ... VALUES (user, guest, 'verificar_pregunta', model, status, input, output, cost, NOW())
  const fila = () => {
    const v = llamadas[0].valores
    return { status: v[3], input: v[4], output: v[5], costo: v[6] }
  }
  it('una llamada que falló pero gastó tokens queda en error CON costo', async () => {
    await registrarLlamadaDeVerificador({ ...base, ok: false, usage: { inputTokens: 100, outputTokens: 8000 } })
    expect(fila()).toMatchObject({ status: 'error', input: 100, output: 8000 })
    expect(fila().costo).toBeGreaterThan(0)
  })
  it('una que falló sin tokens queda sin costo (no hay nada que cobrar)', async () => {
    await registrarLlamadaDeVerificador({ ...base, ok: false })
    expect(fila()).toMatchObject({ status: 'error', input: null, output: null, costo: null })
  })
  it('una que falló con tokens en cero tampoco se cobra', async () => {
    await registrarLlamadaDeVerificador({ ...base, ok: false, usage: { inputTokens: 0, outputTokens: 0 } })
    expect(fila().costo).toBeNull()
  })
  it('una que salió bien se cobra como siempre', async () => {
    await registrarLlamadaDeVerificador({ ...base, ok: true, usage: { inputTokens: 10, outputTokens: 20 } })
    expect(fila().status).toBe('ok')
    expect(fila().costo).toBeGreaterThan(0)
  })
})
