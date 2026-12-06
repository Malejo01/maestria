import { describe, expect, it } from 'vitest'
import { idModeloPara } from '../../lib/modelos-ia'
import { exigirModeloAnthropic, fijarModelosDeProduccion, percentil } from './medir-pistas-am2'

describe('medir-pistas-am2 · guardia del modelo', () => {
  it('fija Haiku, esfuerzo bajo y sin respaldo, y la pista sale con Anthropic', () => {
    const env: Record<string, string | undefined> = { ANTHROPIC_API_KEY: 'x' }
    fijarModelosDeProduccion(env)
    expect(env).toMatchObject({
      MAESTRIA_MODELO_PISTA: 'anthropic/claude-haiku-5-5',
      MAESTRIA_ESFUERZO_PISTA: 'bajo',
      MAESTRIA_MODELO_RESPALDO: 'ninguno',
    })
    expect(() => exigirModeloAnthropic(idModeloPara('pista', env))).not.toThrow()
  })

  it('se niega con un modelo de Gemini', () => {
    expect(() => exigirModeloAnthropic(idModeloPara('pista', {}))).toThrow(/no es un modelo de Anthropic/)
    expect(() => exigirModeloAnthropic('gemini-2.5-flash')).toThrow()
  })

  it('el percentil', () => {
    expect(percentil([1, 2, 3, 4], 50)).toBe(2)
    expect(percentil([], 50)).toBe(0)
  })
})
