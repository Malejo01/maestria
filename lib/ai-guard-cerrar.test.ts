import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db', () => ({ sql: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer: vi.fn() }))

import { cerrarComoFallida } from './ai-guard'

afterEach(() => vi.restoreAllMocks())

describe('cerrarComoFallida · LS318', () => {
  it('si fail anda, no dice nada', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    await cerrarComoFallida({ fail: async () => {} })
    expect(log).not.toHaveBeenCalled()
  })

  it('si fail lanza, no relanza pero avisa, sin el objeto del error ni su mensaje', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const error = Object.assign(new Error('el pedido tenía a ana@ejemplo.com y su respuesta'), { requestBodyValues: { prompt: 'secreto' } })
    await expect(cerrarComoFallida({ fail: async () => Promise.reject(error) })).resolves.toBeUndefined()
    expect(log).toHaveBeenCalledTimes(1)
    const impreso = log.mock.calls[0].map(String).join(' ')
    expect(impreso).toContain('no se pudo cerrar como fallida')
    expect(impreso).not.toContain('ana@ejemplo.com')
    expect(impreso).not.toContain('secreto')
    expect(log.mock.calls[0].some((a) => a === error)).toBe(false)
  })
})
