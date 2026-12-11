// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'

/**
 * LS99c · Si la bajada del diálogo falla (sin red, un chunk perdido): el pedido fallido no se guarda, el botón deja de
 * estar `aria-busy` y la precarga no deja una promesa rechazada sin atender. El estado vive en el módulo: cada prueba lo
 * arma de cero (`vi.resetModules`) y trae React y Testing Library después, para compartir la misma copia de React.
 */
async function armar(factoria: () => unknown) {
  vi.resetModules()
  vi.doMock('next/dynamic', () => ({ default: () => () => null }))
  vi.doMock('@/components/docente/subir-programa', factoria as never)
  const rtl = await import('@testing-library/react')
  const mod = await import('./subir-programa-diferido')
  return { ...rtl, ...mod }
}

afterEach(() => {
  vi.doUnmock('@/components/docente/subir-programa')
  vi.restoreAllMocks()
})

describe('subir-programa-diferido · LS99c · la bajada que falla', () => {
  it('el gancho apaga «cargando» si el diálogo no llegó', async () => {
    const { renderHook, waitFor, useSubirProgramaCargando } = await armar(() => {
      throw new Error('chunk no disponible')
    })
    const { result } = renderHook(() => useSubirProgramaCargando(true))
    expect(result.current).toBe(true)
    await waitFor(() => expect(result.current).toBe(false))
  })

  it('la precarga con la red caída no deja una promesa rechazada sin atender', async () => {
    const sinManejar = vi.fn()
    process.on('unhandledRejection', sinManejar)
    let pedida = false
    const { precargarSubirPrograma } = await armar(() => {
      pedida = true
      throw new Error('sin red')
    })
    precargarSubirPrograma()
    await vi.waitFor(() => expect(pedida).toBe(true)) // la bajada ya se pidió y falló
    await vaciarPromesas() // se deja que el rechazo, si quedara sin atender, llegue a `unhandledRejection`
    process.off('unhandledRejection', sinManejar)
    expect(sinManejar).not.toHaveBeenCalled()
  })

  it('un pedido fallido no se guarda: el siguiente intento vuelve a pedir y, si llega, el gancho termina bien', async () => {
    let intentos = 0
    const { renderHook, waitFor, precargarSubirPrograma, useSubirProgramaCargando } = await armar(() => {
      intentos += 1
      if (intentos === 1) throw new Error('sin red')
      return { SubirPrograma: () => null }
    })
    precargarSubirPrograma()
    await vi.waitFor(() => expect(intentos).toBe(1))
    const { result } = renderHook(() => useSubirProgramaCargando(true))
    await waitFor(() => expect(result.current).toBe(false))
    expect(intentos).toBe(2)
  })
})
