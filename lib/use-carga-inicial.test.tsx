// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { useCargaInicial } from './use-carga-inicial'

function Prueba({ cargar, activo, repetirCon }: { cargar: () => void; activo?: boolean; repetirCon?: unknown }) {
  useCargaInicial(cargar, { activo, repetirCon })
  return null
}

describe('LS2 · useCargaInicial', () => {
  it('carga una vez al montarse, un instante después del efecto', async () => {
    const cargar = vi.fn()
    render(<Prueba cargar={cargar} />)
    expect(cargar).not.toHaveBeenCalled()
    await Promise.resolve()
    expect(cargar).toHaveBeenCalledTimes(1)
    cleanup()
  })

  it('si se desmonta antes, la carga no arranca', async () => {
    const cargar = vi.fn()
    const { unmount } = render(<Prueba cargar={cargar} />)
    unmount()
    await Promise.resolve()
    expect(cargar).not.toHaveBeenCalled()
  })

  it('vuelve a cargar cuando cambia `repetirCon` o la función; con `activo` falso, no', async () => {
    const cargar = vi.fn()
    const { rerender } = render(<Prueba cargar={cargar} repetirCon={1} />)
    await Promise.resolve()
    rerender(<Prueba cargar={cargar} repetirCon={2} />)
    await Promise.resolve()
    expect(cargar).toHaveBeenCalledTimes(2)
    rerender(<Prueba cargar={cargar} repetirCon={2} />)
    await Promise.resolve()
    expect(cargar).toHaveBeenCalledTimes(2)
    cleanup()
    const inactiva = vi.fn()
    render(<Prueba cargar={inactiva} activo={false} />)
    await Promise.resolve()
    expect(inactiva).not.toHaveBeenCalled()
    cleanup()
  })
})
