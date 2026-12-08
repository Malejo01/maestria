// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'

describe('instalar-cliente · el aviso del navegador no se pierde (AZ7)', () => {
  afterEach(() => {
    vi.resetModules()
    // Como un módulo nuevo: la marca contra el HMR se limpia para que registre su oyente.
    delete (window as unknown as Record<string, unknown>).__maestriaInstalarEscuchando
  })

  it('un beforeinstallprompt que llega ANTES de que nadie llame a escucharInstalacion igual se guarda', async () => {
    const { sePuedeInstalar, pedirInstalacion } = await import('@/lib/instalar-cliente')
    const evento = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
      prompt: () => Promise<void>
      userChoice: Promise<{ outcome: 'accepted' }>
    }
    evento.prompt = vi.fn(async () => {})
    evento.userChoice = Promise.resolve({ outcome: 'accepted' })
    window.dispatchEvent(evento)
    expect(evento.defaultPrevented).toBe(true)
    expect(sePuedeInstalar()).toBe(true)
    expect(await pedirInstalacion()).toBe(true)
    expect(evento.prompt).toHaveBeenCalledTimes(1)
    expect(sePuedeInstalar()).toBe(false)
  })

  it('appinstalled borra el evento guardado', async () => {
    const { sePuedeInstalar } = await import('@/lib/instalar-cliente')
    const evento = new Event('beforeinstallprompt', { cancelable: true })
    window.dispatchEvent(evento)
    expect(sePuedeInstalar()).toBe(true)
    window.dispatchEvent(new Event('appinstalled'))
    expect(sePuedeInstalar()).toBe(false)
  })

  it('con el módulo cargado dos veces (HMR) el evento se atiende una sola vez', async () => {
    await import('@/lib/instalar-cliente')
    const espia = vi.spyOn(window, 'addEventListener')
    vi.resetModules()
    await import('@/lib/instalar-cliente')
    expect(espia.mock.calls.filter(([tipo]) => tipo === 'beforeinstallprompt')).toHaveLength(0)
    espia.mockRestore()
  })
})
