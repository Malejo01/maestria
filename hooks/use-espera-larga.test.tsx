// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ESPERA_ANTES_DEL_AVISO_LARGO_MS, useEsperaLarga } from '@/hooks/use-espera-larga'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('LS368 · useEsperaLarga', () => {
  it('es false al empezar y true recién cuando la espera pasa del umbral', () => {
    const { result } = renderHook(() => useEsperaLarga())
    expect(result.current).toBe(false)
    act(() => void vi.advanceTimersByTime(ESPERA_ANTES_DEL_AVISO_LARGO_MS - 1))
    expect(result.current).toBe(false)
    act(() => void vi.advanceTimersByTime(1))
    expect(result.current).toBe(true)
  })

  it('una carga corta que termina antes no llega a avisar, y la siguiente espera empieza de cero', () => {
    const { result, rerender } = renderHook(({ activa }) => useEsperaLarga(activa), { initialProps: { activa: true } })
    act(() => void vi.advanceTimersByTime(ESPERA_ANTES_DEL_AVISO_LARGO_MS - 500))
    rerender({ activa: false })
    act(() => void vi.advanceTimersByTime(10_000))
    expect(result.current).toBe(false)
    rerender({ activa: true })
    act(() => void vi.advanceTimersByTime(ESPERA_ANTES_DEL_AVISO_LARGO_MS - 1))
    expect(result.current).toBe(false)
  })

  it('inactiva, nunca avisa', () => {
    const { result } = renderHook(() => useEsperaLarga(false))
    act(() => void vi.advanceTimersByTime(60_000))
    expect(result.current).toBe(false)
  })
})
