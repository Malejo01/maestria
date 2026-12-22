import { describe, expect, it } from 'vitest'
import { esOpcionCz5c, esOpcionMedio, esPistaGeneral, mcnemarExacto, pares, pedidoDeLote, peorCasoDeLote, usdDeLote, fijarEntorno, graveDeCorreccion, hayPresupuesto, percentil, repartir, resumir, wilson, type Medida } from './medir-esfuerzo-otros-usos'

const medida = (variante: 'ninguno' | 'medio', grave: boolean | null, ms = 1000): Medida => ({ id: 'x', variante, grave, fallo: false, ms, usd: 0.001, detalle: {} })
const muchas = (variante: 'ninguno' | 'medio', graves: number, n: number, ms: number) => Array.from({ length: n }, (_, i) => medida(variante, i < graves, ms))

describe('CZ5 · cuentas de la medición de esfuerzo', () => {
  it('Wilson: mismos intervalos que CZ4 y bordes sin datos', () => {
    expect(wilson(0, 30).map((x) => x.toFixed(1))).toEqual(['0.0', '11.4'])
    expect(wilson(10, 30).map((x) => x.toFixed(1))).toEqual(['19.2', '51.2'])
    expect(wilson(0, 0)).toEqual([0, 100])
  })
  it('percentil con vacío, uno y varios', () => {
    expect(percentil([], 50)).toBe(0)
    expect(percentil([7], 90)).toBe(7)
    expect(percentil([4, 1, 3, 2], 50)).toBe(2)
  })
  it('la corrección parcial no cuenta como error grave', () => {
    expect(graveDeCorreccion('parcial', true)).toBeNull()
    expect(graveDeCorreccion('correcta', false)).toBe(true)
    expect(graveDeCorreccion('incorrecta', true)).toBe(true)
    expect(graveDeCorreccion('incorrecta', false)).toBe(false)
  })
  it('lo que no se pudo juzgar no entra en la proporción', () => {
    const r = resumir([medida('medio', null), medida('medio', true), medida('medio', false)], 'medio')
    expect([r.llamadas, r.n, r.graves, r.pct]).toEqual([3, 2, 1, 50])
  })
  it('la regla: 5 puntos o más y 2 s o menos de p50', () => {
    const de = (graves: number, ms: number, v: 'ninguno' | 'medio') => resumir(muchas(v, graves, 40, ms), v)
    expect(esOpcionMedio(de(4, 1000, 'ninguno'), de(2, 3000, 'medio'))).toBe(true)
    expect(esOpcionMedio(de(4, 1000, 'ninguno'), de(2, 3001, 'medio'))).toBe(false)
    expect(esOpcionMedio(de(4, 1000, 'ninguno'), de(3, 1000, 'medio'))).toBe(false)
    expect(esOpcionMedio(resumir([], 'ninguno'), de(0, 1000, 'medio'))).toBe(false)
  })
  it('el entorno queda en Claude, sin respaldo y sin la clave de Google', () => {
    const env: Record<string, string | undefined> = { GOOGLE_GENERATIVE_AI_API_KEY: 'x' }
    fijarEntorno('tp', 'medio', env)
    expect(env).toMatchObject({ MAESTRIA_MODELO_ENSAYO: 'anthropic/claude-haiku-5-5', MAESTRIA_ESFUERZO_ENSAYO: 'medio', MAESTRIA_MODELO_RESPALDO: 'ninguno' })
    expect('GOOGLE_GENERATIVE_AI_API_KEY' in env).toBe(false)
  })
  it('reparte parejo y respeta el tope', () => {
    expect(repartir([1, 2, 3, 4, 5, 6], 3)).toEqual([1, 3, 5])
    expect(repartir([1], 5)).toEqual([1])
    expect(hayPresupuesto(0.9, 0.2, 1)).toBe(false)
    expect(hayPresupuesto(0.8, 0.2, 1)).toBe(true)
  })
})

describe('CZ5c · sin objeto, pistas generales y juez por lotes', () => {
  const de = (id: string, variante: 'ninguno' | 'medio', grave: boolean | null, detalle: Record<string, unknown> = {}): Medida => ({ ...medida(variante, grave), id, detalle })
  it('cuenta aparte las llamadas sin objeto y las pistas generales', () => {
    const r = resumir([de('a', 'medio', null, { sinObjeto: true, pistaGeneral: true }), de('b', 'medio', true, { pistaGeneral: true }), de('c', 'medio', false)], 'medio')
    expect([r.sinObjeto, r.generales, r.n]).toEqual([1, 2, 2])
  })
  it('la general: sin objeto, descarte local o más de 6 s', () => {
    expect(esPistaGeneral({ sinObjeto: false, descartadaLocal: false, ms: 6000 })).toBe(false)
    expect(esPistaGeneral({ sinObjeto: false, descartadaLocal: false, ms: 6001 })).toBe(true)
    expect(esPistaGeneral({ sinObjeto: true, descartadaLocal: false, ms: 1 })).toBe(true)
    expect(esPistaGeneral({ sinObjeto: false, descartadaLocal: true, ms: 1 })).toBe(true)
  })
  it('la regla pide además 0 sin objeto', () => {
    const base = resumir(muchas('ninguno', 8, 40, 1000), 'ninguno')
    const buena = resumir(muchas('medio', 2, 40, 2000), 'medio')
    expect(esOpcionCz5c(base, buena)).toBe(true)
    expect(esOpcionCz5c(base, { ...buena, sinObjeto: 1 })).toBe(false)
  })
  it('McNemar exacto y pares: solo cuentan los casos decididos en las dos', () => {
    expect(mcnemarExacto(0, 0)).toBe(1)
    expect(mcnemarExacto(7, 1)).toBeCloseTo(0.0703, 3)
    expect(mcnemarExacto(3, 3)).toBe(1)
    const r = pares([de('a', 'ninguno', true), de('a', 'medio', false), de('b', 'ninguno', true), de('b', 'medio', null)], 'ninguno', 'medio')
    expect([r.n, r.soloA, r.soloB, r.p]).toEqual([1, 1, 0, 1])
  })
  it('el pedido por lotes usa el mismo juez y tiene un peor caso acotado', () => {
    const p = pedidoDeLote('t0', 'sistema', [{ id: 'x1' }])
    expect(p.params).toMatchObject({ model: 'claude-opus-5', thinking: { type: 'adaptive' }, output_config: { effort: 'medium' } })
    expect(usdDeLote(1_000_000, 1_000_000)).toBe(15)
    expect(peorCasoDeLote(p)).toBeGreaterThan(usdDeLote(0, p.params.max_tokens))
    expect(peorCasoDeLote(p)).toBeLessThan(0.05)
  })
})
