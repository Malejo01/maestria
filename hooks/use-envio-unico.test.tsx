// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useEnvioUnico } from './use-envio-unico'

function pedido() {
  let resolver!: (v: string) => void
  let rechazar!: (e: Error) => void
  const promesa = new Promise<string>((res, rej) => {
    resolver = res
    rechazar = rej
  })
  return { promesa, resolver, rechazar }
}

describe('useEnvioUnico', () => {
  it('dos enviar seguidos en el mismo evento corren la acción una sola vez', async () => {
    const { result } = renderHook(() => useEnvioUnico())
    const p = pedido()
    let llamadas = 0
    const accion = () => {
      llamadas += 1
      return p.promesa
    }
    let primero!: Promise<string | undefined>
    let segundo!: Promise<string | undefined>
    act(() => {
      primero = result.current.enviar(accion)
      segundo = result.current.enviar(accion)
    })
    expect(llamadas).toBe(1)
    expect(result.current.ocupado).toBe(true)
    await act(async () => {
      p.resolver('ok')
      await primero
    })
    expect(await primero).toBe('ok')
    expect(await segundo).toBeUndefined()
    expect(result.current.ocupado).toBe(false)
  })

  it('se destraba si la acción falla, y deja mandar de nuevo', async () => {
    const { result } = renderHook(() => useEnvioUnico())
    const p = pedido()
    let fallo: unknown = null
    await act(async () => {
      const e = result.current.enviar(() => p.promesa).catch((x) => {
        fallo = x
      })
      p.rechazar(new Error('red'))
      await e
    })
    expect(String(fallo)).toContain('red')
    expect(result.current.ocupado).toBe(false)
    let corrio = false
    await act(async () => {
      await result.current.enviar(async () => {
        corrio = true
        return 1
      })
    })
    expect(corrio).toBe(true)
  })

  it('con una clave por pregunta, un envío en vuelo de la 1 no traba a la 2 (LS454b)', async () => {
    const { result, rerender } = renderHook(({ clave }) => useEnvioUnico(clave), { initialProps: { clave: 'q1' } })
    const p = pedido()
    let primero!: Promise<string | undefined>
    act(() => {
      primero = result.current.enviar(() => p.promesa)
    })
    expect(result.current.ocupado).toBe(true)
    rerender({ clave: 'q2' })
    expect(result.current.ocupado).toBe(false)
    let llamadas = 0
    await act(async () => {
      await result.current.enviar(async () => {
        llamadas += 1
        return 'x'
      })
    })
    expect(llamadas).toBe(1)
    rerender({ clave: 'q1' })
    expect(result.current.ocupado).toBe(true)
    await act(async () => {
      p.resolver('ok')
      await primero
    })
    expect(result.current.ocupado).toBe(false)
  })
})
