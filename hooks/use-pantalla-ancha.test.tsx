// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'
import { usePantallaAncha } from './use-pantalla-ancha'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function simular(matches: boolean) {
  let aviso: (() => void) | null = null
  const lista = { matches, addEventListener: (_: string, f: () => void) => (aviso = f), removeEventListener: () => {} }
  vi.stubGlobal('matchMedia', () => lista)
  return { cambiar: (m: boolean) => { lista.matches = m; aviso?.() } }
}

describe('usePantallaAncha', () => {
  it('sin matchMedia asume celular', () => {
    expect(renderHook(() => usePantallaAncha()).result.current).toBe(false)
  })
  it('lee la consulta y sigue sus cambios', () => {
    const m = simular(true)
    const { result } = renderHook(() => usePantallaAncha())
    expect(result.current).toBe(true)
    act(() => m.cambiar(false))
    expect(result.current).toBe(false)
  })
})
