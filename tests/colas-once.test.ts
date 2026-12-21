import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { crearDetector } from './lib/colas-once'

// CN5 · Autotest del detector de colas `*Once`. Instala su propio detector en este archivo.
const detector = crearDetector(vi)
afterAll(() => detector.restaurar())
beforeEach(() => {
  vi.clearAllMocks()
})

describe('CN5 · detector de colas *Once', () => {
  it('un mockReturnValueOnce sin usar queda anotado con 1', () => {
    const f = vi.fn()
    f.mockReturnValueOnce(1)
    expect(detector.pendientes().filter((p) => p.cuantos === 1)).toHaveLength(1)
    f.mockReset()
  })
  it('si lo usa, 0', () => {
    const f = vi.fn()
    f.mockReturnValueOnce(1)
    expect(f()).toBe(1)
    expect(detector.pendientes()).toHaveLength(0)
  })
  it('con mockReset() antes de terminar, 0', () => {
    const f = vi.fn()
    f.mockReturnValueOnce(1).mockReturnValueOnce(2)
    expect(detector.pendientes()[0].cuantos).toBe(2)
    f.mockReset()
    expect(detector.pendientes()).toHaveLength(0)
  })
  it('vi.spyOn(...).mockResolvedValueOnce sin usar, 1', () => {
    const o = { m: () => 1 }
    const s = vi.spyOn(o, 'm').mockResolvedValueOnce(5 as never)
    expect(detector.pendientes().filter((p) => p.cuantos === 1)).toHaveLength(1)
    s.mockRestore()
    expect(detector.pendientes()).toHaveLength(0)
  })
  it('vi.clearAllMocks no vacía la cola (la premisa de la tanda)', () => {
    const f = vi.fn()
    f.mockReturnValueOnce('sobra')
    vi.clearAllMocks()
    expect(detector.pendientes()).toHaveLength(1)
    expect(f()).toBe('sobra')
  })
  it('mutación: sin el detector instalado no cuenta nada', () => {
    const otro = crearDetector(vi)
    otro.restaurar()
    detector.restaurar()
    const f = vi.fn()
    f.mockReturnValueOnce(1)
    expect(otro.pendientes()).toHaveLength(0)
    f.mockReset()
  })
})
