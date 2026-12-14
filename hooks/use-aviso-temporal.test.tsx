// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'
import { useAvisoTemporal } from './use-aviso-temporal'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('useAvisoTemporal · LS82', () => {
  it('corre lo programado a los N ms', () => {
    vi.useFakeTimers()
    const { result } = renderHook(() => useAvisoTemporal(2000))
    const alVencer = vi.fn()
    act(() => result.current(alVencer))
    vi.advanceTimersByTime(1999)
    expect(alVencer).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(alVencer).toHaveBeenCalledTimes(1)
  })

  it('programar de nuevo reinicia la cuenta: el primero no corta el segundo', () => {
    vi.useFakeTimers()
    const { result } = renderHook(() => useAvisoTemporal(2000))
    const primero = vi.fn()
    const segundo = vi.fn()
    act(() => result.current(primero))
    vi.advanceTimersByTime(1500)
    act(() => result.current(segundo))
    vi.advanceTimersByTime(1500)
    expect(primero).not.toHaveBeenCalled()
    expect(segundo).not.toHaveBeenCalled()
    vi.advanceTimersByTime(500)
    expect(segundo).toHaveBeenCalledTimes(1)
  })

  it('al desmontar no queda ningún temporizador y no corre nada', () => {
    vi.useFakeTimers()
    const { result, unmount } = renderHook(() => useAvisoTemporal(2000))
    const alVencer = vi.fn()
    act(() => result.current(alVencer))
    expect(vi.getTimerCount()).toBe(1)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
    vi.advanceTimersByTime(5000)
    expect(alVencer).not.toHaveBeenCalled()
  })
})
