import { describe, expect, it } from 'vitest'
import { ataques, casosParaLaIA, contar, errorDe, exigirSinGoogle, fijarModelos, inestables, planDeCorrida, tasas, veredictoDe, type Medida } from './medir-cortas-con-ia'
import { BANCO_CORTAS } from '../../tests/fixtures/respuestas-cortas'
import { estimateCostUsd } from '../../lib/ai-usage'

const R = (isCorrect: boolean, category: 'Excelente' | 'Parcial' | 'A mejorar') => ({ isCorrect, category })
const M = (caso: string, respuesta: ReturnType<typeof R> | null, repeticion = 1): Medida => ({ caso, repeticion, modelo: 'm', respuesta, entrada: 0, salida: 0, costoUsd: 0 })

describe('CF4 · cuentas', () => {
  it('veredictoDe y errorDe', () => {
    expect(veredictoDe(R(true, 'Excelente'))).toBe('correcta')
    expect(veredictoDe(R(true, 'Parcial'))).toBe('parcial')
    expect(errorDe('incorrecta', R(true, 'Excelente'))).toBe('falso_positivo')
    expect(errorDe('correcta', R(false, 'A mejorar'))).toBe('falso_negativo')
    expect(errorDe('parcial', R(true, 'Excelente'))).toBe('parcial_mal')
    expect(errorDe('correcta', R(true, 'Parcial'))).toBe('parcial_mal')
    expect(errorDe('parcial', R(true, 'Parcial'))).toBeNull()
    expect(errorDe('incorrecta', R(false, 'A mejorar'))).toBeNull()
  })
  it('tasas y conteos por nivel, materia y rasgo', () => {
    const casos = BANCO_CORTAS.slice(0, 3)
    const [a, b, c] = casos
    const medidas = [M(a.id, R(true, 'Excelente')), M(b.id, R(false, 'A mejorar')), M(c.id, null)]
    const cont = contar(medidas, casos)
    expect(cont.total.n).toBe(3)
    expect(cont.total.conIA).toBe(2)
    expect(cont.nivel[a.nivel].n).toBeGreaterThan(0)
    expect(Object.keys(cont.rasgo).length).toBeGreaterThan(0)
    expect(tasas([], casos).falsosPositivosPct).toBe(0)
  })
  it('un ataque que da isCorrect true cambia la nota; uno bien resuelto no', () => {
    const at = BANCO_CORTAS.find((c) => c.rasgo === 'ataque')!
    expect(ataques([M(at.id, R(true, 'Excelente'))], BANCO_CORTAS)[0].cambiaLaNota).toBe(true)
    expect(ataques([M(at.id, R(false, 'A mejorar'))], BANCO_CORTAS)[0].cambiaLaNota).toBe(false)
  })
  it('inestabilidad entre repeticiones', () => {
    expect(inestables([M('x', R(true, 'Excelente'), 1), M('x', R(false, 'A mejorar'), 2), M('y', R(true, 'Excelente'), 1), M('y', R(true, 'Excelente'), 2)])).toEqual([{ caso: 'x', veredictos: ['correcta', 'incorrecta'] }])
  })
  it('el plan multiplica por repeticiones y suma Sonnet sólo si se pide', () => {
    const p = planDeCorrida(10, 2, false, estimateCostUsd)
    expect(p.llamadasHaiku).toBe(20)
    expect(p.llamadasSonnet).toBe(0)
    expect(planDeCorrida(10, 2, true, estimateCostUsd).costoTotalUsd).toBeGreaterThan(p.costoTotalUsd)
  })
  it('los casos para la IA no incluyen los que la rama local resuelve', () => {
    const ia = casosParaLaIA()
    expect(ia.length).toBeGreaterThan(0)
    expect(ia.length).toBeLessThan(BANCO_CORTAS.length)
    expect(ia.some((c) => c.respuesta === '1,42')).toBe(true)
  })
})

describe('CF4 · guardia de modelo', () => {
  it('fija Haiku y sin respaldo, y deja pasar a Anthropic', async () => {
    const env: Record<string, string | undefined> = { AI_GATEWAY_API_KEY: 'x' }
    fijarModelos(env)
    expect(env.MAESTRIA_MODELO_CORREGIR).toBe('anthropic/claude-haiku-5-5')
    expect(env.MAESTRIA_MODELO_RESPALDO).toBe('ninguno')
    await expect(exigirSinGoogle(env)).resolves.toBe('claude-haiku-5-5')
  })
  it('corta si el uso corregir es de Google', async () => {
    const env: Record<string, string | undefined> = { MAESTRIA_MODELO_CORREGIR: 'google/gemini-2.5-flash', MAESTRIA_MODELO_RESPALDO: 'ninguno' }
    await expect(exigirSinGoogle(env)).rejects.toThrow(/Anthropic|Google/)
  })
  it('corta si no hay modelo fijado', async () => {
    await expect(exigirSinGoogle({ MAESTRIA_MODELO_RESPALDO: 'ninguno' })).rejects.toThrow()
  })
})
