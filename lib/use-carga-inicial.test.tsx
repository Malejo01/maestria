// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { StrictMode, useCallback, useState } from 'react'
import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react'
import { sigueVigente, useCargaInicial, type Vigencia } from './use-carga-inicial'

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

describe('LS2 · la señal de vigencia', () => {
  it('la carga recibe `vigente`, que pasa a falso al desmontar', async () => {
    let señal: (() => boolean) | null = null
    const { unmount } = render(<Prueba cargar={((v: { vigente: () => boolean }) => { señal = v.vigente }) as never} />)
    await Promise.resolve()
    expect(señal!()).toBe(true)
    unmount()
    expect(señal!()).toBe(false)
  })

  it('sigueVigente: sin señal (llamada manual o un evento) siempre sí', () => {
    expect(sigueVigente()).toBe(true)
    expect(sigueVigente(new Event('x'))).toBe(true)
    expect(sigueVigente({ vigente: () => false })).toBe(false)
  })

  it('StrictMode (monta, desmonta, monta) hace una sola carga', async () => {
    const cargar = vi.fn()
    render(
      <StrictMode>
        <Prueba cargar={cargar} />
      </StrictMode>,
    )
    await Promise.resolve()
    expect(cargar).toHaveBeenCalledTimes(1)
    cleanup()
  })

  it('una respuesta vieja que llega después de la nueva no la pisa (cambia el grupo)', async () => {
    const pendientes = new Map<number, (valor: string) => void>()
    const pedir = (grupo: number) => new Promise<string>((resolver) => pendientes.set(grupo, resolver))
    function Lista({ grupo }: { grupo: number }) {
      const [dato, setDato] = useState('')
      const leer = useCallback(
        async (v?: Vigencia) => {
          const r = await pedir(grupo)
          if (!sigueVigente(v)) return
          setDato(r)
        },
        [grupo],
      )
      useCargaInicial(leer)
      return <p data-testid="dato">{dato}</p>
    }
    const { rerender } = render(<Lista grupo={1} />)
    await waitFor(() => expect(pendientes.has(1)).toBe(true))
    rerender(<Lista grupo={2} />)
    await waitFor(() => expect(pendientes.has(2)).toBe(true))
    // Llega primero la del grupo 2 y DESPUÉS la vieja, la del grupo 1.
    await act(async () => pendientes.get(2)!('del grupo 2'))
    await act(async () => pendientes.get(1)!('del grupo 1'))
    expect(screen.getByTestId('dato').textContent).toBe('del grupo 2')
    cleanup()
  })

  it('el efecto es un hook común: renderHook lo monta sin problemas', async () => {
    const cargar = vi.fn()
    renderHook(() => useCargaInicial(cargar))
    await Promise.resolve()
    expect(cargar).toHaveBeenCalledTimes(1)
  })
})
