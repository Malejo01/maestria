import { describe, expect, it } from 'vitest'
import { REDES, inpDeEntradas, mediana } from './vitales.mjs'

describe('BL4 · vitales', () => {
  it('«Fast 3G» es la de Chrome: 562,5 ms y 1,4 Mbps', () => {
    expect(REDES['3g-rapida'].latency).toBe(562.5)
    expect(REDES['3g-rapida'].downloadThroughput).toBe((1.4 * 1024 * 1024) / 8)
    expect(REDES['4g-lenta'].latency).toBe(150)
  })
  it('INP: la peor interacción, agrupando las entradas de una misma (pointerdown, pointerup, click)', () => {
    const entradas = [
      { interactionId: 1, duration: 40 },
      { interactionId: 1, duration: 120 },
      { interactionId: 2, duration: 80 },
      { interactionId: 0, duration: 900 }, // no es una interacción (sin interactionId)
    ]
    expect(inpDeEntradas(entradas)).toBe(120)
  })
  it('INP: sin interacciones es null', () => {
    expect(inpDeEntradas([])).toBeNull()
    expect(inpDeEntradas([{ interactionId: 0, duration: 300 }])).toBeNull()
  })
  it('mediana ignora los vacíos', () => {
    expect(mediana([3, null, 1, 2])).toBe(2)
    expect(mediana([])).toBeNull()
  })
})
