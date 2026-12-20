import { describe, expect, it } from 'vitest'
import { pixelesParaVerLaExplicacion } from './scroll-a-la-explicacion'

describe('CD5 · scroll para que la explicación no quede tapada', () => {
  it('si entra por encima de la barra, no se mueve', () => {
    expect(pixelesParaVerLaExplicacion({ top: 300, bottom: 600 }, 700)).toBe(0)
  })
  it('si la barra la tapa, baja lo que falta más el margen', () => {
    expect(pixelesParaVerLaExplicacion({ top: 300, bottom: 760 }, 700)).toBe(76)
  })
  it('si no entra entera, no pasa el comienzo de la explicación', () => {
    expect(pixelesParaVerLaExplicacion({ top: 200, bottom: 1500 }, 700)).toBe(184)
  })
  it('una explicación que ya empieza arriba del borde no pide más', () => {
    expect(pixelesParaVerLaExplicacion({ top: 5, bottom: 1500 }, 700)).toBe(0)
  })
})
