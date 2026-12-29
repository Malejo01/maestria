// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { pedirDiagnosticoAlAbrir, tomarPedidoDeDiagnostico } from './abrir-diagnostico'

/** C690 · El pedido de «Empezar con el diagnóstico» vale una vez, para esa materia y por un rato. */
describe('pedido de diagnóstico al abrir la materia', () => {
  beforeEach(() => window.sessionStorage.clear())

  it('se toma una sola vez y solo para su materia', () => {
    pedirDiagnosticoAlAbrir(7)
    expect(tomarPedidoDeDiagnostico(8)).toBe(false)
    expect(tomarPedidoDeDiagnostico(7)).toBe(true)
    expect(tomarPedidoDeDiagnostico(7)).toBe(false)
  })

  it('vence: un pedido viejo no gasta el diagnóstico', () => {
    vi.useFakeTimers()
    pedirDiagnosticoAlAbrir(7)
    vi.advanceTimersByTime(3 * 60_000)
    expect(tomarPedidoDeDiagnostico(7)).toBe(false)
    vi.useRealTimers()
  })
})
