import { describe, expect, it } from 'vitest'
import { esOpcionMedio, fijarEntorno, graveDeCorreccion, hayPresupuesto, percentil, repartir, resumir, wilson, type Medida } from './medir-esfuerzo-otros-usos'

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
