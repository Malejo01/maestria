// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useAperturas } from './use-aperturas'

describe('useAperturas (LS9)', () => {
  it('sube al abrir y no al cerrar; un render con el mismo valor no la mueve', () => {
    const { result, rerender } = renderHook(({ open }) => useAperturas(open), { initialProps: { open: false } })
    expect(result.current).toBe(0)
    rerender({ open: true })
    expect(result.current).toBe(1)
    rerender({ open: true })
    expect(result.current).toBe(1)
    rerender({ open: false })
    expect(result.current).toBe(1)
    rerender({ open: true })
    expect(result.current).toBe(2)
  })
  it('arrancar abierto es la apertura 0', () => {
    const { result } = renderHook(() => useAperturas(true))
    expect(result.current).toBe(0)
  })
})
