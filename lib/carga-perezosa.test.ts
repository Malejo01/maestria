import { describe, expect, it, vi } from 'vitest'
import { crearCarga } from './carga-perezosa'

describe('crearCarga', () => {
  it('comparte el pedido en curso, avisa al llegar y no vuelve a importar', async () => {
    const importar = vi.fn(async () => ({ a: 1 }))
    const carga = crearCarga(importar)
    const avisar = vi.fn()
    carga.suscribir(avisar)
    expect(carga.leer()).toBeNull()
    await Promise.all([carga.pedir(), carga.pedir()])
    await carga.pedir()
    expect(importar).toHaveBeenCalledTimes(1)
    expect(avisar).toHaveBeenCalledTimes(1)
    expect(carga.leer()).toEqual({ a: 1 })
  })

  it('un pedido fallido no queda recordado', async () => {
    const importar = vi.fn().mockRejectedValueOnce(new Error('sin red')).mockResolvedValue('ok')
    const carga = crearCarga<string>(importar)
    await expect(carga.pedir()).rejects.toThrow('sin red')
    await expect(carga.pedir()).resolves.toBe('ok')
    expect(importar).toHaveBeenCalledTimes(2)
  })
})
