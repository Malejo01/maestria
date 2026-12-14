// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { guardarConsentimientoEnNavegador } from './consentimiento-cookies'
import { useConsentimiento } from './consentimiento-hook'

beforeEach(() => {
  document.cookie.split(';').forEach((c) => {
    const nombre = c.split('=')[0]?.trim()
    if (nombre) document.cookie = `${nombre}=; Max-Age=0; Path=/`
  })
})

describe('useConsentimiento', () => {
  it('sin elegir: "sin_elegir" en el navegador', () => {
    const { result } = renderHook(() => useConsentimiento())
    expect(result.current).toBe('sin_elegir')
  })

  it('al guardar la elección el hook se entera y la devuelve', () => {
    const { result } = renderHook(() => useConsentimiento())
    act(() => guardarConsentimientoEnNavegador('si'))
    expect(result.current).toBe('si')
    act(() => guardarConsentimientoEnNavegador('no'))
    expect(result.current).toBe('no')
  })
})
