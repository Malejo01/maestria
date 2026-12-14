import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { iniciarLatido } from './latido'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('LS240b · iniciarLatido', () => {
  it('late cada intervalo y deja de latir al pararlo (y parar dos veces no hace nada)', () => {
    const latir = vi.fn()
    const parar = iniciarLatido(latir, 10_000)
    vi.advanceTimersByTime(35_000)
    expect(latir).toHaveBeenCalledTimes(3)
    parar()
    parar()
    vi.advanceTimersByTime(60_000)
    expect(latir).toHaveBeenCalledTimes(3)
    expect(vi.getTimerCount()).toBe(0)
  })
  it('si latir lanza (el stream ya se cerró), no tira nada y no vuelve a latir', () => {
    const latir = vi.fn(() => {
      throw new Error('cerrado')
    })
    iniciarLatido(latir, 1000)
    expect(() => vi.advanceTimersByTime(5000)).not.toThrow()
    expect(latir).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
  })
})
