import { describe, expect, it } from 'vitest'
import { dejarPasar } from './lib/turnos'

describe('dejarPasar', () => {
  it('da las vueltas aunque el reloj ya se haya pasado', async () => {
    let pasos = 0
    const encadenar = () => {
      if (++pasos < 8) setTimeout(encadenar, 0)
    }
    setTimeout(() => {
      // Como con la máquina cargada: el primer paso se come todo el tiempo pedido.
      const desde = Date.now()
      while (Date.now() - desde < 60) {}
      encadenar()
    }, 0)
    await dejarPasar(40)
    expect(pasos).toBe(8)
  })

  it('espera por lo menos el tiempo pedido', async () => {
    const desde = Date.now()
    await dejarPasar(120)
    expect(Date.now() - desde).toBeGreaterThanOrEqual(115)
  })
})
