// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, renderHook } from '@testing-library/react'
import { registroDeCambios } from '@/lib/cambios-sin-guardar'
import { useCambiosSinGuardar } from './use-cambios-sin-guardar'

afterEach(cleanup)

/** Lanza `beforeunload` y dice si alguien lo frenó. */
function intentarIrse(): boolean {
  const evento = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(evento)
  return evento.defaultPrevented
}

describe('LS446 · useCambiosSinGuardar', () => {
  it('sin cambios no frena el cierre ni figura en el registro', () => {
    renderHook(() => useCambiosSinGuardar(false))
    expect(intentarIrse()).toBe(false)
    expect(registroDeCambios.hayCambios()).toBe(false)
  })

  it('con cambios frena el cierre de la pestaña y figura en el registro', () => {
    renderHook(() => useCambiosSinGuardar(true))
    expect(intentarIrse()).toBe(true)
    expect(registroDeCambios.hayCambios()).toBe(true)
  })

  it('se apaga solo al guardar (sucio pasa a falso) y se enciende de nuevo si vuelve a cambiar', () => {
    const { rerender } = renderHook(({ s }) => useCambiosSinGuardar(s), { initialProps: { s: true } })
    expect(intentarIrse()).toBe(true)
    rerender({ s: false })
    expect(intentarIrse()).toBe(false)
    expect(registroDeCambios.hayCambios()).toBe(false)
    rerender({ s: true })
    expect(intentarIrse()).toBe(true)
  })

  it('se apaga al desmontar el formulario', () => {
    const { unmount } = renderHook(() => useCambiosSinGuardar(true))
    unmount()
    expect(intentarIrse()).toBe(false)
    expect(registroDeCambios.hayCambios()).toBe(false)
  })

  it('dos formularios a la vez: guardar uno no apaga el aviso del otro', () => {
    const a = renderHook(() => useCambiosSinGuardar(true))
    renderHook(() => useCambiosSinGuardar(true))
    a.unmount()
    expect(registroDeCambios.hayCambios()).toBe(true)
    expect(intentarIrse()).toBe(true)
  })
})
