import { beforeEach, describe, expect, it, vi } from 'vitest'

const { generateObject, captureRouteFailure } = vi.hoisted(() => ({ generateObject: vi.fn(), captureRouteFailure: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure }))
vi.mock('ai', () => ({ generateObject }))
vi.mock('@/lib/modelos-ia', () => ({ modeloPara: () => ({ modelo: 'm' }) }))

import { dividirParrafosConIA } from './dividir-parrafo-server'

const PARRAFO = 'Fracciones, decimales y porcentajes'
beforeEach(() => {
  generateObject.mockReset()
  generateObject.mockResolvedValue({ object: { temas: ['Fracciones', 'decimales y porcentajes'] }, usage: { inputTokens: 1, outputTokens: 1 } })
})

describe('LS240b · dividirParrafosConIA respeta el plazo', () => {
  it('sin plazo, como siempre: llama por cada párrafo (hasta 5)', async () => {
    await dividirParrafosConIA(Array.from({ length: 7 }, (_, i) => `${PARRAFO} ${i}`))
    expect(generateObject).toHaveBeenCalledTimes(5)
  })

  it('con tiempo de sobra, divide y le pasa a cada llamada un corte que no supera lo que queda', async () => {
    const ahora = () => 1_000
    await dividirParrafosConIA([PARRAFO], undefined, { hasta: 1_000 + 12_000, ahora })
    expect(generateObject).toHaveBeenCalledTimes(1)
    const señal = generateObject.mock.calls[0][0].abortSignal as AbortSignal
    expect(señal).toBeInstanceOf(AbortSignal)
  })

  it('sin tiempo (quedan menos de 5 s): no llama a la IA y devuelve un resultado válido, vacío', async () => {
    const r = await dividirParrafosConIA([PARRAFO], undefined, { hasta: 1_000 + 4_000, ahora: () => 1_000 })
    expect(generateObject).not.toHaveBeenCalled()
    expect(r.divisiones.size).toBe(0)
    expect(r.usos).toEqual([])
  })

  it('se corta a mitad: con un reloj que avanza 30 s por llamada y plazo de 40 s, solo entran 2 de 5', async () => {
    let t = 0
    generateObject.mockImplementation(async () => {
      t += 30_000
      return { object: { temas: ['Fracciones', 'decimales y porcentajes'] }, usage: { inputTokens: 1, outputTokens: 1 } }
    })
    await dividirParrafosConIA(Array.from({ length: 5 }, (_, i) => `${PARRAFO} ${i}`), undefined, { hasta: 40_000, ahora: () => t })
    expect(generateObject).toHaveBeenCalledTimes(2)
  })
})

describe('LS318b · la falla de la IA se avisa una sola vez por llamada', () => {
  it('cinco párrafos que fallan: un solo aviso, y el resultado sigue siendo válido', async () => {
    captureRouteFailure.mockClear()
    generateObject.mockRejectedValue(new Error('IA caída'))
    const r = await dividirParrafosConIA(Array.from({ length: 5 }, (_, i) => `${PARRAFO} ${i}`))
    expect(generateObject).toHaveBeenCalledTimes(5)
    expect(captureRouteFailure).toHaveBeenCalledTimes(1)
    expect(r.divisiones.size).toBe(0)
  })
})
